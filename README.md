# SharePlate

[Open the live application](https://shareplate-sasi.onrender.com/) · [Database health](https://shareplate-sasi.onrender.com/api/health) · [Deployment and private coordinator setup](docs/deployment.md)

A B.Tech CSE food redistribution capstone. A kitchen can post a batch, an approved NGO can claim it, and the NGO or an approved volunteer can record collection and delivery. Choose **Try the demo** to test all three roles with sample data in an isolated workspace. Start with a sample picture. No real dispatch or notifications occur. Free hosting may need time to wake up.

![Production landing page](docs/images/production-landing.png)

## What works

- Area and food search, status filtering, pickup deadlines, donor pickup edits and cancellation, protected photos and dated event history.
- Camera capture, review, retake and file upload. The server checks image quality and handling declarations. It cannot determine edibility or rule out contamination. A qualified person must review a real handoff.
- Coordinator approval, account suspension, reactivation and listing removal. No public coordinator credentials. Real NGO and volunteer approvals require the owner to complete private setup.
- Separate demo and account sessions. Walk through a donation using Donor, NGO and Volunteer in that order.

| Mobile shutter | Production demo result |
| --- | --- |
| ![Chrome simulated camera](docs/images/camera-390.png) | ![Photo check with a simulated test pattern](docs/images/production-verification.png) |

## Run locally

Use Node 24 and Python 3.13. From the repository root in PowerShell, leave DATABASE_URL and PRODUCTION unset for a new local SQLite store.

~~~powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
Set-Location backend
..\.venv\Scripts\python -m flask --app app init-db
..\.venv\Scripts\python -m flask --app app run --port 5050
~~~

Visit http://127.0.0.1:5050. For Vite development run npm --prefix frontend run dev from the root in another terminal. Alternatively docker compose up --build uses a local named volume. Use the root Dockerfile for production.

React 19, Vite 8, JavaScript, Tailwind base styles, custom CSS and Lucide run in the browser. Flask, SQLAlchemy and Pillow provide the API. Gunicorn serves the build and API on Render with Neon PostgreSQL via psycopg. No external AI, maps or messaging accounts are required.

Read the [audit](docs/project-audit.md), [architecture](docs/architecture.md), [API](docs/api-documentation.md), [verification](docs/testing.md), [limitations](docs/limitations.md) and [integration guide](docs/portfolio-integration.md). This public capstone is suitable for a supervised demonstration. Complete operational safeguards before organizing real food transfers.
