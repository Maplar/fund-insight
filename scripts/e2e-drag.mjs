import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";

const executablePath =
  process.env.CHROME_PATH ??
  path.join(process.env.USERPROFILE ?? "", "AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe");
const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

await page.goto(`${base}/portfolio`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "组合总览" }).waitFor();
await page.getByRole("button", { name: "编辑布局" }).click();
await page.waitForTimeout(500);

const card = page.locator(".dashboard-card").filter({ hasText: "组合核心指标" }).first();
const before = await card.boundingBox();
assert.ok(before, "card has no box");
const handle = card.locator(".drag-handle").first();
const handleBox = await handle.boundingBox();
assert.ok(handleBox, "drag handle missing");

await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
await page.mouse.down();
await page.mouse.move(handleBox.x + 320, handleBox.y + 80, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(900);

const afterDrag = await card.boundingBox();
assert.ok(afterDrag, "card lost after drag");
assert.ok(afterDrag.x > before.x + 80, `drag did not move card: ${before.x} -> ${afterDrag.x}`);
console.log("drag works", Math.round(before.x), "->", Math.round(afterDrag.x));

const resize = card.locator(".react-resizable-handle-se");
const resizeBox = await resize.boundingBox();
if (resizeBox) {
  await page.mouse.move(resizeBox.x + 2, resizeBox.y + 2);
  await page.mouse.down();
  await page.mouse.move(resizeBox.x + 180, resizeBox.y + 90, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  const afterResize = await card.boundingBox();
  assert.ok(afterResize);
  assert.ok(afterResize.width > afterDrag.width + 50, "resize did not widen the card");
  console.log("resize works", Math.round(afterDrag.width), "->", Math.round(afterResize.width));
}

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1000);
const afterReload = await page.locator(".dashboard-card").filter({ hasText: "组合核心指标" }).first().boundingBox();
assert.ok(afterReload);
assert.ok(afterReload.x > before.x + 80, "layout did not persist after reload");
console.log("drag layout persists", Math.round(afterReload.x));

await browser.close();
if (errors.length > 0) {
  console.error("BROWSER ERRORS:\n" + errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no browser console errors");
}
