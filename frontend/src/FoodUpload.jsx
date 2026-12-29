import { useState, useRef } from "react";
import { Camera as Lens, Upload, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Camera } from "./Camera";
import { api } from "./api";
const when = (ms) =>
  new Date(ms - new Date(ms).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
export default function FoodUpload({ user, back, complete }) {
  const [camera, open] = useState(false),
    [photo, set] = useState(null),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const file = useRef(null),
    [client] = useState(() => crypto.randomUUID());
  const [start] = useState(Date.now);
  function selectPhoto(f) {
    open(false);
    warn("");
    set(null);
    if (!f) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
      f.size > 5242880
    ) {
      warn("Choose a JPEG, PNG or WebP photo up to 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set({ f, url: reader.result });
    reader.onerror = () => warn("We could not read this file.");
    reader.readAsDataURL(f);
  }
  async function submit(e) {
    e.preventDefault();
    if (!photo) {
      warn("Take or upload a food photo first.");
      return;
    }
    if (busy) return;
    const data = new FormData(e.currentTarget);
    for (const k of ["deadline", "prepared"])
      data.set(k, Math.floor(new Date(data.get(k)).getTime() / 1000));
    data.set("client", client);
    data.set("photo", photo.f);
    wait(true);
    warn("");
    try {
      complete(await api("donations", data));
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <main className="narrow">
      <button className="text" onClick={back}>
        <ArrowLeft /> Dashboard
      </button>
      <h1>Offer surplus food</h1>
      <p>
        List one batch at a time. Use a public pickup point and leave out
        personal details.
      </p>
      <form onSubmit={submit} className="panel form">
        <h2>Food photo</h2>
        {photo && (
          <img
            className="preview"
            src={photo.url}
            alt="Selected donation"
            onError={() => {
              set(null);
              warn("This image is damaged. Choose another.");
            }}
          />
        )}
        <div className="row">
          {window.self === window.top && location.pathname !== "/embed" && (
            <button type="button" onClick={() => open(true)}>
              <Lens />
              Take photo
            </button>
          )}
          <button type="button" onClick={() => file.current.click()}>
            <Upload />
            Upload image
          </button>
        </div>
        <input
          ref={file}
          hidden
          type="file"
          aria-label="Food image"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            selectPhoto(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <small>
          JPEG, PNG or WebP · up to 5 MB. Avoid people, addresses and private
          information.
        </small>
        <h2>Batch details</h2>
        <div className="pair">
          <label>
            Food name
            <input
              name="food"
              required
              maxLength="80"
              placeholder="e.g. Vegetable rice"
            />
          </label>
          <label>
            Servings
            <input name="servings" type="number" required min="1" max="1000" />
          </label>
          <label>
            Prepared at
            <input
              type="datetime-local"
              name="prepared"
              required
              defaultValue={when(start - 600000)}
              max={when(start)}
              min={when(start - 86400000)}
            />
          </label>
          <label>
            Pickup by
            <input
              type="datetime-local"
              name="deadline"
              required
              defaultValue={when(start + 3600000)}
              min={when(start + 60000)}
              max={when(start + 86400000)}
            />
          </label>
          <label>
            Storage
            <select name="storage" required defaultValue="">
              <option value="" disabled>
                Choose storage
              </option>
              {["Chilled", "Hot held", "Shelf stable", "Unknown"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Ingredients and allergens
            <input required maxLength="200" name="allergens" />
          </label>
        </div>
        <h2>Pickup</h2>
        <label>
          Area
          <input name="area" required maxLength="80" defaultValue={user.area} />
        </label>
        <label>
          Pickup instructions
          <input
            name="pickup"
            maxLength="180"
            required
            placeholder="Shared with the assigned team"
          />
        </label>
        <label className="check">
          <input type="checkbox" name="sealed" value="yes" required />I confirm
          the food is securely packed and its handling history is known.
        </label>
        <p className="notice">
          The check looks at photo quality and your declarations. A photo cannot
          detect contamination or establish safety. Follow local food donation
          rules and do not share uncertain food.
        </p>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          <CheckCircle2 />
          {busy ? "Checking photo…" : "Check and publish"}
        </button>
      </form>
      {camera && (
        <Camera
          onClose={() => open(false)}
          onUse={selectPhoto}
          onUpload={() => {
            open(false);
            file.current.click();
          }}
        />
      )}
    </main>
  );
}
