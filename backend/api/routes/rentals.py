from datetime import date, datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from api import booking
from database.connection import connect_db

router = APIRouter()


class RentalCreate(BaseModel):
    customer_id: int
    vehicle_id: int
    pickup_datetime: str
    return_datetime: str


class RentalReturn(BaseModel):
    actual_return_datetime: str
    additional_charges: float = Field(default=0, ge=0)
    notes: Optional[str] = None


class RentalOut(BaseModel):
    rental_id: int
    customer_id: int
    customer_name: str
    vehicle_id: int
    vehicle_info: str
    body_style: Optional[str] = None
    city: Optional[str] = None
    daily_rate: float
    pickup_date: str
    expected_return_date: str
    actual_return_date: Optional[str] = None
    status: str
    total_cost: Optional[float] = None


SELECT_RENTAL = """
    SELECT
        r.rental_id,
        r.customer_id,
        CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
        r.vehicle_id,
        CONCAT(v.brand, ' ', v.model) AS vehicle_info,
        v.body_style,
        b.city,
        v.daily_rate,
        DATE(r.pickup_datetime) AS pickup_date,
        DATE(r.return_datetime) AS expected_return_date,
        DATE(r.actual_return_datetime) AS actual_return_date,
        CASE
            WHEN r.status = 'Active' AND r.actual_return_datetime IS NULL AND r.return_datetime < NOW()
            THEN 'Overdue'
            ELSE r.status
        END AS status,
        r.total_cost
    FROM Rental r
    JOIN Customer c ON r.customer_id = c.customer_id
    JOIN Vehicle v ON r.vehicle_id = v.vehicle_id
    LEFT JOIN Branch b ON v.branch_id = b.branch_id
"""


def _to_rental(row: dict) -> RentalOut:
    for key in ("pickup_date", "expected_return_date", "actual_return_date"):
        row[key] = str(row[key]) if row[key] is not None else None
    return RentalOut(**row)


def _fetch(db, rental_id: int) -> RentalOut:
    cursor = db.cursor(dictionary=True)
    cursor.execute(SELECT_RENTAL + " WHERE r.rental_id = %s", (rental_id,))
    row = cursor.fetchone()
    cursor.close()
    if not row:
        raise HTTPException(status_code=404, detail="Rental not found")
    return _to_rental(row)


@router.get("/", response_model=List[RentalOut])
def get_rentals(
    status: Optional[str] = Query(None, pattern="^(ongoing|completed|cancelled)$"),
    customer_id: Optional[int] = None,
    vehicle_code: Optional[str] = None,
):
    """Get all rentals, optionally filtered by status, customer, or vehicle"""
    query, params = SELECT_RENTAL + " WHERE 1=1", []
    if status == "ongoing":
        query += " AND r.actual_return_datetime IS NULL AND r.status <> 'Cancelled'"
    elif status == "completed":
        query += " AND r.actual_return_datetime IS NOT NULL"
    elif status == "cancelled":
        query += " AND r.status = 'Cancelled'"
    if customer_id:
        query += " AND r.customer_id = %s"
        params.append(customer_id)
    if vehicle_code:
        query += " AND v.vehicle_code = %s"
        params.append(vehicle_code)

    db = connect_db()
    try:
        cursor = db.cursor(dictionary=True)
        cursor.execute(query + " ORDER BY r.pickup_datetime DESC", params)
        return [_to_rental(row) for row in cursor.fetchall()]
    finally:
        db.close()


@router.get("/calendar")
def get_calendar(start: Optional[date] = None, days: int = Query(21, ge=1, le=92)):
    """Everything that keeps a car busy in a period: rentals, bookings and workshop visits."""
    start = start or date.today()
    end = start + timedelta(days=days)
    db = connect_db()
    try:
        cursor = db.cursor(dictionary=True)
        cursor.execute(
            f"""
            SELECT v.vehicle_id, v.vehicle_code, CONCAT(v.brand, ' ', v.model) AS vehicle_info,
                   v.body_style, b.city, x.kind, x.label, x.starts, x.ends, x.rental_id
            FROM (
                SELECT r.vehicle_id, IF(r.status = 'Active', 'on_the_road', 'booked') AS kind,
                       CONCAT(c.first_name, ' ', c.last_name) AS label,
                       r.pickup_datetime AS starts, r.return_datetime AS ends, r.rental_id
                FROM Rental r JOIN Customer c ON c.customer_id = r.customer_id
                WHERE r.actual_return_datetime IS NULL AND r.status IN ('Active', 'Reserved')
                  AND r.pickup_datetime < %s AND {booking.RENTAL_END_SQL} >= %s
                UNION ALL
                SELECT m.vehicle_id, 'workshop', 'In the workshop',
                       CAST(m.maintenance_date AS DATETIME), CAST(m.finish_date AS DATETIME), NULL
                FROM VehicleMaintenance m
                WHERE m.finish_date IS NOT NULL AND m.maintenance_date < %s AND m.finish_date >= %s
            ) x
            JOIN Vehicle v ON v.vehicle_id = x.vehicle_id
            JOIN Branch b ON b.branch_id = v.branch_id
            ORDER BY b.branch_id, v.vehicle_id, x.starts
            """,
            (end, start, end, start),
        )
        return {"start": start, "days": days, "items": cursor.fetchall()}
    finally:
        db.close()


