"""
Database changes, applied once each and in order of file name.
Add a new file to sql/migrations for the next change. Never edit one that has run.
"""

import logging
from pathlib import Path

import mysql.connector

from .connection import connect_db
from .setup import read_sql_file, split_sql_statements

logger = logging.getLogger(__name__)
FOLDER = Path(__file__).parent.parent / "sql" / "migrations"
DUPLICATE_COLUMN = 1060   # a column added by an earlier run that stopped halfway


def migrate() -> list[str]:
    db = connect_db()
    applied = []
    try:
        cursor = db.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name VARCHAR(100) PRIMARY KEY,
                applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        cursor.execute("SELECT name FROM schema_migrations")
        done = {row[0] for row in cursor.fetchall()}
        for path in sorted(FOLDER.glob("*.sql")):
            if path.name in done:
                continue
            db.start_transaction()   # data changes in one file succeed or fail together
            try:
                for statement in split_sql_statements(read_sql_file(path)):
                    try:
                        cursor.execute(statement)
                    except mysql.connector.Error as e:
                        if e.errno != DUPLICATE_COLUMN:
                            raise
                cursor.execute("INSERT INTO schema_migrations (name) VALUES (%s)", (path.name,))
                db.commit()
            except Exception:
                db.rollback()
                raise
            applied.append(path.name)
            logger.info("Applied migration %s", path.name)
    finally:
        db.close()
    return applied
