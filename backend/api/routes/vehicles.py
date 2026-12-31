from datetime import date
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from api import booking
from database.connection import connect_db

router = APIRouter()

BODY_STYLES = "^(saloon|coupe|convertible|suv|super)$"


class VehicleBase(BaseModel):
    brand: str
    model: str
    type: Optional[str] = None
    body_style: Optional[str] = Field(None, pattern=BODY_STYLES)
    fuel_type: Optional[str] = None
    transmission: Optional[str] = None
    status: str = Field(default="Available")
    daily_rate: float = Field(..., ge=0)
    seating_capacity: Optional[int] = None


class VehicleCreate(VehicleBase):
    vehicle_code: str = Field(..., min_length=2, max_length=10)
    branch_id: Optional[int] = None


class VehicleUpdate(BaseModel):
    brand: Optional[str] = None
    model: Optional[str] = None
    type: Optional[str] = None
    body_style: Optional[str] = Field(None, pattern=BODY_STYLES)
    fuel_type: Optional[str] = None
    transmission: Optional[str] = None
    status: Optional[str] = None
    daily_rate: Optional[float] = Field(None, ge=0)
    seating_capacity: Optional[int] = None


class VehicleOut(VehicleBase):
    vehicle_id: int
    vehicle_code: str
    plate_number: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    due_back: Optional[date] = None          # when a car on the road returns
    workshop_until: Optional[date] = None    # the last day of today's workshop visit, if it is known
    next_booking: Optional[date] = None      # when a free car is next wanted
    last_service: Optional[date] = None


SELECT_VEHICLE = f"""
    SELECT v.vehicle_id, v.vehicle_code, v.brand, v.model, v.type, v.body_style, v.fuel_type,
           v.transmission, v.plate_number, COALESCE(v.daily_rate, 0) AS daily_rate, v.seating_capacity,
           b.city, b.country, {booking.STATUS_SQL} AS status,
           (SELECT DATE(MIN(r.return_datetime)) FROM Rental r WHERE r.vehicle_id = v.vehicle_id
              AND r.status = 'Active' AND r.actual_return_datetime IS NULL) AS due_back,
           (SELECT MAX(m.finish_date) FROM VehicleMaintenance m WHERE m.vehicle_id = v.vehicle_id
              AND v.status <> 'Maintenance'
              AND CURRENT_DATE BETWEEN m.maintenance_date AND m.finish_date) AS workshop_until,
           (SELECT DATE(MIN(r.pickup_datetime)) FROM Rental r WHERE r.vehicle_id = v.vehicle_id
              AND r.status = 'Reserved') AS next_booking,
           (SELECT MAX(m.maintenance_date) FROM VehicleMaintenance m WHERE m.vehicle_id = v.vehicle_id
              AND m.maintenance_date <= CURRENT_DATE) AS last_service
    FROM Vehicle v
    LEFT JOIN Branch b ON b.branch_id = v.branch_id
"""


def _fetch(db, vehicle_code: str) -> VehicleOut:
    cursor = db.cursor(dictionary=True)
    cursor.execute(SELECT_VEHICLE + " WHERE v.vehicle_code = %s", (vehicle_code,))
    row = cursor.fetchone()
    cursor.close()
    if not row:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    return VehicleOut(**row)


@router.get("/", response_model=List[VehicleOut])
def get_vehicles(status: Optional[str] = None, search: Optional[str] = None, city: Optional[str] = None):
    """List the cars with today's status, optionally filtered by status, city and search term."""
    query, params = SELECT_VEHICLE + " WHERE 1=1", []
    if city:
        query += " AND b.city = %s"
        params.append(city)
    if search:
        query += " AND (LOWER(v.vehicle_code) LIKE %s OR LOWER(CONCAT(v.brand, ' ', v.model)) LIKE %s)"
        params += [f"%{search.lower()}%"] * 2
    db = connect_db()
    try:
        cursor = db.cursor(dictionary=True)
        cursor.execute(query + " ORDER BY v.vehicle_id", params)
        cars = [VehicleOut(**row) for row in cursor.fetchall()]
    finally:
        db.close()
    return [car for car in cars if not status or car.status.lower() == status.lower()]


@router.get("/branches")
def get_branches():
    """The cities, with the number of cars in each."""
    db = connect_db()
    try:
        cursor = db.cursor(dictionary=True)
        cursor.execute("""
            SELECT b.branch_id, b.name, b.city, b.country, COUNT(v.vehicle_id) AS cars
            FROM Branch b LEFT JOIN Vehicle v ON v.branch_id = b.branch_id
            GROUP BY b.branch_id, b.name, b.city, b.country ORDER BY b.country, b.city
        """)
        return cursor.fetchall()
    finally:
        db.close()