@router.get("/{rental_id}", response_model=RentalOut)
def get_rental(rental_id: int):
    """Get a specific rental by ID"""
    db = connect_db()
    try:
        return _fetch(db, rental_id)
    finally:
        db.close()


@router.post("/", response_model=RentalOut, status_code=201)
def create_rental(rental: RentalCreate):
    """Book a car for a period, or hand it over now if the pick-up is due."""
    start, end = booking.parse_period(rental.pickup_datetime, rental.return_datetime)
    db = connect_db()
    try:
        booking.begin(db)
        cursor = db.cursor()
        # From here until the commit, a second request for this car waits.
        _, branch_id, daily_rate, _ = booking.lock_vehicle(cursor, rental.vehicle_id)
        cursor.execute("SELECT 1 FROM Customer WHERE customer_id = %s", (rental.customer_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Customer not found")
        clash = booking.find_clash(cursor, rental.vehicle_id, start, end)
        if clash:
            raise HTTPException(status_code=409, detail=clash)
        cursor.execute(
            """
            INSERT INTO Rental (customer_id, vehicle_id, pickup_branch_id, return_branch_id,
                                pickup_datetime, return_datetime, status, booked_via, total_cost)
            VALUES (%s, %s, %s, %s, %s, %s, %s, 'Website', %s)
            """,
            (rental.customer_id, rental.vehicle_id, branch_id, branch_id, start, end,
             "Active" if start <= datetime.now() else "Reserved", booking.quote(daily_rate, start, end)),
        )
        rental_id = cursor.lastrowid
        db.commit()
        return _fetch(db, rental_id)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def _lock_rental(cursor, rental_id: int):
    cursor.execute(
        """
        SELECT vehicle_id, pickup_datetime, return_datetime, status, total_cost
        FROM Rental WHERE rental_id = %s FOR UPDATE
        """,
        (rental_id,),
    )
    row = cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Rental not found")
    return row


@router.post("/{rental_id}/pickup", response_model=RentalOut)
def pick_up_vehicle(rental_id: int):
    """Hand over the keys of a booked car."""
    db = connect_db()
    try:
        booking.begin(db)
        cursor = db.cursor()
        vehicle_id, start, _, status, _ = _lock_rental(cursor, rental_id)
        if status != "Reserved":
            raise HTTPException(status_code=409, detail="Only a booked rental can be picked up")
        if start.date() > date.today():
            raise HTTPException(status_code=409, detail="This booking has not started yet")
        cursor.execute(
            "SELECT 1 FROM Rental WHERE vehicle_id = %s AND status = 'Active' AND actual_return_datetime IS NULL",
            (vehicle_id,),
        )
        if cursor.fetchone():
            raise HTTPException(status_code=409, detail="This car is still out with another customer")
        cursor.execute("UPDATE Rental SET status = 'Active' WHERE rental_id = %s", (rental_id,))
        db.commit()
        return _fetch(db, rental_id)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@router.post("/{rental_id}/cancel", response_model=RentalOut)
def cancel_rental(rental_id: int):
    """Cancel a booking that has not been picked up. Its dates become free."""
    db = connect_db()
    try:
        booking.begin(db)
        cursor = db.cursor()
        if _lock_rental(cursor, rental_id)[3] != "Reserved":
            raise HTTPException(status_code=409, detail="Only a booked rental can be cancelled")
        cursor.execute("UPDATE Rental SET status = 'Cancelled' WHERE rental_id = %s", (rental_id,))
        db.commit()
        return _fetch(db, rental_id)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@router.post("/{rental_id}/return", response_model=RentalOut)
def return_vehicle(rental_id: int, data: RentalReturn):
    """Take a car back and settle the price."""
    returned = booking.parse_datetime(data.actual_return_datetime)
    db = connect_db()
    try:
        booking.begin(db)
        cursor = db.cursor()
        vehicle_id, start, due, status, booked_total = _lock_rental(cursor, rental_id)
        if status != "Active":
            raise HTTPException(status_code=409, detail="This car is not on the road")
        if returned < start:
            raise HTTPException(status_code=422, detail="The return must be after the pick-up")
        cursor.execute("SELECT daily_rate FROM Vehicle WHERE vehicle_id = %s", (vehicle_id,))
        rate = cursor.fetchone()[0]
        if booked_total is None:
            booked_total = booking.quote(rate, start, due)
        total = booking.final_price(booked_total, rate, start, due, returned) + data.additional_charges
        late_minutes = max(0, int((returned - due).total_seconds() // 60))
        cursor.execute(
            """
            UPDATE Rental SET actual_return_datetime = %s, total_cost = %s, late_duration = %s,
                              status = 'Completed'
            WHERE rental_id = %s
            """,
            (returned, total, late_minutes, rental_id),
        )
        db.commit()
        return _fetch(db, rental_id)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
