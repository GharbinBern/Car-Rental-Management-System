from fastapi import APIRouter, Depends, HTTPException
from database.connection import get_db_connection
from api.routes.auth import get_current_user
from api.booking import STATUS_SQL
import datetime

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

# Every car with its status worked out for today
FLEET_NOW = f"(SELECT v.vehicle_id, v.type, v.branch_id, v.daily_rate, {STATUS_SQL} AS status FROM Vehicle v) v"


@router.get("/summary")
def get_summary():
    """
    The money totals and car counts that every page shows, so that they always agree.
    completed: rentals already returned. on_the_road: cars out now. booked: not picked up yet.
    """
    conn = get_db_connection()
    try:
        cursor = conn.cursor(dictionary=True)
        cursor.execute("""
            SELECT status, COUNT(*) AS rentals, COALESCE(SUM(total_cost), 0) AS amount
            FROM Rental WHERE status IN ('Completed', 'Active', 'Reserved') GROUP BY status
        """)
        rows = {row["status"]: row for row in cursor.fetchall()}
        cursor.execute(f"""
            SELECT COUNT(*) AS total,
                   CAST(COALESCE(SUM(status = 'Available'), 0) AS SIGNED) AS free,
                   CAST(COALESCE(SUM(status = 'Rented'), 0) AS SIGNED) AS on_the_road,
                   CAST(COALESCE(SUM(status = 'Maintenance'), 0) AS SIGNED) AS workshop
            FROM {FLEET_NOW}
        """)
        cars = cursor.fetchone()
    finally:
        conn.close()
    money = {
        name: {"rentals": rows[key]["rentals"], "amount": float(rows[key]["amount"])} if key in rows
        else {"rentals": 0, "amount": 0.0}
        for name, key in (("completed", "Completed"), ("on_the_road", "Active"), ("booked", "Reserved"))
    }
    money["total"] = round(sum(part["amount"] for part in money.values()), 2)
    return {"cars": cars, "money": money}


