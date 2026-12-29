import os

os.environ["PORTFOLIO_ORIGIN"] = "https://portfolio.example"
import sys

sys.path.insert(0, "backend")
from pathlib import Path

os.environ["DATABASE_URL"] = "sqlite:///" + str(
    Path("work", os.urandom(8).hex() + ".db").absolute()
)
from app import (
    Base,
    Session,
    User,
    app,
    engine,
    generate_password_hash,
)

Base.metadata.create_all(engine)
with Session(engine) as db:
    db.add(
        User(
            email="coordinator@example.invalid",
            password=generate_password_hash(os.environ["QA_PASSWORD"]),
            role="admin",
            approved=True,
            name="Coordinator",
            area="Garden",
        )
    )
    db.commit()
app.run(port=5051, threaded=True)
