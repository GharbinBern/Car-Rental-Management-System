"""
The tests build a throwaway database with the sample data and drop it at the end.
They need a local MySQL (or TiDB) server and never touch any other database.
"""

import os

import mysql.connector
import pytest

HOST = os.environ.get("TEST_DB_HOST", "127.0.0.1")
if HOST not in ("127.0.0.1", "localhost"):
    raise pytest.UsageError("The tests only run against a database server on this computer")

DB = "car_rental_test"
SERVER = {
    "host": HOST,
    "port": int(os.environ.get("TEST_DB_PORT", "3306")),
    "user": os.environ.get("TEST_DB_USER", "root"),
    "password": os.environ.get("TEST_DB_PASSWORD", ""),
}
# Set before the app is imported, so a .env file cannot point the tests elsewhere
os.environ.update({
    "DB_HOST": HOST, "DB_PORT": str(SERVER["port"]), "DB_USER": SERVER["user"],
    "DB_PASSWORD": SERVER["password"], "DB_NAME": DB, "DB_SSL_CA": "",
    "SECRET_KEY": "only-for-tests-" + "x" * 32, "ADMIN_PASSWORD": "test-admin-password",
})


def _run(statement):
    db = mysql.connector.connect(**SERVER)
    db.cursor().execute(statement)
    db.close()


@pytest.fixture(scope="session")
def app():
    from fastapi.testclient import TestClient

    _run(f"DROP DATABASE IF EXISTS {DB}")
    _run(f"CREATE DATABASE {DB}")
    from api.main import app as api
    with TestClient(api) as client:
        yield client
    _run(f"DROP DATABASE {DB}")


def _login(app, username, password):
    reply = app.post("/api/auth/login", data={"username": username, "password": password})
    assert reply.status_code == 200, reply.text
    return {"Authorization": f"Bearer {reply.json()['access_token']}"}


class Client:
    def __init__(self, app, headers):
        self.app, self.headers = app, headers

    def get(self, path, **params):
        return self.app.get("/api" + path, params=params, headers=self.headers)

    def post(self, path, body=None):
        return self.app.post("/api" + path, json=body, headers=self.headers)


@pytest.fixture(scope="session")
def staff(app):
    return Client(app, _login(app, "admin", "test-admin-password"))


@pytest.fixture(scope="session")
def demo(app):
    return Client(app, _login(app, "demo", "demo123"))


@pytest.fixture
def sql(app):
    db = mysql.connector.connect(**SERVER, database=DB, autocommit=True)

    def query(statement, params=()):
        cursor = db.cursor(dictionary=True)
        cursor.execute(statement, params)
        return cursor.fetchall() if cursor.with_rows else cursor.lastrowid

    yield query
    db.close()


@pytest.fixture
def car(sql):
    """A new car, with a rate of 100 a day and nothing booked."""
    codes = car.__dict__.setdefault("codes", iter(range(1000)))
    code = f"TEST{next(codes)}"
    return sql(
        "INSERT INTO Vehicle (vehicle_code, brand, model, status, branch_id, daily_rate) "
        "SELECT %s, 'Test', 'Car', 'Available', branch_id, 100 FROM Branch WHERE city = 'Accra'",
        (code,),
    )
