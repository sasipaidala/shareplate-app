import io
import os
import secrets
from concurrent.futures import ThreadPoolExecutor

import pytest
from PIL import Image
from sqlalchemy import create_engine, select
from werkzeug.security import generate_password_hash

os.environ["DATABASE_URL"] = "sqlite://"
os.environ.pop("PRODUCTION", None)
import app as api
from models import Access, Base, Donation, User
from sqlalchemy.orm import Session


@pytest.fixture
def client(tmp_path, monkeypatch):
    db = create_engine("sqlite:///" + str(tmp_path / "test.db"))
    api.event.listen(db, "connect", api.pragmas)
    monkeypatch.setattr(api, "engine", db)
    api.hits.clear()
    Base.metadata.create_all(db)
    yield api.app.test_client()
    db.dispose()


def headers(r):
    return {"Authorization": "Bearer " + r.json["token"]}


def accounts(c):
    keys = {}
    with Session(api.engine) as db:
        for role in ("donor", "receiver", "volunteer", "admin", "receiver2", "other"):
            u = User(
                email=role + "@example.invalid",
                password=generate_password_hash(secrets.token_urlsafe()),
                role={"receiver2": "receiver", "other": "donor"}.get(role, role),
                area="Garden",
                name=role,
                approved=True,
            )
            db.add(u)
            db.flush()
            token = secrets.token_urlsafe()
            keys[role] = {"Authorization": "Bearer " + token}
            db.add(Access(uid=u.id, digest=api.digest(token), expires=api.now() + 500))
        db.commit()
    return keys


def offer(c, h, **extra):
    buf = io.BytesIO()
    Image.linear_gradient("L").save(buf, "PNG")
    buf.seek(0)
    data = {
        "food": "Rice",
        "area": "Garden",
        "pickup": "Side door",
        "allergens": "Milk",
        "prepared": str(api.now() - 600),
        "deadline": str(api.now() + 3600),
        "client": secrets.token_hex(12),
        "servings": "8",
        "sealed": "yes",
        "storage": "Chilled",
        "photo": (buf, "food.png"),
    }
    data.update(extra)
    return c.post("/api/donations", headers=h, data=data)


def test_login_and_suspension(client):
    c = client
    pwd = secrets.token_urlsafe()
    d = {
        "name": "Kitchen",
        "email": "donor@example.invalid",
        "role": "admin",
        "password": pwd,
        "area": "Park",
    }
    assert c.post("/api/auth/register", json=d).status_code == 400
    d["role"] = "donor"
    h = headers(c.post("/api/auth/register", json=d))
    assert pwd not in c.get("/api/auth/me", headers=h).text
    assert c.post("/api/auth/register", json=d).status_code == 409
    assert c.post("/api/auth/login", json=d).status_code == 200
    assert c.get("/api/users", headers=h).status_code == 403
    assert c.get("/api/users").status_code == 401
    with Session(api.engine) as db:
        assert db.get(User, 1).password != pwd
    code = (
        api.app.test_cli_runner()
        .invoke(args=["recovery-code", d["email"]])
        .output.strip()
    )
    payload = {"code": code, "password": secrets.token_urlsafe()}
    assert c.post("/api/auth/reset-password", json=payload).status_code == 200
    assert c.post("/api/auth/reset-password", json=payload).status_code == 400
    assert c.get("/api/auth/me", headers=h).status_code == 401
    assert c.post("/api/auth/login", json=d).status_code == 401


def test_approval(client):
    k = accounts(client)
    d = {
        "name": "Aid",
        "email": "aid@example.invalid",
        "role": "receiver",
        "password": secrets.token_urlsafe(),
        "area": "Park",
    }
    r = client.post("/api/auth/register", json=d)
    h = headers(r)
    offer(client, k["donor"])
    assert client.get("/api/donations", headers=h).json == []
    path = "/api/users/" + str(r.json["user"]["id"])
    assert client.put(path, headers=h, json={"action": "approve"}).status_code == 403
    for action in ("approve", "suspend", "resume"):
        assert (
            client.put(path, headers=k["admin"], json={"action": action}).status_code
            == 200
        )
        expected = 200 if action == "approve" else 401
        assert client.get("/api/donations", headers=h).status_code == expected
    assert client.post("/api/auth/login", json=d).status_code == 200


