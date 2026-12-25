// Run with Playwright and Chromium installed.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { join } = require("node:path");
async function test() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    for (const width of [320, 390, 768, 1366]) {
      const p = await browser.newPage({
        viewport: { width, height: 740 },
        isMobile: width < 500,
        hasTouch: width < 500,
      });
      const errors = [];
      p.on("dialog", (d) => d.accept());
      p.setDefaultTimeout(4000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (
          url.origin !== "https://example.org" ||
          !url.pathname.startsWith("/Statecraft/")
        ) {
          errors.push(url.href);
          return route.abort();
        }
        const file = url.pathname.split("/").pop() || "index.html";
        return route.fulfill({ path: join(__dirname, file) });
      });
      await p.goto("https://example.org/Statecraft/");
      const check = async () =>
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "overflow " +
            width +
            " " +
            (await p.locator("nav .active").allTextContents()),
        );
      await check();
      const legacy = {
        country: "India",
        leader: "Test",
        date: "2024-01-31T12:00:00.000Z",
        history: ["Instruction: <img src=x>"],
        report: "Old",
      };
      await p.evaluate(
        (s) => localStorage.setItem("statecraft", JSON.stringify(s)),
        legacy,
      );
      await p.reload();
      assert.deepEqual(
        await p.evaluate(() =>
          JSON.parse(localStorage.getItem("statecraft.legacy")),
        ),
        legacy,
      );
      for (const tab of [
        "Overview",
        "Budget",
        "Politics",
        "World",
        "Journal",
      ]) {
        await p
          .getByText(tab, { exact: true })
          .first()
          .click({ timeout: 3000 });
        await check();
        if (tab === "Budget")
          await p.locator('[aria-label="Tax plus 1"]').click();
        if (tab === "World")
          await p.getByText("Summit", { exact: true }).click();
      }
      assert.ok((await p.locator("#view").innerText()).includes("<img src=x>"));
      await p.fill("#decision", "Build schools");
      await p.click("#submit");
      for (const id of ["week", "month", "half"]) await p.click("#" + id);
      await p.reload();
      const s = await p.evaluate(() =>
        JSON.parse(localStorage.getItem("statecraft")),
      );
      assert.equal(s.tax, 22);
      assert.ok(s.history.includes("Instruction: Build schools"));
      assert.ok(s.series.length > 30);
      await check();
      await p.getByText("Journal", { exact: true }).click();
      await p.click("#reset");
      await p.fill("#leader", "New");
      await p.click("#start");
      assert.equal(await p.locator("#nation").innerText(), "United Kingdom");
      assert.equal(await p.locator("#earth .playable").count(), 15);
      await p.click(".pin.urgent");
      await p.click("#build");
      await p.reload();
      assert.ok((await p.innerText("#view")).includes("In progress"));
      await p.click("#globe");
      await p.click('.pin[aria-label="Brazil"]');
      assert.equal(await p.inputValue("#partner"), "Brazil");
      await p.getByText("Map", { exact: true }).click();
      await p.click("#plus");
      await p.click("#home");
      await check();
      assert.deepEqual(errors, []);
      console.log("Passed", width);
      await p.close();
    }
  } finally {
    await browser.close();
  }
}
test();
