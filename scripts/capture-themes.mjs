import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";

const executablePath =
  process.env.CHROME_PATH ??
  path.join(process.env.USERPROFILE ?? "", "AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe");
const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";
const outDir = path.resolve(import.meta.dirname, "../../evidence/screenshots");

const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];

async function open(colorScheme, route = "/portfolio") {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${colorScheme}: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${colorScheme}: ${error.message}`));
  await page.goto(`${base}${route}`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "组合总览" }).waitFor();
  await page.waitForTimeout(700);
  return { context, page };
}

const light = await open("light");
assert.equal(await light.page.evaluate(() => document.documentElement.dataset.theme), "light");
await light.page.screenshot({ path: path.join(outDir, "20261107_v2_theme_light.png"), fullPage: true });
await light.page.getByRole("button", { name: "切换到深色" }).click();
await light.page.waitForTimeout(700);
assert.equal(await light.page.evaluate(() => document.documentElement.dataset.theme), "dark");
await light.page.screenshot({ path: path.join(outDir, "20261107_v2_theme_switched_dark.png"), fullPage: true });
await light.page.reload({ waitUntil: "networkidle" });
await light.page.waitForTimeout(700);
assert.equal(await light.page.evaluate(() => document.documentElement.dataset.theme), "dark");
console.log("manual light -> dark switch works and persists");
await light.context.close();

const dark = await open("dark");
assert.equal(await dark.page.evaluate(() => document.documentElement.dataset.theme), "dark");
await dark.page.screenshot({ path: path.join(outDir, "20261107_v2_theme_dark.png"), fullPage: true });

const allocation = dark.page.locator(".dashboard-card").filter({ hasText: "基金配置占比" }).first();
const canvas = allocation.locator("canvas").first();
const box = await canvas.boundingBox();
assert.ok(box);
await dark.page.mouse.move(box.x + box.width * 0.34, box.y + box.height * 0.42);
await dark.page.waitForTimeout(500);
await allocation.screenshot({ path: path.join(outDir, "20261107_v2_theme_dark_allocation.png") });
console.log("dark allocation hover captured");
await dark.context.close();

const demo = await open("light", "/portfolio?source=demo");
const demoAllocation = demo.page.locator(".dashboard-card").filter({ hasText: "基金配置占比" }).first();
const demoCanvas = demoAllocation.locator("canvas").first();
const demoBox = await demoCanvas.boundingBox();
assert.ok(demoBox);
await demo.page.mouse.move(demoBox.x + demoBox.width * 0.3, demoBox.y + demoBox.height * 0.5);
await demo.page.waitForTimeout(500);
await demoAllocation.screenshot({ path: path.join(outDir, "20261107_v2_theme_light_demo_allocation.png") });
console.log("demo allocation hover captured");
await demo.context.close();

await browser.close();
if (errors.length > 0) {
  console.error("BROWSER ERRORS:\n" + errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no browser console errors");
}
