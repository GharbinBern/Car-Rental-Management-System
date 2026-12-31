
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from contextlib import asynccontextmanager
from api.routes import auth, vehicles, customers, rentals, reviews, loyalty, maintenance, analytics
from api.routes.auth import get_current_active_user
from api.core.middleware import ErrorHandlingMiddleware
from api.core.config import settings
from database.connection import connect_db
from database.setup import SETUP_SCRIPTS, read_sql_file, split_sql_statements
from starlette.concurrency import run_in_threadpool
from jose import jwt, JWTError
import re
import asyncio
import logging
import pathlib
import threading
import mysql.connector

logger = logging.getLogger(__name__)


def _ensure_schema():
    """Seed the database with Prestige Drive data if it still has old/empty data."""
    db = connect_db()
    try:
        cursor = db.cursor()
        cursor.execute("SHOW TABLES LIKE 'Vehicle'")
        if cursor.fetchone():
            cursor.execute(
                "SELECT COUNT(*) FROM Vehicle WHERE brand IN "
                "('Ferrari','Rolls-Royce','Lamborghini','Bentley','Porsche','McLaren','Maserati','Aston Martin')"
            )
            if cursor.fetchone()[0] >= 10:
                return  # Already has Prestige Drive fleet

        logger.info("Seeding database with Prestige Drive fleet")
        sql_dir = pathlib.Path(__file__).parent.parent / "sql"
        for name in SETUP_SCRIPTS:
            for stmt in split_sql_statements(read_sql_file(sql_dir / name)):
                try:
                    cursor.execute(stmt)
                except mysql.connector.Error as e:
                    # TiDB has no triggers. The web app does not depend on them.
                    if "TRIGGER" not in stmt.upper():
                        raise
                    logger.warning("Trigger skipped: %s", e)
        db.commit()
        logger.info("Database seeded successfully")
    finally:
        db.close()