@router.get("/dashboard")
async def get_dashboard_analytics():
    """Get comprehensive dashboard analytics"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        
        # Fleet utilization by type
        cursor.execute(f"""
            SELECT 
                COALESCE(v.type, 'Unknown') as vehicle_type,
                COUNT(*) as total_vehicles,
                SUM(CASE WHEN v.status = 'Rented' THEN 1 ELSE 0 END) as rented_count,
                ROUND((SUM(CASE WHEN v.status = 'Rented' THEN 1 ELSE 0 END) / COUNT(*)) * 100, 1) as utilization_rate
            FROM {FLEET_NOW}
            GROUP BY v.type
        """)
        fleet_utilization = cursor.fetchall()
        
        # Popular vehicles (based on actual rental count)
        cursor.execute("""
            SELECT 
                v.brand,
                v.model,
                COALESCE(v.type, 'Unknown') as vehicle_type,
                COUNT(r.rental_id) as rental_count
            FROM Vehicle v
            LEFT JOIN Rental r ON v.vehicle_id = r.vehicle_id AND r.status <> 'Cancelled'
            GROUP BY v.vehicle_id, v.brand, v.model, v.type
            ORDER BY rental_count DESC
            LIMIT 5
        """)
        popular_vehicles = cursor.fetchall()
        
        # Customer insights - active customers in the last month
        cursor.execute("""
            SELECT COUNT(DISTINCT r.customer_id) as active_customers_month
            FROM Rental r
            WHERE r.pickup_datetime >= DATE_SUB(CURRENT_DATE, INTERVAL 30 DAY)
              AND r.pickup_datetime <= NOW() AND r.status <> 'Cancelled'
        """)
        customer_insights = cursor.fetchone()
        
        # Maintenance alerts - vehicles due for maintenance
        cursor.execute("""
            SELECT 
                v.brand,
                v.model,
                v.vehicle_code,
                DATEDIFF(CURRENT_DATE, vm.last_maintenance_date) as days_since_maintenance
            FROM Vehicle v
            LEFT JOIN (
                SELECT vehicle_id, MAX(maintenance_date) as last_maintenance_date
                FROM VehicleMaintenance 
                GROUP BY vehicle_id
            ) vm ON v.vehicle_id = vm.vehicle_id
            WHERE vm.last_maintenance_date IS NULL OR DATEDIFF(CURRENT_DATE, vm.last_maintenance_date) > 180
            ORDER BY vm.last_maintenance_date IS NOT NULL, vm.last_maintenance_date
            LIMIT 5
        """)
        maintenance_alerts = cursor.fetchall()
        
        cursor.close()
        conn.close()
        
        return {
            "fleet_utilization": fleet_utilization,  
            "popular_vehicles": popular_vehicles,
            "customer_insights": customer_insights,
            "maintenance_alerts": maintenance_alerts,
            "generated_at": datetime.datetime.now().isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching analytics: {str(e)}")

@router.get("/revenue")
async def get_revenue_analytics(period: str = "month"):
    """Get revenue analytics"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        
        # How far back to look, and how to group
        interval, group = {
            "day": ("30 DAY", "DATE_FORMAT(r.pickup_datetime, '%Y-%m-%d')"),
            "week": ("12 WEEK", "DATE_FORMAT(r.pickup_datetime, '%x-W%v')"),
            "year": ("10 YEAR", "DATE_FORMAT(r.pickup_datetime, '%Y')"),
        }.get(period, ("12 MONTH", "DATE_FORMAT(r.pickup_datetime, '%Y-%m')"))

        # Oldest first. Bookings that have not started are left out: /summary shows them.
        cursor.execute(f"""
            SELECT
                {group} as period,
                COALESCE(SUM(r.total_cost), 0) as revenue,
                COUNT(*) as rental_count
            FROM Rental r
            WHERE r.pickup_datetime BETWEEN DATE_SUB(CURRENT_DATE, INTERVAL {interval}) AND NOW()
              AND r.status IN ('Active', 'Completed')
            GROUP BY period
            ORDER BY period
        """)
        data = cursor.fetchall()
        
        cursor.close()
        conn.close()
        
        return {"data": data}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching revenue: {str(e)}")

@router.get("/fleet-status") 
async def get_fleet_status():
    """Get fleet status overview"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        
        # Overall fleet overview
        cursor.execute(f"""
            SELECT 
                COUNT(*) as total_vehicles,
                SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) as available,
                SUM(CASE WHEN status = 'Rented' THEN 1 ELSE 0 END) as rented,
                SUM(CASE WHEN status = 'Maintenance' THEN 1 ELSE 0 END) as in_maintenance,
                AVG(daily_rate) as avg_daily_rate
            FROM {FLEET_NOW}
        """)
        fleet_overview = cursor.fetchone()
        
        # Fleet by branch
        cursor.execute(f"""
            SELECT 
                COALESCE(b.city, 'Main Branch') as city,
                COALESCE(b.branch_code, 'Main Branch') as branch_code,
                COALESCE(b.name, 'Main Branch') as branch_name,
                COUNT(v.vehicle_id) as total_vehicles,
                SUM(CASE WHEN v.status = 'Available' THEN 1 ELSE 0 END) as available,
                SUM(CASE WHEN v.status = 'Rented' THEN 1 ELSE 0 END) as rented,
                SUM(CASE WHEN v.status = 'Maintenance' THEN 1 ELSE 0 END) as in_maintenance
            FROM {FLEET_NOW}
            LEFT JOIN Branch b ON v.branch_id = b.branch_id
            GROUP BY b.branch_id, b.branch_code, b.name, b.city
            ORDER BY total_vehicles DESC
        """)
        fleet_by_branch = cursor.fetchall()
        
        cursor.close()
        conn.close()
        
        return {
            "fleet_overview": fleet_overview,
            "fleet_by_branch": fleet_by_branch,
            "generated_at": datetime.datetime.now().isoformat()
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error fetching fleet status: {str(e)}")
