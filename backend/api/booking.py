"""
Booking rules, in one place: dates, prices, and whether a car is free.

Every write that could put two people in the same car goes through
lock_vehicle() and find_clash() inside one transaction.
"""

import math
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException

LATE_GRACE = timedelta(hours=3)   # a car may come back this late at no extra charge
MAX_DAYS = 90

# A car's status today is worked out from its rentals and workshop visits.
# Vehicle.status only matters when staff set it to 'Maintenance' by hand, with no end date.
STATUS_SQL = """
    CASE
        WHEN EXISTS (SELECT 1 FROM Rental sr WHERE sr.vehicle_id = v.vehicle_id
                     AND sr.status = 'Active' AND sr.actual_return_datetime IS NULL) THEN 'Rented'
        WHEN v.status = 'Maintenance' OR EXISTS (
                     SELECT 1 FROM VehicleMaintenance sm WHERE sm.vehicle_id = v.vehicle_id
                     AND CURRENT_DATE BETWEEN sm.maintenance_date AND sm.finish_date) THEN 'Maintenance'
        ELSE 'Available'
    END
"""

# A car that is still out holds its place until it is back, even after its return date.
RENTAL_END_SQL = """
    CASE WHEN r.status = 'Active' THEN GREATEST(r.return_datetime, NOW() + INTERVAL 1 DAY)
         ELSE r.return_datetime END
"""


def parse_datetime(value: str) -> datetime:
    """Read an ISO date and time. Times with a zone are turned into UTC."""
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=422, detail="Dates must look like 2027-01-08T10:00")
    if parsed.tzinfo:
        parsed = parsed.astimezone(timezone.utc).replace(tzinfo=None)
    return parsed.replace(microsecond=0)


def parse_period(pickup: str, return_: str) -> tuple[datetime, datetime]:
    start, end = parse_datetime(pickup), parse_datetime(return_)
    if end <= start:
        raise HTTPException(status_code=422, detail="The return must be after the pick-up")
    if end - start > timedelta(days=MAX_DAYS):
        raise HTTPException(status_code=422, detail=f"A rental can last {MAX_DAYS} days at most")
    if start.date() < datetime.now().date():
        raise HTTPException(status_code=422, detail="The pick-up date has passed")
    return start, end


def rental_days(start: datetime, end: datetime) -> int:
    """Each started 24 hours counts as one day, with a minimum of one."""
    return max(1, math.ceil((end - start).total_seconds() / 86400))


def quote(daily_rate, start: datetime, end: datetime) -> float:
    return round(rental_days(start, end) * float(daily_rate), 2)


def final_price(booked_total, daily_rate, start: datetime, due: datetime, returned: datetime) -> float:
    """
    The booked price stands. Returning early does not lower it, and returning
    late adds a day for each extra 24 hours started after the grace period.
    """
    extra = 0
    if returned > due + LATE_GRACE:
        extra = max(1, rental_days(start, returned) - rental_days(start, due))
    return round(float(booked_total) + extra * float(daily_rate), 2)


def begin(db) -> None:
    """
    Start a transaction in which every read sees the latest committed rows.
    Without this, a request that waited for the lock could still read the old bookings.
    """
    db.start_transaction(isolation_level="READ COMMITTED")


def lock_vehicle(cursor, vehicle_id: int):
    """Lock one car until the transaction ends. Requests for other cars do not wait."""
    cursor.execute(
        "SELECT vehicle_id, branch_id, daily_rate, status FROM Vehicle WHERE vehicle_id = %s FOR UPDATE",
        (vehicle_id,),
    )
    row = cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    return row


def find_clash(cursor, vehicle_id: int, start: datetime, end: datetime,
               ignore_maintenance: Optional[int] = None) -> Optional[str]:
    """Say what stops this car being used between two times, or return None if it is free."""
    cursor.execute("SELECT status FROM Vehicle WHERE vehicle_id = %s", (vehicle_id,))
    if cursor.fetchone()[0] == "Maintenance":
        return "This car is in the workshop with no return date yet"
    cursor.execute(
        f"""
        SELECT r.pickup_datetime, r.return_datetime, r.status FROM Rental r
        WHERE r.vehicle_id = %s AND r.actual_return_datetime IS NULL
          AND r.status IN ('Active', 'Reserved')
          AND r.pickup_datetime < %s AND {RENTAL_END_SQL} > %s
        ORDER BY r.pickup_datetime LIMIT 1
        """,
        (vehicle_id, end, start),
    )
    row = cursor.fetchone()
    if row:
        kind = "on the road" if row[2] == "Active" else "booked"
        return f"This car is {kind} from {_day(row[0])} to {_day(row[1])}"
    cursor.execute(
        """
        SELECT maintenance_date, finish_date FROM VehicleMaintenance
        WHERE vehicle_id = %s AND finish_date IS NOT NULL
          AND maintenance_date <= %s AND finish_date >= %s AND maintenance_id <> %s
        ORDER BY maintenance_date LIMIT 1
        """,
        (vehicle_id, end.date(), start.date(), ignore_maintenance or 0),
    )
    row = cursor.fetchone()
    if row:
        return f"This car is in the workshop from {_day(row[0])} to {_day(row[1])}"
    return None


def _day(value) -> str:
    return f"{value.day} {value:%B}"
