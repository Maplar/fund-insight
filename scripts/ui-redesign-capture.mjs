import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire("D:/Qoder/fund-insight/package.json");
const { chromium } = require("playwright-core");

const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";
const outDir = process.env.OUT_DIR ?? "D:/Qoder/evidence/screenshots/20261122-ui-redesign";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: "C:/Users/13095/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe",
  headless: true,
});
const errors = [];
const pages = [];

async function shot(name, url, viewport, options = {}) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${name}: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  await page.goto(base + url, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForTimeout(800);
  if (options.dark) {
    const toggle = page.getByRole("button", { name: "切换到深色" });
    if ((await toggle.count()) > 0) {
      await toggle.first().click();
      await page.waitForTimeout(500);
    }
  }
  if (options.beforeShot) await options.beforeShot(page);
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: options.fullPage ?? true });
  pages.push({ name, url, viewport });
  await context.close();
}

await shot("01-discipline-1440", "/demo/sim", { width: 1440, height: 1000 });
await shot("02-dashboard-1440", "/demo/real/dashboard", { width: 1440, height: 1000 });
await shot("03-fund-1440", "/demo/real/funds/019172", { width: 1440, height: 1100 });
await shot("04-report-1440", "/demo/sim/report", { width: 1440, height: 1100 });
await shot("05-dashboard-dark-1440", "/demo/real/dashboard", { width: 1440, height: 1000 }, { dark: true });
await shot("06-portfolio-390", "/portfolio", { width: 390, height: 844 });
await shot("07-fund-390", "/demo/real/funds/019172", { width: 390, height: 844 });
await shot(
  "08-review-1440",
  "/portfolio",
  { width: 1440, height: 1000 },
  {
    beforeShot: async (page) => {
      await page.getByRole("banner").getByRole("button", { name: "导入" }).click();
      await page.locator('input[type="file"][accept*=".pdf"]').setInputFiles(["D:/下载/Checksheet (2).pdf"]);
      await page.getByRole("heading", { name: "导入审核" }).waitFor({ timeout: 60000 });
      await page.waitForTimeout(600);
    },
  },
);

fs.writeFileSync(
  path.join(outDir, "ui-check.json"),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), pages, errors }, null, 2)}\n`,
);
console.log(JSON.stringify({ pages: pages.length, errors }, null, 1));
await browser.close();
if (errors.length > 0) process.exitCode = 1;