@router.get("/availability")
def get_availability(
    pickup: str = Query(..., description="2027-01-08T10:00"),
    return_: str = Query(..., alias="return", description="2027-01-12T10:00"),
    city: Optional[str] = None,
):
    """
    Which cars are free for a period, and what each would cost.
    This is a preview: the booking itself checks again under a lock.
    """
    start, end = booking.parse_period(pickup, return_)
    db = connect_db()
    try:
        cursor = db.cursor(dictionary=True)
        cursor.execute(
            f"""
            SELECT v.vehicle_id, v.vehicle_code, CONCAT(v.brand, ' ', v.model) AS vehicle_info,
                   v.body_style, v.daily_rate, b.city, b.country, v.status = 'Maintenance' AS off_road,
                   (SELECT MIN(r.pickup_datetime) FROM Rental r WHERE r.vehicle_id = v.vehicle_id
                      AND r.actual_return_datetime IS NULL AND r.status IN ('Active', 'Reserved')
                      AND r.pickup_datetime < %s AND {booking.RENTAL_END_SQL} > %s) AS rented_from,
                   (SELECT MIN(m.maintenance_date) FROM VehicleMaintenance m WHERE m.vehicle_id = v.vehicle_id
                      AND m.finish_date IS NOT NULL AND m.maintenance_date <= %s
                      AND m.finish_date >= %s) AS workshop_from
            FROM Vehicle v JOIN Branch b ON b.branch_id = v.branch_id
            WHERE %s IS NULL OR b.city = %s
            ORDER BY v.daily_rate DESC
            """,
            (end, start, end.date(), start.date(), city, city),
        )
        rows = cursor.fetchall()
    finally:
        db.close()

    cars = []
    for row in rows:
        off_road, rented, workshop = row.pop("off_road"), row.pop("rented_from"), row.pop("workshop_from")
        row["daily_rate"] = float(row["daily_rate"])
        row["free"] = not (off_road or rented or workshop)
        row["busy_from"] = rented.date() if rented else workshop
        row["reason"] = None if row["free"] else "booked" if rented else "workshop"
        row["total"] = booking.quote(row["daily_rate"], start, end)
        cars.append(row)
    cars.sort(key=lambda car: not car["free"])
    return {"days": booking.rental_days(start, end), "free": sum(c["free"] for c in cars), "cars": cars}


@router.get("/{vehicle_code}", response_model=VehicleOut)
def get_vehicle(vehicle_code: str):
    """Get a specific vehicle by its code"""
    db = connect_db()
    try:
        return _fetch(db, vehicle_code)
    finally:
        db.close()


@router.post("/", response_model=VehicleOut, status_code=201)
def create_vehicle(vehicle: VehicleCreate):
    db = connect_db()
    try:
        cursor = db.cursor()
        cursor.execute("SELECT 1 FROM Vehicle WHERE vehicle_code = %s", (vehicle.vehicle_code,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Vehicle code already exists")
        cursor.execute(
            "SELECT branch_id FROM Branch WHERE %s IS NULL OR branch_id = %s ORDER BY branch_id LIMIT 1",
            (vehicle.branch_id, vehicle.branch_id),
        )
        branch = cursor.fetchone()
        if not branch:
            raise HTTPException(status_code=404, detail="Branch not found")
        fields = vehicle.model_dump(exclude={"branch_id"}) | {"branch_id": branch[0]}
        cursor.execute(
            f"INSERT INTO Vehicle ({', '.join(fields)}) VALUES ({', '.join(['%s'] * len(fields))})",
            list(fields.values()),
        )
        db.commit()
        return _fetch(db, vehicle.vehicle_code)
    finally:
        db.close()


@router.put("/{vehicle_code}", response_model=VehicleOut)
def update_vehicle(vehicle_code: str, vehicle: VehicleUpdate):
    fields = vehicle.model_dump(exclude_none=True)
    db = connect_db()
    try:
        _fetch(db, vehicle_code)
        if fields:
            cursor = db.cursor()
            cursor.execute(
                f"UPDATE Vehicle SET {', '.join(f'{name} = %s' for name in fields)} WHERE vehicle_code = %s",
                [*fields.values(), vehicle_code],
            )
            db.commit()
        return _fetch(db, vehicle_code)
    finally:
        db.close()
