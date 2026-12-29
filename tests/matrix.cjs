const { chromium } = require("../frontend/node_modules/playwright"),
  fs = require("fs"),
  assert = require("node:assert/strict"),
  Axe = require("../frontend/node_modules/@axe-core/playwright").default;
const live = !!process.env.QA_URL,
  baseURL = process.env.QA_URL || "http://127.0.0.1:5051",
  dir = "evidence/" + (live ? "production-" : ""),
  report = { widths: {}, errors: [] };
(async () => {
  const b = await chromium.launch({
    channel: "msedge",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  const ctx = await b.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  if (live) await ctx.grantPermissions(["camera"], { origin: baseURL });
  const p = await ctx.newPage();
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => report.errors.push(e.message));
  const btn = (name) => p.getByRole("button", { name, exact: true }),
    click = (name) => btn(name).click(),
    fill = async (data) => {
      for (const [n, v] of Object.entries(data))
        await p.locator("[name=" + n + "]").fill(v);
    },
    snap = async (name) => {
      await p.waitForTimeout(300);
      await p.screenshot({ path: dir + name + ".png", fullPage: true });
      console.log(name);
    };
  const check = async (n) => {
    report.widths[n] = [];
    for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
      await p.setViewportSize({ width, height: 844 });
      const dx = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      report.widths[n].push([width, dx]);
      assert(dx <= 0, n + width + " overflow " + dx);
    }
    await p.setViewportSize({ width: 390, height: 844 });
  };
  const password = require("crypto").randomUUID(),
    email =
      "qa-" + require("crypto").randomUUID().slice(0, 8) + "@example.invalid";
  const login = async (email, password) => {
    await click("Log in");
    await fill({ email, password });
    await click("Sign in");
    await btn("Log out").waitFor();
  };
  try {
    await p.goto("/", { timeout: 90000 });
    await snap("mobile");
    await check("landing");
    await click("Join now");
    await check("register");
    await fill({ name: "Test Kitchen", area: "Garden", email, password });
    await click("Register");
    await btn("New donation").waitFor();
    await click("Log out");
    await login(email, password);
    await p.reload();
    await btn("New donation").waitFor();
    await check("donor");
    assert.equal(await p.locator("article").count(), 0);
    await click("Log out");
    report.registration = true;
    if (!live) {
      await click("Join now");
      await p.locator("[name=role]").selectOption("receiver");
      await fill({
        name: "Test Pantry",
        area: "Garden",
        email: "ngo@example.invalid",
        password,
      });
      await click("Register");
      await p.getByText(/awaiting coordinator/).waitFor();
      await click("Log out");
      await login("coordinator@example.invalid", process.env.QA_PASSWORD);
      await btn("Approve Test Pantry").waitFor();
      await check("admin");
      await p.setViewportSize({ width: 1366, height: 730 });
      await snap("admin");
      report.adminAxe = (
        await new Axe({ page: p })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations.map((v) => v.id);
      await click("Approve Test Pantry");
      await btn("Approve Test Pantry").waitFor({ state: "hidden" });
      await click("Suspend Test Kitchen");
      await click("Resume Test Kitchen");
      await btn("Suspend Test Kitchen").waitFor();
      await click("Log out");
      await login("ngo@example.invalid", password);
      await p.getByRole("searchbox").waitFor();
      await click("Log out");
      report.admin = true;
    }
    await click("Try the demo");
    await click("New donation");
    await check("offer");
    await snap("mobile-form");
    await btn("Take photo").tap();
    await p.waitForFunction(
      () => document.querySelector("video")?.readyState >= 2,
    );
    await btn("Capture photo").tap();
    await btn("Retake").waitFor();
    await btn("Use photo").tap();
    await p.locator(".preview").waitFor();
    report.edgeCapture = true;
    for (const [err, match] of [
      ["NotAllowedError", /permission was denied/],
      ["NotFoundError", /No camera/],
      ["NotReadableError", /Camera busy/],
    ]) {
      await p.evaluate((e) => {
        navigator.mediaDevices.getUserMedia = async () => {
          throw new DOMException("", e);
        };
      }, err);
      await click("Take photo");
      await p.getByText(match).waitFor();
      await snap(err);
      if (err === "NotReadableError") {
        const [file] = await Promise.all([
          p.waitForEvent("filechooser"),
          click("Upload"),
        ]);
        await file.setFiles("evidence/landing.png");
      } else await p.keyboard.press("Escape");
    }
    await p.locator(".preview").waitFor();
    await fill({
      food: "Test batch",
      servings: "5",
      allergens: "Rice",
      pickup: "Main desk",
    });
    await p.locator("[name=storage]").selectOption("Chilled");
    await p.getByRole("checkbox").check();
    await click("Check and publish");
    await p.getByText(/Donation published/).waitFor();
    await p.reload();
    await btn("Review details").waitFor();
    await click("Review details");
    await p.locator("img").first().waitFor();
    await snap("uploaded");
    await check("listing");
    report.upload = true;
    const other = await b.newContext({ baseURL });
    const token = (await (await other.request.post("/api/demo")).json()).token;
    assert(token);
    const own = await other.request.get("/api/donations", {
      headers: { Authorization: "Bearer " + token },
    });
    assert.deepEqual(await own.json(), []);
    report.isolated = true;
    await other.close();
    await click("Exit demo");
    await p.goto("/embed");
    assert.equal(await btn("Log in").count(), 0);
    assert.equal(
      await p.evaluate(() => document.featurePolicy.allowsFeature("camera")),
      false,
    );
    if (!live) {
      await p.route("https://app.example/**", async (r) => {
        const target = baseURL + new URL(r.request().url()).pathname;
        const response = await r.fetch({ url: target });
        await r.fulfill({ response });
      });
      await p.route("https://portfolio.example/", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: '<iframe sandbox="allow-forms allow-scripts allow-same-origin" allow="camera" src="https://app.example/embed"></iframe>',
        }),
      );
      await p.goto("https://portfolio.example/");
      const f = p.frameLocator("iframe");
      await f.getByText("Try the demo").click();
      await f.getByText("New donation").click();
      await f.getByText("Upload image").waitFor();
      await f.locator("input[type=file]").setInputFiles("evidence/landing.png");
      await f.locator(".preview").waitFor();
      assert.equal(
        await f
          .locator("body")
          .evaluate(() => document.featurePolicy.allowsFeature("camera")),
        false,
      );
      report.embedded = true;
    }
    assert.deepEqual(report.errors, []);
    report.complete = true;
    console.log("passed");
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(-400));
    throw e;
  } finally {
    fs.writeFileSync(dir + "matrix.json", JSON.stringify(report, null, 2));
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