def _ensure_users():
    """
    Create the users table and default accounts if they don't exist.
    Safe to run on every startup — uses INSERT IGNORE / IF NOT EXISTS.
    """
    db = connect_db()
    try:
        cursor = db.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                user_id INT AUTO_INCREMENT PRIMARY KEY,
                username VARCHAR(50) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                full_name VARCHAR(100) NOT NULL,
                disabled BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                last_login TIMESTAMP NULL
            )
        """)
        # admin — sha256('admin123'), auto-upgraded to bcrypt on first login
        cursor.execute("""
            INSERT INTO users (username, password, email, full_name, disabled)
            VALUES ('admin', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
                    'admin@prestigedrive.com', 'Administrator', FALSE)
            ON DUPLICATE KEY UPDATE
                password = '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
                disabled = FALSE
        """)
        # demo — sha256('demo123'), read-only account
        cursor.execute("""
            INSERT INTO users (username, password, email, full_name, disabled)
            VALUES ('demo', 'd3ad9315b7be5dd53b31a273b3b3aba5defe700808305aa16a3062b76658a791',
                    'demo@prestigedrive.com', 'Demo User', FALSE)
            ON DUPLICATE KEY UPDATE
                password = 'd3ad9315b7be5dd53b31a273b3b3aba5defe700808305aa16a3062b76658a791',
                disabled = FALSE
        """)
        db.commit()
    finally:
        db.close()


def _refresh_demo_dates():
    """
    Keep demo data perpetually valid.
    - Active rentals expiring within 3 days → extend return date 14 days from now.
    - Reserved rentals starting in the past → push start date 7 days from now.
    Runs on startup and every 24 h so the demo looks realistic for any visitor.
    """
    db = connect_db()
    try:
        cursor = db.cursor()
        # Extend active rentals that are overdue or nearly due
        cursor.execute("""
            UPDATE Rental
            SET return_datetime = DATE_ADD(NOW(), INTERVAL 14 DAY)
            WHERE status = 'Active'
              AND actual_return_datetime IS NULL
              AND return_datetime < DATE_ADD(NOW(), INTERVAL 3 DAY)
        """)
        # Push reserved rentals whose pickup has already passed
        cursor.execute("""
            UPDATE Rental
            SET pickup_datetime  = DATE_ADD(NOW(), INTERVAL 7  DAY),
                return_datetime  = DATE_ADD(NOW(), INTERVAL 14 DAY)
            WHERE status = 'Reserved'
              AND actual_return_datetime IS NULL
              AND pickup_datetime < NOW()
        """)
        db.commit()
    finally:
        db.close()


_db_ready = False
_db_lock = threading.Lock()


def _prepare_database() -> bool:
    """
    Seed the data, accounts and demo dates once per process.
    If the database is down at startup, the next health check tries again (the site calls it on load).
    """
    global _db_ready
    with _db_lock:
        if _db_ready:
            return True
        try:
            _ensure_schema()
            _ensure_users()
            _refresh_demo_dates()
            _db_ready = True
        except Exception as e:
            logger.error("Database not ready: %s", e)
        return _db_ready


async def _demo_refresh_loop():
    while True:
        await asyncio.sleep(24 * 3600)   # every 24 hours
        try:
            await run_in_threadpool(_refresh_demo_dates)
        except Exception as e:
            logger.warning("Demo refresh skipped: %s", e)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await run_in_threadpool(_prepare_database)        # seed data, accounts and dates
    task = asyncio.create_task(_demo_refresh_loop())  # then every 24 h
    yield
    task.cancel()


class DemoReadOnlyMiddleware(BaseHTTPMiddleware):
    """Block all write operations for the demo account."""
    WRITE_METHODS = {"POST", "PUT", "DELETE", "PATCH"}
    # Allow login/register regardless
    EXEMPT_PATHS = {"/api/auth/login", "/api/auth/health", "/"}

    async def dispatch(self, request, call_next):
        if request.method in self.WRITE_METHODS and request.url.path not in self.EXEMPT_PATHS:
            token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
            if token:
                try:
                    payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
                    if payload.get("sub") == "demo":
                        return JSONResponse(
                            status_code=403,
                            content={"detail": "Demo account is read-only. Contact us for full access."}
                        )
                except JWTError:
                    pass
        return await call_next(request)


app = FastAPI(title="Car Rental API", lifespan=lifespan)

# Root endpoint for health checks and uptime monitors
@app.get("/")
def root():
    return {"status": "ok"}


@app.get("/api/health/db")
def database_health():
    """Report whether the database answers. The daily keep-alive job calls this."""
    try:
        if not _prepare_database():
            raise RuntimeError("database not prepared")
        db = connect_db()
        try:
            cursor = db.cursor()
            cursor.execute("SELECT COUNT(*) FROM users")
            cursor.fetchone()
        finally:
            db.close()
    except Exception as e:
        logger.error("Database health check failed: %s", e)
        return JSONResponse(status_code=503, content={"status": "error", "database": "unavailable"})
    return {"status": "ok", "database": "ok"}


# Add custom middleware (order matters — outermost runs first)
app.add_middleware(DemoReadOnlyMiddleware)
app.add_middleware(ErrorHandlingMiddleware)

# CORS configuration - allow all Vercel deployments and localhost
# Using regex pattern to match any Vercel preview URL for car-rental-management-system
def verify_origin(origin: str) -> bool:
    """Verify if origin is allowed - matches Vercel deployments and localhost"""
    if not origin:
        return False
    
    # Allow localhost for development
    if origin.startswith("http://localhost"):
        return True
    
    # Allow any car-rental-management-system Vercel deployment
    vercel_pattern = r"^https://car-rental-management-system-[a-z0-9]+\.vercel\.app$"
    if re.match(vercel_pattern, origin):
        return True
    
    return False

# Use allow_origin_regex for dynamic Vercel URLs
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https://car-rental-management-system-[a-z0-9]+\.vercel\.app",
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["Content-Type", "Authorization", "Accept", "Origin", "X-Requested-With"],
    expose_headers=["*"],
    max_age=3600,
)

# Public routes for authentication
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])

# Protected routes requiring authentication
app.include_router(
    vehicles.router,
    prefix="/api/vehicles",
    tags=["vehicles"],
    dependencies=[Depends(get_current_active_user)]
)
app.include_router(
    customers.router,
    prefix="/api/customers",
    tags=["customers"],
    dependencies=[Depends(get_current_active_user)]
)
app.include_router(
    rentals.router,
    prefix="/api/rentals",
    tags=["rentals"],
    dependencies=[Depends(get_current_active_user)]
)
app.include_router(
    loyalty.router,
    prefix="/api/loyalty",
    tags=["loyalty"],
    dependencies=[Depends(get_current_active_user)]
)
app.include_router(
    reviews.router,
    prefix="/api/reviews",
    tags=["reviews"],
    dependencies=[Depends(get_current_active_user)]
)
app.include_router(
    maintenance.router,
    prefix="/api/maintenance",
    tags=["maintenance"],
    dependencies=[Depends(get_current_active_user)]
)
app.include_router(analytics.router, dependencies=[Depends(get_current_active_user)])
