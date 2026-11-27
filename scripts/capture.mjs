import { chromium } from "playwright-core";
import path from "node:path";

const executablePath =
  process.env.CHROME_PATH ??
  path.join(process.env.USERPROFILE ?? "", "AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe");
const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";
const outDir = process.env.OUT_DIR ?? path.resolve(import.meta.dirname, "../../evidence/screenshots");

const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];

async function shot(name, url, viewport, fullPage = true) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${name} console: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${name} pageerror: ${error.message}`));
  await page.goto(`${base}${url}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(900);
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file, fullPage });
  console.log(`saved ${file}`);
  await context.close();
}

await shot("20261107_v2_portfolio_1440", "/portfolio", { width: 1440, height: 1000 });
await shot("20261107_v2_fund_ledger_1440", "/funds/019172", { width: 1440, height: 1000 });
await shot("20261107_v2_fund_validation_1440", "/funds/019172?tab=validation", { width: 1440, height: 1000 });
await shot("20261107_v2_portfolio_mobile_390", "/portfolio", { width: 390, height: 844 });
await shot("20261107_v2_fund_mobile_390", "/funds/019172", { width: 390, height: 844 });

await browser.close();
if (errors.length > 0) {
  console.error("BROWSER ERRORS:\n" + errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no browser console errors");
}
