const { chromium } = require("../frontend/node_modules/playwright"),
  Axe = require("../frontend/node_modules/@axe-core/playwright").default,
  fs = require("fs"),
  assert = require("node:assert/strict");
const baseURL = process.env.QA_URL || "http://127.0.0.1:5051",
  live = !!process.env.QA_URL,
  dir = "evidence/" + (live ? "production-" : "");
const stats = { baseURL, camera: [], axe: {}, errors: [], routes: [] };
(async () => {
  const b = await chromium.launch({
    channel: "chrome",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  const ctx = await b.newContext({
    baseURL,
    viewport: { width: 1366, height: 730 },
    recordVideo: { dir: "work", size: { width: 1100, height: 588 } },
  });
  if (live) await ctx.grantPermissions(["camera"], { origin: baseURL });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  await p.addInitScript(() => {
    window.metrics = { cls: 0, lcp: 0, longestEvent: 0 };
    window.streams = [];
    const orig = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (...a) => {
      const s = await orig(...a);
      streams.push(s);
      return s;
    };
    for (const type of ["largest-contentful-paint", "layout-shift", "event"])
      new PerformanceObserver((l) =>
        l.getEntries().forEach((e) => {
          if (type === "event")
            metrics.longestEvent = Math.max(metrics.longestEvent, e.duration);
          else if (type === "layout-shift") {
            if (!e.hadRecentInput) metrics.cls += e.value;
          } else metrics.lcp = e.startTime;
        }),
      ).observe({ type, buffered: true, durationThreshold: 16 });
  });
  p.on("pageerror", (err) => stats.errors.push(err.message));
  p.on("response", (r) => {
    if (r.url().includes("/api/"))
      stats.routes.push([new URL(r.url()).pathname, r.status()]);
  });
  const btn = (name) => p.getByRole("button", { name, exact: true }),
    click = (name) => btn(name).click(),
    wait = () => p.waitForTimeout(450),
    snap = async (name, fullPage = true) => {
      await wait();
      await p.screenshot({ path: dir + name + ".png", fullPage });
      console.log(name);
    },
    scan = async (n) => {
      const a = await new Axe({ page: p })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      stats.axe[n] = a.violations.map((v) => [
        v.id,
        v.nodes.map((n) => n.target),
      ]);
    };
  try {
    const health = await ctx.request.get("/api/health", { timeout: 90000 });
    assert.equal(health.status(), 200);
    assert.equal((await ctx.request.get("/api/users")).status(), 401);
    await p.goto("/");
    await snap("landing");
    stats.home = await p.evaluate(() => ({ ...metrics }));
    await scan("landing");
    if (!live) {
      await click("Log in");
      await snap("login");
      await click("Create account");
      await snap("register");
      await scan("register");
      await click("Home");
    }
    await click("Try the demo");
    await btn("New donation").waitFor();
    await snap("donor");
    await click("New donation");
    await snap("donation");
    await scan("form");
    for (const [n, v] of Object.entries({
      food: "Vegetable rice",
      servings: "12",
      allergens: "Rice, peas, sesame oil. Contains sesame.",
      pickup: "Community hall, front desk",
    }))
      await p.locator("[name=" + n + "]").fill(v);
    await p.locator("select[name=storage]").selectOption("Chilled");
    await p.getByRole("checkbox").check();
    await click("Take photo");
    await p.waitForFunction(
      () => document.querySelector("video")?.videoWidth > 0,
    );
    await btn("Capture photo").waitFor();
    if (!live) await scan("camera");
    for (const [width, height] of live
      ? [[1366, 730]]
      : [
          [320, 568],
          [360, 640],
          [390, 844],
          [768, 1024],
          [1024, 480],
          [1440, 900],
          [1920, 1080],
          [844, 390],
          [1366, 730],
        ]) {
      await p.setViewportSize({ width, height });
      await wait();
      const data = await btn("Capture photo").evaluate((el) => {
        const { top, bottom, x, y, width, height } = el.getBoundingClientRect();
        return {
          top,
          bottom,
          centerHit:
            document
              .elementFromPoint(x + width / 2, y + height / 2)
              ?.closest("button") === el,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      stats.camera.push({ width, height, ...data });
      assert(
        data.top > 0 &&
          data.bottom <= height &&
          data.centerHit &&
          data.overflow <= 0,
        JSON.stringify(data),
      );
      if ([390, 844, 1366].includes(width))
        await snap("camera-" + width, false);
    }
    await click("Capture photo");
    await btn("Retake").waitFor();
    await snap("captured", false);
    await click("Retake");
    await p.waitForFunction(
      () => document.querySelector("video")?.readyState >= 2,
    );
    await wait();
    await click("Capture photo");
    await click("Use photo");
    await p.locator(".preview").waitFor();
    assert(
      await p.evaluate(
        () => streams.length >= 2 && streams.every((s) => !s.active),
      ),
    );
    await click("Check and publish");
    await p.getByText(/Donation published/).waitFor();
    await p.locator("img").first().waitFor();
    await snap("verification");
    await scan("listing");
    await click("NGO");
    await btn("Review details").waitFor();
    await click("Review details");
    await snap("receiver");
    await p.getByRole("checkbox").check();
    await click("Claim donation");
    await p.getByText(/Donation updated.*Claimed/).waitFor();
    await click("Volunteer");
    await btn("Review details").waitFor();
    await click("Review details");
    await snap("volunteer");
    for (const n of [
      "Accept route",
      "Confirm collection",
      "Confirm delivery",
    ]) {
      await wait();
      await click(n);
    }
    await p.getByText(/Donation updated.*Delivered/).waitFor();
    await click("Donor");
    await btn("New donation").waitFor();
    await click("Review details");
    await p
      .getByText(/Delivered . /)
      .last()
      .waitFor();
    await snap("tracking");
    stats.end = await p.evaluate(() => metrics);
    await click("Exit demo");
    await btn("Try the demo").waitFor();
    assert.equal(stats.errors.length, 0);
    for (const violations of Object.values(stats.axe))
      assert.deepEqual(violations, []);
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(-550));
    throw e;
  } finally {
    fs.writeFileSync(dir + "journey.json", JSON.stringify(stats, null, 2));
    await ctx.close();
    await p.video().saveAs(dir + "journey.webm");
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
