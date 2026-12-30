export const embedded =
  location.pathname === "/embed" || window.self !== window.top;
const storage = embedded ? "sp-demo" : "sp-access";
let token = "";
try {
  token = sessionStorage.getItem(storage) || "";
} catch {
  /* Third-party storage may be disabled. */
}
export function remember(value) {
  token = value;
  try {
    if (value) sessionStorage.setItem(storage, value);
    else sessionStorage.removeItem(storage);
  } catch {
    /* Keep the in-memory session. */
  }
}
export const signedIn = () => !!token;
export async function api(path, data, method = data ? "POST" : "GET", signal) {
  const headers = embedded ? { "X-SharePlate-Mode": "demo" } : {};
  if (token) headers.Authorization = "Bearer " + token;
  const form = data instanceof FormData;
  if (data && !form) headers["Content-Type"] = "application/json";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort);
  try {
    const r = await fetch("/api/" + path, {
      method,
      headers,
      body: form ? data : JSON.stringify(data),
      signal: controller.signal,
      credentials: "omit",
    });
    if (r.ok && r.headers.get("Content-Type")?.startsWith("image/"))
      return await r.blob();
    if (!r.headers.get("Content-Type")?.includes("application/json"))
      throw Error("Unexpected server response. Please retry.");
    const result = await r.json();
    if (!r.ok) {
      if (r.status === 401 && path !== "auth/login") {
        remember("");
        window.dispatchEvent(new Event("session-ended"));
      }
      throw Error(result.error || "Request unsuccessful.");
    }
    if (
      embedded &&
      (path === "auth/me" || path === "demo" || path === "demo/switch") &&
      (result.user ?? result).demo !== true
    ) {
      remember("");
      throw Error("Only a private demo is available here.");
    }
    return result;
  } catch (e) {
    if (e.name === "AbortError" || e instanceof TypeError)
      throw Error("Connection interrupted. Check your network and retry.", {
        cause: e,
      });
    throw e;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
