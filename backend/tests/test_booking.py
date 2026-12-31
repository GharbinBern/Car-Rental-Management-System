from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta


def at(days, hour=10):
    day = datetime.now().replace(hour=hour, minute=0, second=0, microsecond=0) + timedelta(days=days)
    return day.isoformat()


def book(staff, car, start, end, hour=10):
    return staff.post("/rentals/", {
        "customer_id": 1, "vehicle_id": car, "pickup_datetime": at(start, hour), "return_datetime": at(end, hour),
    })


def put_on_the_road(sql, car, start, end, total):
    return sql(
        "INSERT INTO Rental (customer_id, vehicle_id, pickup_branch_id, return_branch_id, pickup_datetime,"
        " return_datetime, status, total_cost) VALUES (1, %s, 1, 1, %s, %s, 'Active', %s)",
        (car, at(start), at(end), total),
    )


def test_overlapping_booking_is_refused(staff, car):
    assert book(staff, car, 10, 14).status_code == 201
    for start, end in ((12, 16), (8, 11), (11, 12), (9, 20)):
        reply = book(staff, car, start, end)
        assert reply.status_code == 409, (start, end)
        assert "booked from" in reply.json()["detail"]


def test_same_day_handover_is_allowed(staff, car):
    assert book(staff, car, 10, 14).status_code == 201
    assert book(staff, car, 14, 16).status_code == 201
    assert book(staff, car, 8, 10).status_code == 201


def test_car_on_the_road_can_be_booked_for_later(staff, sql, car):
    put_on_the_road(sql, car, -2, 3, 500)
    assert book(staff, car, 2, 5).status_code == 409
    assert book(staff, car, 5, 7).status_code == 201


def test_overdue_car_is_not_free(staff, sql, car):
    put_on_the_road(sql, car, -5, -1, 400)
    assert book(staff, car, 0, 2, hour=23).status_code == 409


def test_twelve_requests_at_once_make_one_booking(staff, sql, car):
    with ThreadPoolExecutor(12) as pool:
        codes = list(pool.map(lambda _: book(staff, car, 20, 25).status_code, range(12)))
    assert sorted(codes) == [201] + [409] * 11
    assert sql("SELECT COUNT(*) AS n FROM Rental WHERE vehicle_id = %s", (car,))[0]["n"] == 1


def test_future_booking_keeps_the_car_free_today(staff, sql, car):
    rental = book(staff, car, 10, 14).json()
    assert rental["status"] == "Reserved" and rental["city"] == "Accra"
    code = sql("SELECT vehicle_code FROM Vehicle WHERE vehicle_id = %s", (car,))[0]["vehicle_code"]
    vehicle = staff.get(f"/vehicles/{code}").json()
    assert vehicle["status"] == "Available" and vehicle["next_booking"] == at(10)[:10]


def test_cancelled_dates_become_free(staff, car):
    rental = book(staff, car, 10, 14).json()
    assert staff.post(f"/rentals/{rental['rental_id']}/cancel").json()["status"] == "Cancelled"
    assert book(staff, car, 10, 14).status_code == 201


def test_pickup_waits_for_the_day(staff, sql, car):
    rental = book(staff, car, 10, 14).json()["rental_id"]
    assert staff.post(f"/rentals/{rental}/pickup").status_code == 409
    sql("UPDATE Rental SET pickup_datetime = NOW() - INTERVAL 1 HOUR WHERE rental_id = %s", (rental,))
    assert staff.post(f"/rentals/{rental}/pickup").json()["status"] == "Active"


def test_workshop_visit_blocks_bookings_and_the_reverse(staff, car):
    visit = {"vehicle_id": car, "description": "Annual service", "maintenance_date": at(10)[:10], "finish_date": at(12)[:10]}
    assert staff.post("/maintenance/", visit).status_code == 200
    reply = book(staff, car, 11, 15)
    assert reply.status_code == 409 and "workshop" in reply.json()["detail"]
    assert book(staff, car, 20, 25).status_code == 201
    visit.update(maintenance_date=at(24)[:10], finish_date=at(27)[:10])
    assert staff.post("/maintenance/", visit).status_code == 409


def test_impossible_dates_are_refused(staff, car):
    assert book(staff, car, 5, 5).status_code == 422
    assert book(staff, car, 5, 3).status_code == 422
    assert book(staff, car, -3, 3).status_code == 422
    assert book(staff, car, 1, 200).status_code == 422


def test_price_is_the_same_in_the_preview_the_booking_and_the_return(staff, sql, car):
    cars = staff.get("/vehicles/availability", pickup=at(10), **{"return": at(14)}, city="Accra").json()
    preview = next(c for c in cars["cars"] if c["vehicle_id"] == car)
    assert cars["days"] == 4 and preview["free"] and preview["total"] == 400
    rental = book(staff, car, 10, 14).json()
    assert rental["total_cost"] == 400
    # The four days have now passed
    sql("UPDATE Rental SET status = 'Active', pickup_datetime = %s, return_datetime = %s WHERE rental_id = %s",
        (at(-4), at(0), rental["rental_id"]))
    done = staff.post(f"/rentals/{rental['rental_id']}/return", {"actual_return_datetime": at(0)}).json()
    assert done["status"] == "Completed" and done["total_cost"] == 400


def test_only_a_late_return_costs_more(staff, sql, car):
    for returned, total in ((at(-2), 400), (at(0, 12), 400), (at(0, 14), 500), (at(1, 12), 600)):
        rental = put_on_the_road(sql, car, -4, 0, 400)
        reply = staff.post(f"/rentals/{rental}/return", {"actual_return_datetime": returned})
        assert reply.json()["total_cost"] == total, returned
        assert staff.post(f"/rentals/{rental}/return", {"actual_return_datetime": returned}).status_code == 409


def test_availability_says_why_a_car_is_not_free(staff, sql, car):
    book(staff, car, 10, 14)
    cars = staff.get("/vehicles/availability", pickup=at(12), **{"return": at(16)}).json()["cars"]
    row = next(c for c in cars if c["vehicle_id"] == car)
    assert row["free"] is False and row["reason"] == "booked" and row["busy_from"] == at(10)[:10]
