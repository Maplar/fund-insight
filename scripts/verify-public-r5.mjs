import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";

const executablePath =
  process.env.CHROME_PATH ??
  path.join(process.env.USERPROFILE ?? "", "AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe");
const base = process.env.SITE_URL ?? "https://fund-insight-d8gdwshgeur.qoder.website";
const outDir = path.resolve(import.meta.dirname, "../../evidence/screenshots/20261119-public");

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

// User big ledger: empty, no old source switch.
{
  const { context, page, status } = await open("/portfolio");
  assert.equal(status, 200, "portfolio status");
  assert.equal(await page.title(), "明账 · FundClear");
  await page.getByRole("heading", { name: "明账" }).waitFor({ timeout: 20000 });
  const text = await page.locator("body").innerText();
  assert.ok(text.includes("建立基金账本"), "empty guide missing");
  assert.ok(!text.includes("-10.26%"), "old demo data leaked into user ledger");
  assert.equal(await page.getByRole("button", { name: "长期示例" }).count(), 0, "old source switch visible");
  await page.screenshot({ path: path.join(outDir, "20261119_public_user_empty.png"), fullPage: true });
  await context.close();
  console.log("public /portfolio user ledger ok");
}

// Real demo snapshot.
{
  const { context, page, status } = await open("/demo/real");
  assert.equal(status, 200, "demo-real status");
  await page.getByRole("heading", { name: "组合总览" }).waitFor({ timeout: 20000 });
  const text = await page.locator("body").innerText();
  assert.ok(text.includes("019172") && text.includes("022436"), "real demo funds missing");
  assert.ok(text.includes("-10.26%"), "real demo portfolio XIRR missing");
  assert.ok(text.includes("只读"), "real demo read-only badge missing");
  assert.equal(await page.getByRole("button", { name: "添加基金" }).count(), 0, "demo add fund visible");
  await page.screenshot({ path: path.join(outDir, "20261119_public_demo_real.png"), fullPage: true });
  await context.close();
  console.log("public /demo/real ok");
}

// Real demo fund workbench.
{
  const { context, page, status } = await open("/demo/real/funds/019172");
  assert.equal(status, 200, "demo fund status");
  await page.getByText("XIRR 工作台").first().waitFor({ timeout: 20000 });
  const text = await page.locator("body").innerText();
  assert.ok(text.includes("-10.06%"), "public fund XIRR missing");
  assert.ok(text.includes("61 笔"), "public cash flow count missing");
  assert.ok(text.includes("只读演示"), "public fund read-only label missing");
  await page.screenshot({ path: path.join(outDir, "20261119_public_demo_fund.png"), fullPage: true });
  await context.close();
  console.log("public /demo/real/funds/019172 ok");
}

// Simulated demo snapshot.
{
  const { context, page, status } = await open("/demo/sim");
  assert.equal(status, 200, "demo-sim status");
  await page.getByRole("heading", { name: "组合总览" }).waitFor({ timeout: 20000 });
  const text = await page.locator("body").innerText();
  assert.ok(text.includes("纳指100") && text.includes("中证A500"), "sim demo funds missing");
  assert.ok(text.includes("只读"), "sim demo read-only badge missing");
  await page.screenshot({ path: path.join(outDir, "20261119_public_demo_sim.png"), fullPage: true });
  await context.close();
  console.log("public /demo/sim ok");
}

// Legacy links.
{
  const { context, page } = await open("/portfolio?source=real");
  await page.waitForURL(/\/demo\/real$/, { timeout: 20000 });
  await page.goto(`${base}/funds/019172?source=real`, { waitUntil: "networkidle" });
  await page.waitForURL(/\/demo\/real\/funds\/019172/, { timeout: 20000 });
  await context.close();
  console.log("public legacy redirects ok");
}

// Mobile demo.
{
  const { context, page } = await open("/demo/real", { width: 390, height: 844 });
  await page.getByRole("heading", { name: "组合总览" }).waitFor({ timeout: 20000 });
  assert.equal(await page.getByRole("button", { name: "编辑布局" }).count(), 0);
  await page.screenshot({ path: path.join(outDir, "20261119_public_demo_mobile.png"), fullPage: true });
  await context.close();
  console.log("public mobile demo ok");
}

await browser.close();
console.log("external hosts:", [...externalHosts].join(", ") || "none");
if (errors.length > 0) {
  console.error("BROWSER ERRORS:\n" + errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no public console errors");
}
