import hashlib
import os
import re
import secrets
import threading
import time
from collections import OrderedDict
from functools import wraps
from pathlib import Path

import click
from flask import Flask, Response, abort, g, jsonify, request, send_from_directory
from models import Access, Base, Donation, User
from sqlalchemy import (
    and_,
    create_engine,
    delete,
    event,
    func,
    or_,
    select,
    text,
    update,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from verification import assess
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

root = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=None)
app.config.update(
    MAX_CONTENT_LENGTH=6 * 1024 * 1024, MAX_FORM_PARTS=18, MAX_FORM_MEMORY_SIZE=256000
)
url = os.getenv("DATABASE_URL", "sqlite:///" + str(root / "shareplate.db"))
if url.startswith(("postgres://", "postgresql://")):
    url = "postgresql+psycopg://" + url.split("://", 1)[1]
if os.getenv("PRODUCTION") == "1" and not url.startswith("postgresql+psycopg://"):
    raise RuntimeError("Persistent PostgreSQL required")
engine = create_engine(url, pool_pre_ping=True, hide_parameters=True)
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def pragmas(db, _):
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA busy_timeout=5000")


origin = os.getenv("PORTFOLIO_ORIGIN", "")
if (
    origin
    and origin != "http://127.0.0.1:3000"
    and not re.fullmatch(r"https://[a-zA-Z0-9.-]+", origin)
):
    raise RuntimeError("Use the exact development origin or one HTTPS portfolio origin")
dummy_hash = generate_password_hash(secrets.token_urlsafe(32))
roles = ("donor", "receiver", "volunteer")


def now():
    return int(time.time())


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def field(data, key, limit=80):
    val = data.get(key)
    if (
        not isinstance(val, str)
        or not val.strip()
        or len(val) > limit
        or any(ord(c) < 32 for c in val)
    ):
        abort(400, "Check " + key + " and try again.")
    return val.strip()


def account(data):
    email = field(data, "email", 200).lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        abort(400, "Enter a valid email.")
    return email


def password(data):
    val = data.get("password")
    if not isinstance(val, str) or not 12 <= len(val) <= 128:
        abort(400, "Use 12 to 128 characters.")
    return val


def body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        abort(400, "JSON object required.")
    return data


lock = threading.Lock()
hits = OrderedDict()


