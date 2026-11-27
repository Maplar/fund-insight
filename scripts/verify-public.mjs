import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";

const executablePath =
  process.env.CHROME_PATH ??
  path.join(process.env.USERPROFILE ?? "", "AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe");
const base = process.env.SITE_URL ?? "https://fund-insight-d8gdwshgeur.qoder.website";
const outDir = path.resolve(import.meta.dirname, "../../evidence/screenshots");

const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];
const externalHosts = new Set();

async function open(url, viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${url} console: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`${url} pageerror: ${error.message}`));
  page.on("request", (request) => {
    const target = new URL(request.url());
    if (!["127.0.0.1", "localhost"].includes(target.hostname) && target.hostname !== new URL(base).hostname) {
      externalHosts.add(target.hostname);
    }
  });
  const response = await page.goto(`${base}${url}`, { waitUntil: "networkidle", timeout: 45000 });
  await page.waitForTimeout(900);
  return { context, page, status: response?.status() };
}

// Deep link: portfolio
{
  const { context, page, status } = await open("/portfolio");
  assert.equal(status, 200, "portfolio status");
  await page.getByRole("heading", { name: "组合总览" }).waitFor({ timeout: 20000 });
  const text = await page.locator("body").innerText();
  assert.ok(text.includes("-10.26%"), "public portfolio XIRR missing");
  assert.ok(text.includes("019172") && text.includes("022436"), "public fund rail missing");
  await page.screenshot({ path: path.join(outDir, "20261107_v2_public_portfolio.png"), fullPage: true });
  await context.close();
  console.log("public /portfolio + deep link ok");
}

// Deep link: fund workbench
{
  const { context, page, status } = await open("/funds/019172");
  assert.equal(status, 200, "fund status");
  await page.getByText("XIRR 工作台").first().waitFor({ timeout: 20000 });
  const text = await page.locator("body").innerText();
  assert.ok(text.includes("-10.06%"), "public fund XIRR missing");
  assert.ok(text.includes("61 笔"), "public cash flow count missing");
  await page.screenshot({ path: path.join(outDir, "20261107_v2_public_fund.png"), fullPage: true });
  await context.close();
  console.log("public /funds/019172 + refresh ok");
}

// Legacy link
{
  const { context, page } = await open("/?view=ledger&fund=019172");
  await page.waitForTimeout(800);
  assert.equal(new URL(page.url()).pathname, "/funds/019172");
  console.log("public legacy redirect ok");
  await context.close();
}

// Mobile
{
  const { context, page } = await open("/portfolio", { width: 390, height: 844 });
  await page.getByRole("heading", { name: "组合总览" }).waitFor({ timeout: 20000 });
  assert.equal(await page.getByRole("button", { name: "编辑布局" }).count(), 0);
  await page.screenshot({ path: path.join(outDir, "20261107_v2_public_mobile.png"), fullPage: true });
  await context.close();
  console.log("public mobile read-only ok");
}

await browser.close();
console.log("external hosts:", [...externalHosts].join(", ") || "none");
if (errors.length > 0) {
  console.error("BROWSER ERRORS:\n" + errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no public console errors");
}
