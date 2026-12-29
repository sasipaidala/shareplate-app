import { useState, useEffect, useCallback, useRef } from "react";
import { api } from "./api";
import {
  ArrowRight,
  Plus,
  RefreshCw,
  MapPin,
  Clock,
  CheckCircle2,
  Inbox,
} from "lucide-react";
const date = (t) =>
  new Date(t * 1000).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const titles = {
  donor: "Your donations",
  receiver: "NGO collections",
  volunteer: "Volunteer routes",
  admin: "Coordinator desk",
};
const finished = ["Delivered", "Cancelled", "Removed"];
function Photo({ id }) {
  const [url, set] = useState(""),
    [error, warn] = useState(false);
  useEffect(() => {
    let src,
      alive = true;
    const c = new AbortController();
    api("donations/" + id + "/photo", undefined, "GET", c.signal)
      .then((b) => {
        if (alive) {
          src = URL.createObjectURL(b);
          set(src);
        }
      })
      .catch(() => {
        if (alive) warn(true);
      });
    return () => {
      alive = false;
      c.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [id]);
  return url ? (
    <img className="preview" src={url} alt="Donor food photo" />
  ) : (
    <p role="status">
      {error ? "Photo unavailable. Refresh to retry." : "Loading photo…"}
    </p>
  );
}
function Listing({ d, user, act, busy, time, created }) {
  const [open, toggle] = useState(created),
    [checked, confirm] = useState(false);
  const expired =
    d.deadline <= time &&
    !finished.includes(d.status) &&
    d.status !== "Collected";
  const action = (name, label, disabled = false) => (
    <button
      className={name === "remove" || name === "cancel" ? "danger" : "primary"}
      disabled={disabled || busy}
      onClick={() => act("donations/" + d.id, name, { reviewed: checked })}
    >
      {label}
    </button>
  );
  const role = user.role,
    ngo = role === "receiver",
    available = d.status === "Available";
  return (
    <article className="listing">
      <div className="row">
        <span className="badge">{expired ? "Pickup expired" : d.status}</span>
        <small>
          #{d.id} · {d.servings} servings
        </small>
      </div>
      <h3>{d.food}</h3>
      <p>
        <MapPin />
        {d.area}
        {user.area.toLowerCase() === d.area.toLowerCase() ? " · Your area" : ""}
      </p>
      <p>
        <Clock />
        By {date(d.deadline)}
      </p>
      <button aria-expanded={open} onClick={() => toggle(!open)}>
        {open ? "Hide details" : "Review details"}
        <ArrowRight />
      </button>
      {open && (
        <div className="details">
          <Photo id={d.id} />
          <h4>
            <CheckCircle2 /> Photo quality checked
          </h4>
          <p>
            {d.checks.width} × {d.checks.height} · Brightness{" "}
            {d.checks.brightness}/255 · Contrast {d.checks.contrast}
          </p>
          <p>
            Prepared {date(d.prepared)} · {d.checks.storage}
          </p>
          <p>
            <strong>Ingredients and allergens</strong> · {d.allergens}
          </p>
          <p className="notice">
            {d.checks.note} A photo cannot establish food safety.
          </p>
          {d.pickup && (
            <p>
              <strong>Pickup</strong> · {d.pickup}
            </p>
          )}
          <h4>Journey</h4>
          <ol>
            {d.events.map(([s, t], i) => (
              <li key={i}>
                {s} · {date(t)}
              </li>
            ))}
          </ol>
          {role === "donor" && available && (
            <>
              {!expired && (
                <form
                  className="form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act("donations/" + d.id, "edit", {
                      pickup: e.target.elements.pickup.value,
                    });
                  }}
                >
                  <label>
                    Pickup instructions
                    <input
                      key={d.pickup}
                      name="pickup"
                      required
                      maxLength="180"
                      defaultValue={d.pickup}
                    />
                  </label>
                  <button disabled={busy}>Save changes</button>
                </form>
              )}
              {action("cancel", "Cancel donation")}
            </>
          )}
          {ngo && available && !expired && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => confirm(e.target.checked)}
                />
                I reviewed the declarations. I will verify condition and
                handling at collection.
              </label>
              {action("claim", "Claim donation", !checked)}
            </>
          )}
          {role === "volunteer" &&
            d.status === "Claimed" &&
            !expired &&
            action("assign", "Accept route")}
          {!expired &&
            ((ngo && d.status === "Claimed") ||
              (role === "volunteer" && d.status === "Assigned")) &&
            action("collect", "Confirm collection")}
          {d.status === "Collected" &&
            (role === "volunteer" ||
              (ngo && !d.events.some(([s]) => s === "Assigned"))) &&
            action("deliver", "Confirm delivery")}
          {role === "admin" &&
            !finished.includes(d.status) &&
            action("remove", "Remove listing")}
        </div>
      )}
    </article>
  );
}
export default function Dashboard({ user, create, created }) {
  const [rows, set] = useState(null),
    [people, users] = useState([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [query, find] = useState(""),
    [filter, choose] = useState("All"),
    [time, tick] = useState(() => Date.now() / 1000);
  const [message, say] = useState(
    created ? "Donation published. Review your photo check below." : "",
  );
  const admin = user.role === "admin",
    pending = !user.approved;
  const ref = useRef(null);
  const load = useCallback(async () => {
    ref.current?.abort();
    const version = new AbortController();
    ref.current = version;
    try {
      const [items, accounts] = await Promise.all([
        api("donations", undefined, "GET", version.signal),
        admin ? api("users", undefined, "GET", version.signal) : [],
      ]);
      if (!version.signal.aborted) {
        set(items);
        users(accounts);
        warn("");
        tick(Date.now() / 1000);
      }
    } catch (e) {
      if (!version.signal.aborted) warn(e.message);
    }
  }, [admin]);
  useEffect(() => {
    const id = setTimeout(load, 0);
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 60000);
    return () => {
      ref.current?.abort();
      clearTimeout(id);
      clearInterval(timer);
    };
  }, [load]);
  async function act(path, action, extra = {}) {
    if (busy) return;
    wait(true);
    say("");
    warn("");
    try {
      const r = await api(path, { action, ...extra }, "PUT");
      say(r.status ? "Donation updated · " + r.status : "Account updated");
      choose("All");
      await load();
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  const visible = (rows || [])
    .filter(
      (d) =>
        (filter === "All" || d.status === filter) &&
        (d.food + " " + d.area).toLowerCase().includes(query.toLowerCase()),
    )
    .sort(
      (a, b) => Number(b.area === user.area) - Number(a.area === user.area),
    );
  return (
    <main>
      <div className="heading">
        <div>
          <span className="eyebrow">
            {user.name} · {user.area}
          </span>
          <h1>{titles[user.role]}</h1>
        </div>
        {user.role === "donor" && (
          <button className="primary" onClick={create}>
            <Plus />
            New donation
          </button>
        )}
      </div>
      {pending && (
        <p className="notice">
          Your account is awaiting coordinator approval. Sign in again after
          approval.
        </p>
      )}
      {admin && (
        <section className="panel">
          <h2>Account review</h2>
          <p>
            {people.length} accounts ·{" "}
            {people.filter((u) => !u.approved).length} pending approval
          </p>
          {people
            .filter((u) => u.role !== "admin")
            .map((u) => (
              <div className="person" key={u.id}>
                <span>
                  {u.name} · {u.role} · {u.area}
                  <br />
                  {u.email}
                </span>
                <div className="row">
                  {!u.approved && (
                    <button
                      disabled={busy}
                      onClick={() => act("users/" + u.id, "approve")}
                    >
                      Approve {u.name}
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() =>
                      act("users/" + u.id, u.active ? "suspend" : "resume")
                    }
                  >
                    {u.active ? "Suspend" : "Resume"} {u.name}
                  </button>
                </div>
              </div>
            ))}
        </section>
      )}
      {rows && (
        <div className="summary">
          {[
            ["Recent offers", rows.length],
            [
              "Available",
              rows.filter((d) => d.status === "Available" && d.deadline > time)
                .length,
            ],
            ["Delivered", rows.filter((d) => d.status === "Delivered").length],
          ].map(([title, n]) => (
            <div key={title}>
              <strong>{n}</strong> {title}
            </div>
          ))}
        </div>
      )}
      <div className="tools">
        <label>
          Search
          <input
            type="search"
            placeholder="Food or area"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <label>
          Status
          <select value={filter} onChange={(e) => choose(e.target.value)}>
            {[
              "All",
              "Available",
              "Claimed",
              "Assigned",
              "Collected",
              "Delivered",
              "Cancelled",
              "Removed",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button onClick={load}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      <p role="status">{message}</p>
      {error && <p role="alert">{error}</p>}
      {!rows && !error && <p role="status">Loading donations…</p>}
      {rows && !visible.length && (
        <section className="empty">
          <Inbox />
          <h2>
            {query || filter !== "All" ? "No matches" : "Nothing here yet"}
          </h2>
          <p>
            {user.role === "donor"
              ? "Add a batch to start its pickup journey."
              : "New offers or assignments appear here. Refresh to check again."}
          </p>
        </section>
      )}
      <div className="cards">
        {visible.map((d) => (
          <Listing
            key={d.id}
            d={d}
            user={user}
            created={created === d.id}
            act={act}
            busy={busy}
            time={time}
          />
        ))}
      </div>
    </main>
  );
}
