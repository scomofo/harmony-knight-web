import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { unitById } from "../src/lib/game/course.ts";
import { servedChecks } from "../src/lib/game/learning.ts";
import { checkedOutputPath, checkedUrl } from "./browser-guard.mjs";

const url = checkedUrl(process.argv[2] ?? "http://127.0.0.1:8086");
const out = checkedOutputPath(process.argv[3] ?? "/workspace/screenshots/harmony-return", [
  "/workspace/screenshots",
]);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.HARMONY_BROWSER_PATH || undefined,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  timezoneId: "America/New_York",
});
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
const button = (name) => page.getByRole("button", { name, exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const state = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("harmony-knight-save")).state);
const at = async (time) => page.clock.setFixedTime(new Date(time + "-05:00"));
const home = () => page.getByLabel("Your next lesson", { exact: true }).waitFor();
async function finish() {
  await button("Ready for two quick checks").click();
  const progress = (await state()).unitProgress["0-pitch"];
  for (const [i, question] of servedChecks(unitById("0-pitch"), progress).entries()) {
    await button(question.answer).click();
    await button(i ? "Save and finish" : "Next check").click();
  }
  await page.getByText("A good place to pause.", { exact: true }).waitFor();
}

try {
  // Start from a clean browser. Only the device clock is simulated.
  await at("2026-12-21T21:00:00");
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await button("Start my first 3-minute lesson").click();
  await button("Try this idea").waitFor();
  await link("Settings").click();
  await page.getByRole("switch", { name: /Mute/ }).click();
  await link("Back").click();
  await home();
  await link("Continue lesson").click();
  await button("Try this idea").click();
  assert.ok(await button("Hear the sounds").isDisabled());
  for (const answer of ["Higher", "Lower", "Same pitch"]) {
    if (answer !== "Higher") await button("Next task").click();
    await button(answer).click();
    await button("Check my answer").click();
  }
  await finish();
  assert.equal((await state()).conceptPractice["0-pitch"].independent, 0);
  await button("End on D").click();
  await page.getByLabel("Piece name").fill("My sunrise");
  await button("Keep my ending").click();
  await link("Finish for now").click();
  await home();
  await at("2026-12-22T08:00:00");
  await page.reload({ waitUntil: "domcontentloaded" });
  await home();
  assert.equal(await link("Recall this idea").count(), 0);
  await page.getByRole("heading", { name: /Find your ending in .*My sunrise/ }).waitFor();

  await at("2026-12-22T21:15:00");
  await page.reload({ waitUntil: "domcontentloaded" });
  await home();
  const review = link("Recall this idea");
  await review.waitFor();
  const reviewBox = await review.boundingBox();
  assert.ok(reviewBox.y + reviewBox.height < 844);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.screenshot({ path: join(out, "home.png") });
  await button("Start today’s session").click();
  await button("Continue with written notes").click();
  await button("A").click();
  await button("Continue with written notes").click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await home();
  await button("Higher").click();
  await button("End on C").click();
  await button("Keep my ending").click();
  await button("Finish session").click();
  const after = await state();
  assert.deepEqual(
    after.creations.map((c) => c.notes),
    [
      [60, 62, 64, 62],
      [60, 62, 64, 60],
    ],
  );
  assert.equal(after.journey.transferAttempts, 0);
  assert.equal(after.journey.firstReturn, 1);
  assert.equal(after.journey.delayedPitch.mode, "visual");
  assert.equal(after.unitProgress["0-pitch"].reviewCount, 0);
  await review.click();
  await button("Higher").click();
  await button("Check my answer").click();
  await finish();
  const final = await state();
  assert.equal(final.journey.quiet, 4);
  assert.equal(final.conceptPractice["0-pitch"].independent, 0);
  assert.equal(final.unitProgress["0-pitch"].intervalDays, 1);
  assert.equal(final.unitProgress["0-pitch"].reviewCount, 1);
  assert.equal(final.harmonyPoints, 25);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      passed: true,
      viewport: "390x844",
      reviewTop: reviewBox.y,
      quiet: final.journey.quiet,
      intervalDays: 1,
    }),
  );
} catch (error) {
  await page.screenshot({ path: join(out, "failure.png") });
  throw error;
} finally {
  await browser.close();
}
