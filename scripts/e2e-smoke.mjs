import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const executablePath =
  process.env.CHROME_PATH ??
  path.join(process.env.USERPROFILE ?? "", "AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe");
const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";
const consoleErrors = [];

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));
page.on("dialog", (dialog) => dialog.accept());

async function goto(url) {
  await page.goto(`${base}${url}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(500);
}

// 1. Portfolio loads with truth values.
await goto("/portfolio");
await page.getByRole("heading", { name: "组合总览" }).waitFor();
const bodyText = await page.locator("body").innerText();
assert.ok(bodyText.includes("-10.26%"), "portfolio XIRR missing");
assert.ok(bodyText.includes("019172") && bodyText.includes("022436"), "fund rail missing");
console.log("portfolio loads");

// 2. Dashboard edit: add a widget, reload, verify persistence.
await page.getByRole("button", { name: "编辑布局" }).click();
await page.getByRole("button", { name: "添加图表" }).click();
await page.locator("button").filter({ hasText: "回撤曲线" }).first().click();
await page.waitForTimeout(900);
assert.ok((await page.getByText("回撤曲线").count()) > 0, "drawdown widget not added");
await goto("/portfolio");
assert.ok((await page.getByText("回撤曲线").count()) > 0, "drawdown widget did not persist");
console.log("dashboard layout persists");

// 3. Legacy URL redirect.
await goto("/?view=ledger&fund=019172");
await page.waitForTimeout(600);
assert.equal(new URL(page.url()).pathname, "/funds/019172");
assert.ok(page.url().includes("tab=ledger"), "legacy tab not preserved");
console.log("legacy URL redirects");

// 4. Fund workbench and transaction drawer.
await goto("/funds/019172");
await page.getByText("XIRR 工作台").first().waitFor();
const fundText = await page.locator("body").innerText();
assert.ok(fundText.includes("-10.06%"), "fund XIRR missing");
assert.ok(fundText.includes("61 笔"), "cash flow count missing");
await page.locator("button[data-status]").first().click();
await page.getByText("修改原因（写入编辑历史）").waitFor();
await page.keyboard.press("Escape");
console.log("fund workbench opens");

// 5. Import with new fund confirmation and rollback.
const csvPath = path.join(os.tmpdir(), "fund-insight-smoke-import.csv");
fs.writeFileSync(
  csvPath,
  [
    "交易日期,基金代码,基金名称,类型,状态,金额,费用,份额,净值,确认日期,币种,备注",
    "2026-12-01,019172,摩根纳斯达克100指数（QDII）人民币A,定投,成功,10.00,0,5.50,1.8182,2026-12-03,CNY,冒烟测试",
    "2026-12-02,999999,冒烟测试基金A,申购,成功,20.00,0,10.00,2.0000,2026-12-04,CNY,冒烟测试",
  ].join("\n"),
  "utf8",
);

await goto("/portfolio");
await page.getByRole("button", { name: "导入", exact: true }).first().click();
await page.locator('input[type="file"][accept*=".xlsx"]').setInputFiles(csvPath);
await page.getByText("导入审核").waitFor({ timeout: 15000 });
const reviewText = await page.locator("body").innerText();
assert.ok(reviewText.includes("999999"), "new fund not proposed");
assert.ok(reviewText.includes("新基金 999999 尚未确认"), "new fund blocker missing");

const newFundSection = page.locator("section").filter({ hasText: "999999" }).first();
await newFundSection.locator('input[type="checkbox"]').first().check();
await page.getByRole("button", { name: "提交导入" }).click();
await page.waitForTimeout(1500);
assert.ok(new URL(page.url()).pathname.includes("/funds/999999"), "did not navigate to new fund");
await page.getByText("导入批次").waitFor();
console.log("import committed and new fund confirmed");

await page.getByRole("button", { name: "回滚整批" }).click();
await page.waitForTimeout(1200);
await goto("/portfolio");
const afterRollback = await page.locator("body").innerText();
assert.ok(!afterRollback.includes("冒烟测试基金A"), "rollback did not remove new fund");
console.log("batch rollback restores the ledger");

// 6. Mobile read-only layout.
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mobilePage = await mobile.newPage();
await mobilePage.goto(`${base}/portfolio`, { waitUntil: "networkidle" });
await mobilePage.waitForTimeout(500);
assert.equal(await mobilePage.getByRole("button", { name: "编辑布局" }).count(), 0);
assert.ok((await mobilePage.getByText("组合总览").count()) > 0);
await mobile.close();
console.log("mobile is read-only single column");

await browser.close();
if (consoleErrors.length > 0) {
  console.error("BROWSER ERRORS:\n" + consoleErrors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no browser console errors");
}
