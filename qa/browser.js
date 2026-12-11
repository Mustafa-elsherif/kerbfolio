import { chromium } from "playwright";
import { server } from "./serve.js";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
if (!process.env.APP_URL)
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url =
  process.env.APP_URL || "http://127.0.0.1:" + server.address().port + "/";
const browser = await chromium.launch(
  process.platform === "win32"
    ? { channel: "msedge", chromiumSandbox: true }
    : {},
);
try {
  for (const width of [360, 390, 768, 1024, 1440]) {
    const page = await browser.newPage({
      viewport: { width, height: width < 600 ? 840 : 990 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(8000);
    let errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto(url);
    await page.waitForSelector("[data-ready]");
    await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    async function audit() {
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      let issues = await page.evaluate(async () =>
        (
          await axe.run({
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            },
          })
        ).violations.map((v) => [
          v.id,
          v.nodes.slice(0, 3).map((n) => n.target),
        ]),
      );
      assert.deepEqual(issues, []);
    }
    await audit();
    if (process.env.CAPTURE && [390, 1440].includes(width)) {
      mkdirSync("assets", { recursive: true });
      await page.screenshot({
        path: "assets/" + width + ".png",
        fullPage: true,
      });
    }
    await page.keyboard.press("Tab");
    assert(await page.evaluate(() => document.activeElement !== document.body));
    const before = await page.innerText("#score");
    await page.selectOption("select#f0", "1");
    assert.notEqual(await page.innerText("#score"), before);
    await page.click("#profile button:last-child");
    assert.equal(await page.inputValue("#f4"), "5");
    assert.match(await page.innerText("#warning"), /Sparse/);
    await page.click("#reset");
    assert.equal(await page.innerText("#score"), before);
    await page.click("summary");
    assert.match(await page.innerText("#metrics"), /11,613/);
    await audit();
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
  const bad = await browser.newPage();
  await bad.route("**/model.json", (r) => r.abort());
  await bad.goto(url);
  await bad.waitForSelector("#retry");
  await bad.unroute("**/model.json");
  await bad.click("#retry");
  await bad.waitForSelector("[data-ready]");
} finally {
  await browser.close();
  server.close();
}
