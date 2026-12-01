// Lesson 13 – captures the validation message for a 121-minute request (Issue #1).
// Usage: PW_MODULE=<path to playwright-core/index.mjs> node docs/lesson-13/ui-check/duration-message.mjs <before|after> [url]
// Output: docs/lesson-13/screenshots/<label>-*.png and docs/lesson-13/test-output/ui-<label>.json
import { writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";

const { chromium } = await import(process.env.PW_MODULE ? pathToFileURL(process.env.PW_MODULE).href : "playwright-core");
const LABEL = process.argv[2] ?? "after";
const URL = process.argv[3] ?? "http://localhost:5180/";
const SHOTS = "docs/lesson-13/screenshots";
const OUT = "docs/lesson-13/test-output";
mkdirSync(SHOTS, { recursive: true });
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.BROWSER ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const results = [];

// 1) One-room check tab: start 12:00, duration 0 / 120 / 121, room not blocked.
for (const viewport of [{ width: 1280, height: 900, tag: "desktop" }, { width: 375, height: 900, tag: "mobile" }]) {
  const page = await browser.newPage({ viewport });
  await page.goto(URL);
  await page.getByText("Seminar Room 7").first().waitFor();
  const before = await page.getByTestId("fingerprint").innerText();
  for (const duration of viewport.tag === "desktop" ? ["0", "120", "121"] : ["121"]) {
    await page.fill("#now", "09:30");
    await page.fill("#start-time", "12:00");
    await page.fill("#duration", duration);
    await page.setChecked("#blocked", false);
    await page.getByRole("button", { name: "Check availability" }).click();
    const card = page.getByTestId("result");
    const row = {
      view: "one-room",
      viewport: viewport.tag,
      input: `start 12:00, duration ${duration}`,
      status: await card.getAttribute("data-status"),
      reasonCode: await card.getAttribute("data-code"),
      message: await page.getByTestId("result-message").innerText(),
    };
    if (duration === "121") {
      row.screenshot = `${LABEL}-one-room-121-${viewport.tag}.png`;
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SHOTS}/${row.screenshot}`, fullPage: viewport.tag === "mobile" });
    }
    results.push(row);
    console.log(`${row.view} ${row.viewport} ${row.input}: ${row.status} ${row.reasonCode} – ${row.message}`);
  }
  const after = await page.getByTestId("fingerprint").innerText();
  results.push({ view: "one-room", viewport: viewport.tag, bookingsUnchanged: before === after, before, after });
  console.log(`bookings unchanged (${viewport.tag}): ${before === after}`);
  await page.close();
}

// 2) Full checker tab: Study Room 204 (free 10:00–12:01), 10:00–12:01 (121 minutes).
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
await page.goto(`${URL}#full`);
await page.getByText("Study Room 204").first().click();
await page.getByLabel("Start exact time").fill("10:00");
await page.getByLabel("End exact time").fill("12:01");
await page.getByRole("button", { name: "Check Availability" }).click();
const reasons = await page.locator("li").filter({ hasText: /minute|120/ }).allInnerTexts();
await page.getByText(/120 minutes/).first().scrollIntoViewIfNeeded();
const shot = `${LABEL}-full-checker-121.png`;
await page.screenshot({ path: `${SHOTS}/${shot}` });
results.push({ view: "full-checker", input: "Study Room 204, 10:00–12:01", reasons, screenshot: shot });
console.log(`full-checker 10:00–12:01: ${reasons.join(" | ")}`);

writeFileSync(`${OUT}/ui-${LABEL}.json`, JSON.stringify(results, null, 2) + "\n");
await browser.close();
