import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire("D:/Qoder/fund-insight/package.json");
const { chromium } = require("playwright-core");
const base = "http://127.0.0.1:5174";
const dir = "D:/Qoder/evidence/screenshots/20261122-judge-guide";
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: "C:/Users/13095/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.addInitScript(() => {
  Object.defineProperty(navigator, "webdriver", { get: () => false });
});
const page = await context.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(base + "/demo/real", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
const autoOpen = await page.getByRole("dialog", { name: "评委指引" }).count();
await page.screenshot({ path: `${dir}/01-auto-step1.png`, fullPage: false });
for (let i = 0; i < 4; i += 1) {
  await page.getByRole("button", { name: "下一步" }).click();
  await page.waitForTimeout(300);
}
const finalText = await page.getByRole("dialog", { name: "评委指引" }).innerText();
await page.screenshot({ path: `${dir}/02-final-step5.png`, fullPage: false });
await page.getByRole("button", { name: "开始体验" }).click();
await page.waitForTimeout(300);
const closed = (await page.getByRole("dialog", { name: "评委指引" }).count()) === 0;
const stored = await page.evaluate(() => localStorage.getItem("fund-insight-judge-guide-v1"));
// reopen from header button
await page.getByRole("button", { name: "评委指引" }).click();
await page.waitForTimeout(300);
const reopened = await page.getByRole("dialog", { name: "评委指引" }).count();
await page.screenshot({ path: `${dir}/03-reopened.png`, fullPage: false });
console.log(JSON.stringify({ autoOpen, finalHasStart: finalText.includes("开始体验"), closed, stored, reopened, errors }, null, 1));
await browser.close();
