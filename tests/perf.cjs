const { chromium } = require("../frontend/node_modules/playwright"),
  fs = require("fs"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  const result = { version: browser.version(), samples: [], console: [] };
  try {
    for (const width of [1366, 390])
      for (let i = 0; i < 3; i++) {
        const context = await browser.newContext({
          baseURL: process.env.QA_URL,
          viewport: { width, height: width === 390 ? 844 : 730 },
          isMobile: width === 390,
          hasTouch: width === 390,
        });
        const p = await context.newPage();
        await p.addInitScript({
          content:
            fs.readFileSync(
              "work/node_modules/web-vitals/dist/web-vitals.iife.js",
              "utf8",
            ) +
            ';window.sample={};for(const n of ["LCP","CLS","INP"])webVitals["on"+n](m=>sample[n]=m.value,{reportAllChanges:true})',
        });
        p.on("console", (m) => {
          if (m.type() === "error") result.console.push(m.text());
        });
        const res = await p.goto("/", { timeout: 90000 });
        assert.equal(res.status(), 200);
        assert.equal(res.headers()["x-frame-options"], "DENY");
        await p.waitForTimeout(1800);
        for (const name of [
          "Log in",
          "Create account",
          "Home",
          "Join now",
          "Home",
        ]) {
          await p.getByRole("button", { name, exact: true }).click();
          await p.waitForTimeout(300);
        }
        const stats = await p.evaluate(async () => {
          const t = performance.now();
          const res = await fetch("/api/health");
          return {
            ...sample,
            health: await res.json(),
            healthMs: Math.round(performance.now() - t),
            secure: isSecureContext,
            ttfb: performance.getEntriesByType("navigation")[0].responseStart,
          };
        });
        assert.equal(stats.health.status, "ok");
        result.samples.push({ width, ...stats });
        console.log(width, stats.LCP, stats.CLS, stats.INP);
        await context.close();
      }
  } finally {
    fs.writeFileSync("evidence/vitals.json", JSON.stringify(result, null, 2));
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
