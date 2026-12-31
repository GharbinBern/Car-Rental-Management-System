"""The sample data, the totals, and who may do what."""

CLASHES = """
    SELECT a.rental_id, b.rental_id FROM Rental a JOIN Rental b
      ON a.vehicle_id = b.vehicle_id AND a.rental_id < b.rental_id
     AND a.pickup_datetime < COALESCE(b.actual_return_datetime, b.return_datetime)
     AND b.pickup_datetime < COALESCE(a.actual_return_datetime, a.return_datetime)
    WHERE a.is_sample AND b.is_sample
"""


def test_sample_data_has_no_faults(sql):
    assert sql(CLASHES) == []
    assert sql("SELECT vehicle_code FROM Vehicle WHERE body_style IS NULL AND vehicle_code NOT LIKE 'TEST%'") == []
    assert sql("""
        SELECT r.rental_id FROM Rental r JOIN Vehicle v ON v.vehicle_id = r.vehicle_id
        WHERE r.is_sample AND (r.pickup_branch_id <> v.branch_id
              OR r.total_cost <> DATEDIFF(r.return_datetime, r.pickup_datetime) * v.daily_rate)
    """) == []
    cities = {row["city"] for row in sql("SELECT city FROM Branch")}
    assert {"Accra", "Kumasi", "Lagos", "Nairobi", "Cape Town", "London"} <= cities and len(cities) == 11


def test_every_sample_car_has_a_status_that_matches_its_rentals(demo):
    cars = [c for c in demo.get("/vehicles/").json() if not c["vehicle_code"].startswith("TEST")]
    count = lambda status: sum(c["status"] == status for c in cars)
    assert (len(cars), count("Rented"), count("Maintenance"), count("Available")) == (52, 9, 1, 42)
    assert all((c["due_back"] is not None) == (c["status"] == "Rented") for c in cars)
    assert all((c["workshop_until"] is not None) == (c["status"] == "Maintenance") for c in cars)
    assert any(c["last_service"] for c in cars)


def test_totals_agree(demo, sql):
    money = demo.get("/analytics/summary").json()["money"]
    rentals = [r for r in demo.get("/rentals/").json() if r["status"] != "Cancelled"]
    assert money["total"] == round(sum(r["total_cost"] for r in rentals), 2)
    revenue = demo.get("/analytics/revenue", period="year").json()["data"]
    assert sum(float(row["revenue"]) for row in revenue) == money["completed"]["amount"] + money["on_the_road"]["amount"]
    for period in ("day", "week", "month"):
        labels = [row["period"] for row in demo.get("/analytics/revenue", period=period).json()["data"]]
        assert labels and labels == sorted(labels)


def test_every_page_has_its_data(demo):
    for path in ("/rentals/calendar", "/vehicles/branches", "/customers/", "/maintenance/", "/maintenance/stats",
                 "/analytics/dashboard", "/analytics/fleet-status"):
        assert demo.get(path).status_code == 200, path
    items = demo.get("/rentals/calendar").json()["items"]
    assert {"on_the_road", "booked", "workshop"} == {item["kind"] for item in items}


def test_demo_dates_move_once_and_together(app, sql):
    from api.main import _refresh_demo_dates

    open_rentals = "SELECT rental_id, DATE(pickup_datetime) AS day FROM Rental WHERE is_sample ORDER BY rental_id"
    before = sql(open_rentals)
    sql("UPDATE app_state SET value = CURRENT_DATE - INTERVAL 3 DAY WHERE name = 'sample_data_date'")
    _refresh_demo_dates()
    _refresh_demo_dates()
    moved = {(b["day"] - a["day"]).days for a, b in zip(before, sql(open_rentals))}
    assert 3 in moved and moved <= {0, 3}   # 0: cars that have a real booking from another test
    assert sql(CLASHES) == []


def test_migrations_run_once(app):
    from database.migrations import migrate

    assert migrate() == []


def test_demo_account_cannot_change_anything(demo):
    for path in ("/rentals/", "/rentals/1/return", "/rentals/1/cancel", "/vehicles/", "/maintenance/", "/customers/"):
        assert demo.post(path, {}).status_code == 403, path


def test_demo_account_cannot_write_with_a_lower_case_header(app, demo, sql):
    token = demo.headers["Authorization"].split()[1]
    before = sql("SELECT COUNT(*) AS n FROM Customer")
    reply = app.post("/api/customers/", json={"first_name": "Not", "last_name": "Allowed"},
                     headers={"Authorization": f"bearer {token}"})
    assert reply.status_code == 403
    assert sql("SELECT COUNT(*) AS n FROM Customer") == before


def test_disabled_account_cannot_sign_in(app, sql):
    sql("INSERT INTO users (username, password, email, full_name, disabled) "
        "SELECT 'gone', password, 'gone@example.com', 'Gone', TRUE FROM users WHERE username = 'demo'")
    reply = app.post("/api/auth/login", data={"username": "gone", "password": "demo123"})
    assert reply.status_code == 401


def test_data_needs_a_login(app):
    for path in ("/api/rentals/", "/api/vehicles/availability", "/api/analytics/summary", "/api/customers/"):
        assert app.get(path).status_code == 401, path


def test_old_public_admin_password_no_longer_works(app):
    reply = app.post("/api/auth/login", data={"username": "admin", "password": "admin123"})
    assert reply.status_code == 401


def test_new_customer_with_a_date_of_birth(staff):
    reply = staff.post("/customers/", {"first_name": "Test", "last_name": "Person", "date_of_birth": "1990-05-01"})
    assert reply.status_code == 201 and reply.json()["date_of_birth"] == "1990-05-01"