@app.before_request
def prepare():
    if request.headers.get("X-SharePlate-Mode") == "demo" and request.endpoint not in {
        "demo",
        "switch",
        "me",
        "logout",
        "listings",
        "photo",
        "create",
        "move",
        "health",
    }:
        abort(403)
    if request.path.startswith("/api/") and request.method not in (
        "GET",
        "OPTIONS",
        "HEAD",
    ):
        if request.headers.get("Sec-Fetch-Site") == "cross-site":
            abort(403)
        key = (request.remote_addr, request.endpoint, now() // 60)
        with lock:
            hits[key] = hits.get(key, 0) + 1
            if len(hits) > 4096:
                hits.popitem(last=False)
            if hits[key] > (
                6 if request.endpoint in ("demo", "register", "login", "reset") else 45
            ):
                abort(429, "Too many requests. Wait a minute.")
    g.db = Session(engine, expire_on_commit=False)


@app.teardown_request
def finish(_):
    if "db" in g:
        g.db.close()


@app.errorhandler(Exception)
def error(err):
    if isinstance(err, HTTPException):
        return jsonify(error=err.description), err.code
    if isinstance(err, IntegrityError):
        return jsonify(error="That record already exists. Refresh and try again."), 409
    app.logger.error("Request failed on %s (%s)", request.endpoint, type(err).__name__)
    return jsonify(error="Service temporarily unavailable. Please try again."), 503


@app.after_request
def headers(res):
    allowed = origin if request.path == "/embed" and origin else "'none'"
    res.headers["Content-Security-Policy"] = (
        f"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors {allowed}"
    )
    if allowed == "'none'":
        res.headers["X-Frame-Options"] = "DENY"
    res.headers["Permissions-Policy"] = (
        "camera="
        + ("()" if request.path == "/embed" else "(self)")
        + ", microphone=(), geolocation=(), payment=()"
    )
    res.headers["Referrer-Policy"] = "no-referrer"
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["Cache-Control"] = (
        "public,max-age=31536000,immutable"
        if request.path.startswith("/assets/")
        else "no-store"
    )
    if os.getenv("PRODUCTION") == "1":
        res.headers["Strict-Transport-Security"] = "max-age=31536000"
    return res


@app.get("/")
@app.get("/embed")
def home():
    if request.path == "/embed" and origin:
        html = (root.parent / "frontend/dist/index.html").read_text(encoding="utf8")
        return Response(
            html.replace(
                "</head>", f'<meta name="portfolio-parent" content="{origin}"></head>'
            ),
            mimetype="text/html",
        )
    return send_from_directory(root.parent / "frontend/dist", "index.html")


@app.get("/assets/<path:name>")
def assets(name):
    return send_from_directory(root.parent / "frontend/dist/assets", name)


@app.get("/api/health")
def health():
    g.db.execute(text("select id from sp_users limit 1"))
    return {"status": "ok"}


def auth(*permitted):
    def wrap(fn):
        @wraps(fn)
        def check(*args, **kwargs):
            header = request.headers.get("Authorization", "")
            key = (
                g.db.get(Access, digest(header[7:]))
                if header.startswith("Bearer ")
                else None
            )
            if not key or key.purpose != "session" or key.expires <= now():
                abort(401, "Please sign in again.")
            g.user = g.db.get(User, key.uid)
            g.key = key
            if (
                request.headers.get("X-SharePlate-Mode") == "demo"
                and g.user.space == "public"
            ):
                abort(403)
            if not g.user.active:
                abort(401, "Account suspended.")
            if permitted and g.user.role not in permitted:
                abort(403)
            return fn(*args, **kwargs)

        return check

    return wrap


def profile(u):
    return {
        "id": u.id,
        "name": u.name,
        "role": u.role,
        "area": u.area,
        "approved": u.approved,
        "active": u.active,
        "demo": u.space != "public",
    }


def issue(u):
    g.db.flush()
    token = secrets.token_urlsafe(32)
    g.db.add(
        Access(
            digest=digest(token),
            uid=u.id,
            expires=now() + (3600 if u.space != "public" else 28800),
        )
    )
    g.db.commit()
    return {"token": token, "user": profile(u)}


@app.post("/api/auth/register")
def register():
    d = body()
    if g.db.scalar(select(User.id).where(User.space == "public").offset(1999)):
        abort(503, "Registration capacity reached.")
    role = field(d, "role")
    if role not in roles:
        abort(400, "Choose a supported role.")
    u = User(
        email=account(d),
        name=field(d, "name"),
        area=field(d, "area"),
        password=generate_password_hash(password(d)),
        role=role,
        approved=role == "donor",
    )
    g.db.add(u)
    return issue(u), 201


@app.post("/api/auth/login")
def login():
    d = body()
    u = g.db.scalar(
        select(User).where(User.email == account(d), User.space == "public")
    )
    pwd = password(d)
    if (
        not check_password_hash(u.password if u else dummy_hash, pwd)
        or not u
        or not u.active
    ):
        abort(401, "Invalid credentials or account unavailable.")
    return issue(u)


@app.post("/api/auth/reset-password")
def reset():
    d = body()
    code = digest(field(d, "code"))
    session = g.db.scalar(
        delete(Access)
        .where(Access.digest == code, Access.expires > now(), Access.purpose == "reset")
        .returning(Access.uid)
    )
    if not session:
        abort(400, "Invalid or expired recovery code.")
    u = g.db.get(User, session)
    u.password = generate_password_hash(password(d))
    g.db.execute(delete(Access).where(Access.uid == session))
    g.db.commit()
    return {"ok": True}


@app.get("/api/auth/me")
@auth()
def me():
    return profile(g.user)


@app.post("/api/logout")
@auth()
def logout():
    g.db.delete(g.key)
    g.db.commit()
    return {"ok": True}


@app.post("/api/demo")
def demo():
    db = g.db
    db.execute(delete(Access).where(Access.expires <= now()))
    expired = select(User.space).where(
        User.space != "public",
        ~User.space.in_(select(User.space).join(Access, Access.uid == User.id)),
    )
    spaces = list(db.scalars(expired.distinct().limit(40)))
    if spaces:
        db.execute(delete(Donation).where(Donation.space.in_(spaces)))
        db.execute(delete(User).where(User.space.in_(spaces)))
    space = secrets.token_hex(16)
    people = [
        User(
            space=space,
            email=role + space + "@demo.invalid",
            name=name,
            role=role,
            area="Garden District",
            approved=True,
        )
        for role, name in zip(
            roles, ["Olive Kitchen", "Community Table", "Demo courier"]
        )
    ]
    db.add_all(people)
    return issue(people[0])


@app.post("/api/demo/switch")
@auth()
def switch():
    role = field(body(), "role")
    if g.user.space == "public" or role not in roles:
        abort(403)
    u = g.db.scalar(select(User).where(User.space == g.user.space, User.role == role))
    g.key.uid = u.id
    g.db.commit()
    return profile(u)


@app.get("/api/users")
@auth("admin")
def users():
    return [
        profile(u) | {"email": u.email}
        for u in g.db.scalars(
            select(User).where(User.space == "public").order_by(User.id.desc())
        )
    ]


@app.put("/api/users/<int:uid>")
@auth("admin")
def manage(uid):
    u = g.db.get(User, uid)
    if not u or u.role == "admin" or u.space != "public":
        abort(404)
    action = field(body(), "action")
    if action == "approve":
        u.approved = True
    elif action == "resume":
        u.active = True
    elif action == "suspend":
        u.active = False
        g.db.execute(delete(Access).where(Access.uid == uid))
    else:
        abort(400)
    g.db.commit()
    return profile(u)


def visible(u):
    scope = Donation.space == u.space
    if u.role == "admin":
        return scope
    if u.role == "donor":
        return and_(scope, Donation.donor == u.id)
    if not u.approved:
        return and_(scope, False)
    own, status = (
        (Donation.receiver, "Available")
        if u.role == "receiver"
        else (Donation.volunteer, "Claimed")
    )
    return and_(
        scope,
        or_(own == u.id, and_(Donation.status == status, Donation.deadline > now())),
    )


def item(i):
    row = g.db.scalar(select(Donation).where(Donation.id == i, visible(g.user)))
    if not row:
        abort(404)
    return row


def display(d):
    u = g.user
    private = u.role == "admin" or u.id in (d.donor, d.volunteer, d.receiver)
    return {
        "id": d.id,
        "food": d.food,
        "area": d.area,
        "servings": d.servings,
        "pickup": d.pickup if private else "",
        "allergens": d.allergens,
        "deadline": d.deadline,
        "prepared": d.prepared,
        "status": d.status,
        "checks": d.checks,
        "events": d.events,
    }


@app.get("/api/donations")
@auth()
def listings():
    return [
        display(d)
        for d in g.db.scalars(
            select(Donation)
            .where(visible(g.user))
            .order_by(Donation.id.desc())
            .limit(200)
        )
    ]


@app.get("/api/donations/<int:i>/photo")
@auth()
def photo(i):
    return Response(item(i).photo, mimetype="image/jpeg")


@app.post("/api/donations")
@auth("donor")
def create():
    f = request.form
    client = field(f, "client")
    u = g.user
    existing = g.db.scalar(
        select(Donation).where(Donation.donor == u.id, Donation.client == client)
    )
    if existing:
        return display(existing)
    try:
        servings = int(f.get("servings", ""))
        deadline = int(f.get("deadline", ""))
        prepared = int(f.get("prepared", ""))
    except ValueError:
        abort(400, "Check quantity and times.")
    t = now()
    if (
        not 1 <= servings <= 1000
        or not t < deadline <= t + 86400
        or not t - 86400 <= prepared <= t
    ):
        abort(
            400,
            "Use 1–1000 servings, preparation in the last day and pickup within the next day.",
        )
    if g.db.scalar(
        select(Donation.id)
        .where(Donation.donor == u.id)
        .offset(9 if u.space != "public" else 499)
    ):
        abort(429, "Listing limit reached.")
    if (g.db.scalar(select(func.sum(func.length(Donation.photo)))) or 0) > 180_000_000:
        abort(503, "Photo capacity reached. Contact a coordinator.")
    image, checks = assess(request.files.get("photo"), f)
    d = Donation(
        space=u.space,
        donor=u.id,
        food=field(f, "food"),
        area=field(f, "area"),
        servings=servings,
        pickup=field(f, "pickup", 180),
        allergens=field(f, "allergens", 200),
        deadline=deadline,
        prepared=prepared,
        checks=checks,
        photo=image,
        client=client,
        status="Available",
        events=[["Available", t]],
    )
    g.db.add(d)
    g.db.commit()
    return display(d), 201


@app.put("/api/donations/<int:i>")
@auth()
def move(i):
    u = g.user
    d = item(i)
    data = body()
    action = field(data, "action")
    change = {}
    if (
        u.role == "admin"
        and action == "remove"
        and d.status not in ("Delivered", "Cancelled", "Removed")
    ):
        target = "Removed"
    elif u.id == d.donor and d.status == "Available" and action == "cancel":
        target = "Cancelled"
    elif u.id == d.donor and d.status == "Available" and action == "edit":
        change["pickup"] = field(data, "pickup", 180)
        target = "Available"
    elif (
        u.role == "receiver"
        and action == "claim"
        and d.status == "Available"
        and data.get("reviewed") is True
    ):
        target = "Claimed"
        change["receiver"] = u.id
    elif u.role == "volunteer" and action == "assign" and d.status == "Claimed":
        target = "Assigned"
        change["volunteer"] = u.id
    elif action == "collect" and (
        (d.status == "Claimed" and d.receiver == u.id)
        or (d.status == "Assigned" and d.volunteer == u.id)
    ):
        target = "Collected"
    elif (
        action == "deliver"
        and d.status == "Collected"
        and (d.volunteer or d.receiver) == u.id
    ):
        target = "Delivered"
    else:
        abort(409, "This action is unavailable. Refresh the list.")
    guard = [Donation.id == i, Donation.status == d.status, Donation.pickup == d.pickup]
    if action not in ("cancel", "remove", "deliver"):
        guard.append(Donation.deadline > now())
    result = g.db.execute(
        update(Donation)
        .where(*guard)
        .values(
            **change,
            status=target,
            events=d.events[-49:]
            + [["Pickup edited" if action == "edit" else target, now()]],
        )
    )
    if result.rowcount != 1:
        abort(409, "The donation changed or expired. Refresh the list.")
    g.db.commit()
    return display(d)


@app.cli.command("init-db")
def init_db():
    Base.metadata.create_all(engine)


@app.cli.command("create-admin")
@click.argument("email")
@click.password_option()
def admin(email, password):
    if len(password) < 12:
        raise click.ClickException("Use at least twelve characters.")
    with Session(engine) as db:
        db.add(
            User(
                email=email.lower(),
                name="Coordinator",
                role="admin",
                area="Office",
                approved=True,
                password=generate_password_hash(password),
            )
        )
        db.commit()


@app.cli.command("recovery-code")
@click.argument("email")
def recover(email):
    with Session(engine) as db:
        u = db.scalar(
            select(User).where(
                User.email == email.lower(),
                User.space == "public",
                User.active.is_(True),
            )
        )
        if not u:
            raise click.ClickException("No active account.")
        token = secrets.token_urlsafe(24)
        db.execute(delete(Access).where(Access.uid == u.id, Access.purpose == "reset"))
        db.add(
            Access(uid=u.id, digest=digest(token), expires=now() + 600, purpose="reset")
        )
        db.commit()
        click.echo(token)


if __name__ == "__main__":
    Base.metadata.create_all(engine)
    app.run(port=5050)