def test_journey(client):
    k = accounts(client)

    def act(role, action):
        return client.put(
            "/api/donations/1",
            headers=k[role],
            json={"action": action, "reviewed": True, "pickup": "Hall"},
        )

    assert offer(client, k["receiver"]).status_code == 403
    r = offer(client, k["donor"], client="same")
    assert r.status_code == 201 and r.json["checks"]["contrast"] > 0
    assert offer(client, k["donor"], client="same").json["id"] == 1
    api.engine.dispose()
    assert client.get("/api/donations", headers=k["receiver"]).json[0]["pickup"] == ""
    assert client.get("/api/donations/1/photo", headers=k["other"]).status_code == 404
    assert client.get("/api/donations/1/photo", headers=k["receiver"]).data.startswith(
        b"\xff\xd8"
    )
    assert act("donor", "edit").status_code == 200
    assert act("receiver", "remove").status_code == 409
    assert act("receiver", "claim").json["pickup"] == "Hall"
    assert act("receiver2", "claim").status_code in (404, 409)
    assert act("volunteer", "assign").status_code == 200
    assert act("volunteer", "deliver").status_code == 409
    assert act("volunteer", "collect").status_code == 200
    assert act("volunteer", "deliver").json["status"] == "Delivered"
    assert act("donor", "cancel").status_code == 409
    with Session(api.engine) as db:
        assert len(list(db.scalars(select(Donation)))) == 1


def test_race(client):
    k = accounts(client)
    offer(client, k["donor"])

    def claim(name):
        return (
            api.app.test_client()
            .put(
                "/api/donations/1",
                headers=k[name],
                json={"action": "claim", "reviewed": True},
            )
            .status_code
        )

    with ThreadPoolExecutor(2) as pool:
        assert list(pool.map(claim, ["receiver", "receiver2"])).count(200) == 1


@pytest.mark.parametrize(
    "bad",
    [
        {"servings": "-4"},
        {"deadline": "5"},
        {"storage": "Unknown"},
        {"sealed": "no"},
        {"photo": (io.BytesIO(b"invalid"), "a.jpg")},
        {"photo": (io.BytesIO(b"invalid"), "a.pdf")},
        {"photo": (io.BytesIO(bytes(5300000)), "a.png")},
    ],
)
def test_validation(client, bad):
    h = headers(client.post("/api/demo"))
    assert offer(client, h, **bad).status_code in (400, 413)
    assert client.get("/api/donations", headers=h).json == []


def test_demo(client):
    a, b = [headers(client.post("/api/demo")) for _ in range(2)]
    offer(client, a)
    for role in ["receiver", "volunteer", "donor"]:
        assert (
            client.post("/api/demo/switch", json={"role": role}, headers=b).status_code
            == 200
        )
        assert client.get("/api/donations", headers=b).json == []
    assert (
        client.post("/api/demo/switch", json={"role": "admin"}, headers=a).status_code
        == 403
    )
    assert client.get("/api/users", headers=a).status_code == 403
    assert client.post("/api/logout", headers=a).status_code == 200
    assert client.get("/api/auth/me", headers=a).status_code == 401
    assert client.post("/api/demo").status_code == 200
    assert client.get("/api/health").json["status"] == "ok"
    for _ in range(5):
        r = client.post("/api/demo")
    assert r.status_code == 429


def test_embedded_scope(client):
    mode = {"X-SharePlate-Mode": "demo"}
    for key in accounts(client).values():
        for route in ("auth/me", "users", "donations"):
            assert client.get("/api/" + route, headers=key | mode).status_code == 403
    for route in ("login", "register", "reset-password"):
        assert client.post("/api/auth/" + route, headers=mode).status_code == 403
    demo = headers(client.post("/api/demo", headers=mode)) | mode
    assert client.get("/api/auth/me", headers=demo).json["demo"]
    assert client.get("/api/users", headers=demo).status_code == 403
    assert (
        client.post(
            "/api/demo/switch", headers=demo, json={"role": "admin"}
        ).status_code
        == 403
    )
    assert offer(client, demo).status_code == 201


def test_headers(client, monkeypatch):
    assert client.get("/").headers["X-Frame-Options"] == "DENY"
    assert client.get("/embed").headers["X-Frame-Options"] == "DENY"
    monkeypatch.setattr(api, "origin", "https://portfolio.example")
    res = client.get("/embed")
    assert (
        "frame-ancestors https://portfolio.example"
        in res.headers["Content-Security-Policy"]
    )
    assert "camera=()" in res.headers["Permissions-Policy"]
    assert (
        client.post("/api/demo", headers={"Sec-Fetch-Site": "cross-site"}).status_code
        == 403
    )


@pytest.mark.parametrize("kind", ["JPEG", "WEBP"])
def test_camera_formats(client, kind):
    buf = io.BytesIO()
    Image.linear_gradient("L").convert("RGB").save(buf, kind)
    buf.seek(0)
    h = headers(client.post("/api/demo"))
    r = offer(
        client, h, photo=(buf, "capture." + kind.lower(), "image/" + kind.lower())
    )
    assert r.status_code == 201
    assert r.json["checks"]["width"] == 256
