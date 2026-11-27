import assert from "node:assert/strict";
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
  await page.waitForTimeout(600);
}

// 1. Create the user fund.
await goto("/portfolio");
await page.getByRole("button", { name: "添加基金" }).first().click();
const addDialog = page.getByRole("dialog");
await addDialog.getByLabel("基金代码").fill("999999");
await addDialog.getByLabel("基金全称").fill("手动录入测试基金");
await addDialog.getByRole("button", { name: "添加基金" }).click();
await page.waitForURL(/\/funds\/999999/, { timeout: 15000 });
await page.waitForTimeout(700);
console.log("user fund ready");

// 2. Manual transaction from the empty ledger.
await page.getByRole("button", { name: "手动录入第一笔交易" }).click();
let dialog = page.getByRole("dialog");
await dialog.getByLabel("金额").fill("10");
await dialog.getByLabel("份额").fill("5.5");
await dialog.getByLabel("净值").fill("1.8182");
await dialog.getByRole("button", { name: "保存", exact: true }).click();
await page.waitForTimeout(1200);
assert.ok((await page.getByText(/已保存到明账/).count()) > 0, "manual transaction toast missing");
assert.ok((await page.getByText("买入").count()) > 0, "manual transaction missing from ledger");
console.log("manual transaction saved");

// 3. Manual valuation from the ledger toolbar.
await page.getByRole("button", { name: "手动录入", exact: true }).click();
dialog = page.getByRole("dialog");
await dialog.getByRole("button", { name: "估值", exact: true }).click();
await dialog.getByLabel("持仓市值").fill("1000");
await dialog.getByLabel("份额").fill("100");
await dialog.getByRole("button", { name: "保存", exact: true }).click();
await page.waitForTimeout(1200);
await page.getByRole("button", { name: "估值快照" }).click();
await page.waitForTimeout(600);
assert.ok((await page.getByText("1,000.00").count()) > 0, "manual valuation missing");
console.log("manual valuation saved");

// 4. Sources panel records manual batches and supports LIFO rollback.
await page.getByRole("button", { name: "来源与批次" }).click();
await page.waitForTimeout(800);
assert.ok((await page.getByText("手动录入").count()) > 0, "manual batch source missing");
await page.getByRole("button", { name: "回滚整批" }).click();
await page.waitForTimeout(1200);
await page.getByRole("button", { name: "估值快照" }).click();
await page.waitForTimeout(600);
assert.equal(await page.getByText("1,000.00").count(), 0, "latest manual batch not rolled back");
console.log("manual batch rollback ok");

// 5. Demo manual entry is blocked with guidance.
await goto("/demo/real");
await page.getByRole("button", { name: "更多操作" }).click();
await page.getByRole("menuitem", { name: "手动录入" }).click();
await page.waitForTimeout(500);
assert.ok((await page.getByText("比赛演示是只读快照").count()) > 0, "demo read-only manual message missing");
await page.getByRole("button", { name: "回到明账" }).click();
await page.waitForURL((url) => url.pathname === "/" || url.pathname === "/portfolio", { timeout: 15000 });
console.log("demo manual entry is blocked");

// 6. Manual new fund + first transaction in a fresh user ledger.
const fresh = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const freshPage = await fresh.newPage();
freshPage.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
freshPage.on("pageerror", (error) => consoleErrors.push(error.message));
freshPage.on("dialog", (dialog) => dialog.accept());
await freshPage.goto(`${base}/portfolio`, { waitUntil: "networkidle" });
await freshPage.waitForTimeout(600);
await freshPage.getByRole("button", { name: "手动录入", exact: true }).first().click();
const newDialog = freshPage.getByRole("dialog");
assert.ok(await newDialog.getByRole("checkbox", { name: "新建基金" }).isChecked(), "new fund should default on");
await newDialog.getByLabel("基金代码").fill("888888");
await newDialog.getByLabel("基金全称").fill("手动新建基金");
await newDialog.getByLabel("金额").fill("10");
await newDialog.getByLabel("份额", { exact: true }).fill("5.5");
await newDialog.getByLabel("净值").fill("1.8182");
await newDialog.getByRole("button", { name: "保存", exact: true }).click();
await freshPage.waitForURL(/\/funds\/888888/, { timeout: 15000 });
await freshPage.waitForTimeout(700);
assert.ok((await freshPage.getByText("手动新建基金").count()) > 0, "manual new fund missing");
await fresh.close();
console.log("manual new fund + first transaction ok");

await browser.close();
if (consoleErrors.length > 0) {
  console.error("BROWSER ERRORS:\n" + consoleErrors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no browser console errors");
}
