https://github.com/Homo-sapiensWW/kursachFastAPI
# AutoMarket: car dealership REST API

A car dealership backend built with **FastAPI**, **async SQLAlchemy 2.0** and **PostgreSQL**.
Clients browse the catalog and place purchase requests; dealers manage the cars and confirm or reject requests.
A small static HTML/JS frontend talks to the API.

This is a rewrite of my Flask university coursework (single file, SQLite) into a structured, async API with JWT authentication and role-based access.

<!-- TODO: add 2-3 screenshots here (catalog, dealer panel, Swagger UI) -->

<img width="1569" height="902" alt="Снимок экрана 2026-12-14 145257" src="https://github.com/user-attachments/assets/12b9699b-1386-43a0-a370-bc61e5647c30" />
<img width="1183" height="637" alt="Снимок экрана 2026-12-14 145310" src="https://github.com/user-attachments/assets/e11cccae-3a10-43c9-8a67-4c82e7d701e0" />
<img width="1519" height="840" alt="Снимок экрана 2026-12-14 145325" src="https://github.com/user-attachments/assets/6ded2ce0-9909-4592-90f5-81ab5e2c68ff" />
<img width="919" height="809" alt="image" src="https://github.com/user-attachments/assets/b1de8252-9832-4d9f-9f69-c5ad144f90ca" />


## Features

**Clients**
- Registration and login (phone + password)
- Catalog of available cars with filtering by make
- Purchase request with the price calculated with the client's discount
- Personal account: profile data, statistics, request history

**Dealers**
- Add makes, models and cars (with a photo)
- List of pending requests: confirm or reject
- Personal statistics and a list of all deals with filters (status, dealer, dates)
- Can use model prediction for a car price (estimated price)

**Business rules**
- Creating a request reserves the car immediately (it disappears from the catalog)
- Confirming a request marks the car as sold; rejecting deletes the deal and makes the car available again
- A client gets a 7% discount automatically after 2 confirmed purchases
- Role (dealer or client) is determined at login and stored in the JWT

## Tech stack

| Area | Tools |
|---|---|
| Language | Python |
| Web framework | FastAPI |
| Database | PostgreSQL (Neon), async SQLAlchemy 2.0 (`Mapped` / `mapped_column`) |
| Validation | Pydantic v2 |
| Auth | JWT (PyJWT), passlib + bcrypt, role-based dependencies |
| Frontend | Static HTML + vanilla JS (`fetch`), no framework |
| Machine Learning| scikit-learn + pandas |
## Project structure

```
app/          models, schemas, database setup, auth helpers
routers/      API routers (auth, cars, deals, dealer, ml)
frontend/     static pages and JS client
ml/           data, trained model and model.joblib
main.py       application entry point, CORS
```

## API overview

Interactive documentation is available at `/docs` (Swagger UI) when the server is running.

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/auth/login` | public | Log in, returns a JWT |
| POST | `/auth/register/client` | public | Register a client |
| GET | `/client/about_me` | client | Profile, statistics, history |
| GET | `/cars` | any | Available cars (`mark_id`, `skip`, `limit`) |
| GET | `/cars/marks`, `/cars/models` | any | Reference data |
| GET | `/cars/{car_id}` | logged in | Car details |
| POST | `/cars/add_car` | dealer | Add a car |
| POST | `/cars/{car_id}/buy_car` | client | Create a purchase request |
| GET | `/dealer/pending` | dealer | Pending requests |
| PATCH | `/dealer/{id}/confirm`, `/dealer/{id}/reject` | dealer | Process a request |
| GET | `/dealer/dealer_stats` | dealer | Dealer statistics |
| GET | `/deals/all_deals` | dealer | All deals with filters |
| POST | `/ml/estimate_price` | dealer | Estimated price for car
## Getting started

1. Clone the repository and create a virtual environment:
   ```bash
   git clone <repo-url>
   cd <repo-folder>
   python -m venv venv
   venv\Scripts\activate        # Windows
   # source venv/bin/activate   # Linux / macOS
   ```
   > Note: `bcrypt<4.0.0` is required with the current passlib version.

2. Create a `.env` file in the project root:
   ```
   DB_LINK=postgresql+asyncpg://user:password@host/dbname
   SECRET_KEY=<a long random string>
   ```
Model already in repo, so you dont need to run model.train.py

3. Start the server:
   ```bash
   uvicorn main:app --reload
   ```
   The tables are created on startup.


4. Open `frontend/templates/login.html` through a static server and make sure its origin is listed in the CORS settings in `main.py`.

