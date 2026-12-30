import { useEffect, useState, lazy, Suspense } from "react";
import {
  Sprout,
  ArrowRight,
  Camera,
  Handshake,
  Truck,
  ShieldCheck,
  ArrowLeft,
  LogOut,
} from "lucide-react";
import { api, embedded, remember, signedIn } from "./api";
const Dashboard = lazy(() => import("./Dashboard"));
const FoodUpload = lazy(() => import("./FoodUpload"));
const roles = { donor: "Donor", receiver: "NGO", volunteer: "Volunteer" };
function Landing({ go, demo, busy }) {
  return (
    <main>
      <section className="hero">
        <div>
          <span className="eyebrow">
            <Sprout />
            Community food sharing
          </span>
          <h1>
            Good food.
            <br />
            <em>Shared locally.</em>
          </h1>
          <p>
            Surplus meals shouldn’t go to waste. Connect kitchens with local
            nonprofits and volunteers to get food to people who can use it.
          </p>
          <div className="row">
            {!embedded && (
              <button className="primary" onClick={() => go("register")}>
                Join SharePlate <ArrowRight />
              </button>
            )}
            <button onClick={demo} disabled={busy}>
              {busy ? "Starting…" : "Try the demo"}
            </button>
          </div>
          <small>
            Try all three roles without signing up. Use sample details and
            photos only.
          </small>
        </div>
        <img
          src="/assets/harvest.svg"
          width="560"
          height="500"
          alt="A market crate packed with vegetables and bread"
        />
      </section>
      <section id="how">
        <span className="eyebrow">From kitchen to community</span>
        <h2>How sharing works</h2>
        <div className="steps">
          {[
            [
              Camera,
              "Offer food",
              "Photograph a batch. Describe the storage, allergens and pickup window.",
            ],
            [
              Handshake,
              "Coordinate pickup",
              "Approved NGOs search by area, review the details and claim an offer.",
            ],
            [
              Truck,
              "Complete delivery",
              "Collect directly or let an approved volunteer pick up and record delivery.",
            ],
          ].map(([Icon, title, desc]) => (
            <article key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="notice">
        <ShieldCheck />
        <div>
          <h3>A photo is only a starting point</h3>SharePlate checks photo
          quality and handling information. A person must verify the food,
          packaging and temperature history before accepting it. If in doubt,
          decline.{" "}
          <a
            href="https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety"
            rel="noreferrer"
          >
            Food handling guidance
          </a>
        </div>
      </section>
      <footer>
        SharePlate · Computer Science and Engineering capstone · No automated
        food safety certification
      </footer>
    </main>
  );
}
function Auth({ mode, go, submit, busy }) {
  const signup = mode === "register",
    reset = mode === "reset";
  return (
    <main className="auth">
      <button className="text" onClick={() => go("home")}>
        <ArrowLeft />
        Home
      </button>
      <section className="panel">
        <span className="eyebrow">SharePlate community</span>
        <h1>
          {signup
            ? "Create an account"
            : reset
              ? "Reset password"
              : "Welcome back"}
        </h1>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            submit(Object.fromEntries(new FormData(e.currentTarget)));
          }}
        >
          {signup && (
            <>
              <label>
                Join as
                <select name="role">
                  {Object.entries(roles).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <small>NGOs and volunteers require coordinator approval.</small>
              <label>
                Display name
                <input
                  required
                  name="name"
                  maxLength="80"
                  autoComplete="organization"
                />
              </label>
              <label>
                Area
                <input
                  required
                  name="area"
                  maxLength="80"
                  autoComplete="address-level2"
                />
              </label>
            </>
          )}
          {reset ? (
            <>
              <p>
                Request a one-time code from your SharePlate coordinator after
                identity verification.
              </p>
              <label>
                Recovery code
                <input required name="code" autoComplete="one-time-code" />
              </label>
            </>
          ) : (
            <label>
              Email
              <input
                autoComplete="username"
                type="email"
                name="email"
                required
                maxLength="200"
              />
            </label>
          )}
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete={
                signup || reset ? "new-password" : "current-password"
              }
              required
              minLength="12"
              maxLength="128"
            />
          </label>
          <small>Use at least 12 characters.</small>
          <button disabled={busy} className="primary">
            {busy
              ? "Please wait…"
              : signup
                ? "Register"
                : reset
                  ? "Save password"
                  : "Sign in"}
          </button>
        </form>
        <div className="row">
          <button
            className="text"
            onClick={() => go(signup || reset ? "login" : "register")}
          >
            {signup || reset ? "Log in" : "Create account"}
          </button>
          {!signup && !reset && (
            <button className="text" onClick={() => go("reset")}>
              Forgot password?
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
export default function App() {
  const [user, identify] = useState(null),
    [page, setPage] = useState(() => (signedIn() ? "loading" : "home")),
    [message, notify] = useState(""),
    [busy, wait] = useState(false),
    [created, highlight] = useState(null);
  useEffect(() => {
    if (!embedded || page === "loading" || window.parent === window) return;
    const parent = document.querySelector(
      'meta[name="portfolio-parent"]',
    )?.content;
    if (parent)
      window.parent.postMessage(
        { type: "shareplate.demo", version: 1, status: "ready" },
        parent,
      );
  }, [page]);
  function go(next) {
    setPage(next);
    notify("");
    highlight(null);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    let active = true;
    const end = () => {
      identify(null);
      go("home");
      notify(
        embedded
          ? "Demo ended. Start a new demo."
          : "Session ended. Please sign in again.",
      );
    };
    window.addEventListener("session-ended", end);
    if (signedIn())
      api("auth/me")
        .then((u) => {
          if (active) {
            identify(u);
            go("dashboard");
          }
        })
        .catch((e) => {
          if (active) {
            go("home");
            notify(e.message);
          }
        });
    return () => {
      active = false;
      window.removeEventListener("session-ended", end);
    };
  }, []);
  async function connect(path, data = {}) {
    if (busy) return;
    wait(true);
    notify("");
    try {
      const r = await api(path, data);
      if (path === "logout") {
        remember("");
        identify(null);
        go("home");
      } else if (page === "reset" && path === "auth/reset-password") {
        go("login");
        notify("Password changed. Sign in.");
      } else {
        if (r.token) remember(r.token);
        identify(r.user || r);
        go("dashboard");
      }
    } catch (err) {
      notify(err.message);
      window.scrollTo(0, 0);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <a className="skip" href="#body">
        Skip to content
      </a>
      <header>
        <nav>
          <button
            className="brand"
            onClick={() => go(user ? "dashboard" : "home")}
          >
            <Sprout />
            SharePlate
          </button>
          {user ? (
            <button disabled={busy} onClick={() => connect("logout")}>
              <LogOut />
              {user.demo ? "Exit demo" : "Log out"}
            </button>
          ) : (
            !embedded && (
              <>
                <button className="text" onClick={() => go("login")}>
                  Log in
                </button>
                <button className="primary" onClick={() => go("register")}>
                  Join now
                </button>
              </>
            )
          )}
        </nav>
      </header>
      <div id="body" tabIndex={-1}>
        {message && (
          <p className="banner" role="alert">
            {message}
          </p>
        )}
        {user?.demo && (
          <div className="demo">
            <strong>Private demo · use sample data only</strong>
            <div className="row">
              {Object.entries(roles).map(([k, v]) => (
                <button
                  key={k}
                  aria-pressed={user.role === k}
                  disabled={busy}
                  onClick={() => connect("demo/switch", { role: k })}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        )}
        <Suspense fallback={<p role="status">Loading…</p>}>
          {page === "loading" ? (
            <p role="status">Restoring session…</p>
          ) : user ? (
            page === "offer" ? (
              <FoodUpload
                user={user}
                back={() => go("dashboard")}
                complete={(d) => {
                  go("dashboard");
                  highlight(d.id);
                }}
              />
            ) : (
              <Dashboard
                key={user.id}
                user={user}
                create={() => go("offer")}
                created={created}
              />
            )
          ) : page === "home" ? (
            <Landing go={go} busy={busy} demo={() => connect("demo")} />
          ) : (
            <Auth
              key={page}
              mode={page}
              go={go}
              busy={busy}
              submit={(data) =>
                connect(
                  "auth/" + (page === "reset" ? "reset-password" : page),
                  data,
                )
              }
            />
          )}
        </Suspense>
      </div>
    </>
  );
}
