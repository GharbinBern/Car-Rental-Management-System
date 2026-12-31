# Prestige Drive

Prestige Drive is the desk of a car rental company that does not exist. It shows which cars are on the road, when they come back, who has booked them, and which are in the workshop. The part I cared about most is that a car can never be booked twice for the same dates, even when two people press the button at the same moment.

**[Try the live demo](https://car-rental-management-system-teal.vercel.app/)** and press "Try the demo". You can also sign in with the username `demo` and the password `demo123`. The demo account can look at everything but cannot save changes. The free server sleeps when nobody uses it, so the first visit can take a minute.

![The Today page, with nine cars on the road and a calendar of the next three weeks](docs/today.png)

![The New rental page, with the free cars in Accra and the price of the chosen car](docs/new-rental.png)

## How double booking is prevented

A list of free cars on a screen is always a little old, so the server never relies on it. When a booking is confirmed, these steps run inside one database transaction.

1. The server locks the row of that one car. A second request for the same car waits here, while requests for other cars carry on.
2. It looks for rentals and workshop visits that overlap the chosen dates. A car that is overdue still counts as taken.
3. If the dates are free, it saves the booking and releases the lock.
4. If they are not, it saves nothing and answers with status 409 and the reason, which the website shows next to the car.

The transaction uses the `READ COMMITTED` isolation level, so a request that had to wait sees the booking that was saved just before it.

| What | Where |
|---|---|
| The lock, the overlap check and the prices | [`backend/api/booking.py`](backend/api/booking.py) |
| Making, starting, cancelling and ending a rental | [`backend/api/routes/rentals.py`](backend/api/routes/rentals.py) |
| Workshop visits, which use the same check | [`backend/api/routes/maintenance.py`](backend/api/routes/maintenance.py) |
| The test that sends twelve requests at once | [`backend/tests/test_booking.py`](backend/tests/test_booking.py) |

## How it fits together

```mermaid
flowchart LR
    A["Website<br/>React, Vite, Tailwind CSS<br/>on Vercel"] -->|"JSON over HTTPS, with a JWT"| B["API<br/>Python, FastAPI<br/>on Render"]
    B -->|"mysql-connector-python"| C[("Database<br/>MySQL or TiDB Cloud")]
```

The server uses plain SQL through `mysql-connector-python`. The passwords of staff accounts are stored as bcrypt hashes.

## The data model

```mermaid
erDiagram
    Branch ||--o{ Vehicle : "keeps"
    Vehicle ||--o{ Rental : "is rented in"
    Customer ||--o{ Rental : "makes"
    Vehicle ||--o{ VehicleMaintenance : "is serviced in"
    Rental ||--o{ Payment : "is paid by"
    Rental ||--o| ReviewRatings : "is reviewed in"
    Customer ||--o| LoyaltyProgram : "joins"
```

Whether a car is free, on the road or in the workshop today is not stored. It is worked out from the rentals and the workshop visits, so the two cannot disagree. The one exception is a car that staff take off the road by hand with no end date.

The tables are in [`backend/sql/schema.sql`](backend/sql/schema.sql). Later changes are small files in [`backend/sql/migrations`](backend/sql/migrations), and the server applies each one once when it starts.

## Run it on your computer

You need Python 3.12, Node.js 20 or later, and MySQL 8.

**1. Get the code and create an empty database**

```bash
git clone https://github.com/GharbinBern/Car-Rental-Management-System.git
cd Car-Rental-Management-System
mysql -u root -p -e "CREATE DATABASE car_rental_db"
cp .env.example backend/.env
```

**2. Fill in `backend/.env`**

| Setting | What to write |
|---|---|
| `SECRET_KEY` | A long random value, which `openssl rand -hex 32` can make for you |
| `ADMIN_PASSWORD` | The password of the `admin` account. If you leave it empty, that account is switched off |
| `DB_USER`, `DB_PASSWORD` | Your MySQL login |

**3. Start the server**

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cd backend
uvicorn api.main:app --reload --port 8000
```

On the first start it creates the tables, runs the migrations and adds the sample data.

**4. Start the website in a second terminal**

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 and sign in as `demo`, or as `admin` with the password you chose.

## Tests

The tests need a MySQL server on your computer. They create a database called `car_rental_test`, delete it at the end, and touch nothing else.

```bash
pip install -r backend/requirements-dev.txt
cd backend
TEST_DB_PASSWORD=your-mysql-password python -m pytest
```

Set `TEST_DB_PORT` as well if your server does not use port 3306. A GitHub workflow runs the same tests on MySQL 8.4 and builds the website on every push.

## Known limits

- All the data is made up, and the sample dates move forward every day so that the demo looks current.
- There is no online payment.
- There are only two access levels, which are staff and the read-only demo.
- There is no limit on login attempts.

## License

Released under the [MIT License](LICENSE).
