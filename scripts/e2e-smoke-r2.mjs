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
  await page.waitForTimeout(600);
}

// 1. Fresh user ledger: empty state, no four-source switch.
await goto("/portfolio");
await page.getByRole("heading", { name: "明账" }).waitFor();
assert.ok((await page.getByText("建立基金账本").count()) > 0, "empty guide missing");
assert.equal(await page.getByRole("button", { name: "长期示例", exact: true }).count(), 0, "old source switch visible");
console.log("user empty ledger loads");

// 2. Add the first fund and open its workbench.
await page.getByRole("button", { name: "添加基金" }).first().click();
const addDialog = page.getByRole("dialog");
await addDialog.getByLabel("基金代码").fill("999999");
await addDialog.getByLabel("基金全称").fill("冒烟测试基金");
await addDialog.getByRole("button", { name: "添加基金" }).click();
await page.waitForURL(/\/funds\/999999/, { timeout: 15000 });
await page.waitForTimeout(700);
assert.equal(await page.getByText("没有找到基金").count(), 0, "user fund did not load");
console.log("user fund created");

// 3. Import a transaction into the user ledger.
const csvPath = path.join(os.tmpdir(), "fund-insight-r2-smoke.csv");
fs.writeFileSync(
  csvPath,
  [
    "交易日期,基金代码,基金名称,类型,状态,金额,费用,份额,净值,确认日期,币种,备注",
    "2026-11-15,999999,冒烟测试基金,定投,成功,10.00,0,5.50,1.8182,2026-11-17,CNY,冒烟测试",
  ].join("\n"),
  "utf8",
);
await page.getByRole("button", { name: "导入数据", exact: true }).first().click();
await page.locator('input[type="file"][accept*=".xlsx"]').setInputFiles(csvPath);
await page.getByRole("heading", { name: "确认列语义" }).waitFor({ timeout: 15000 });
await page.getByRole("button", { name: "确认列语义并解析" }).click();
await page.getByText("导入审核").waitFor({ timeout: 15000 });
await page.getByRole("button", { name: "提交导入" }).click();
await page.waitForTimeout(1500);
assert.ok((await page.getByText("冒烟测试").count()) > 0, "imported transaction missing");
const beforeValuation = await page.locator("body").innerText();
assert.ok(!beforeValuation.includes("-100.00%"), "unvalued fund shows -100% return");
assert.ok(beforeValuation.includes("待估值"), "unvalued fund should show pending valuation");
console.log("user import commits to the ledger");

// 4. Add a valuation and verify it appears.
await page.getByRole("button", { name: "估值快照" }).click();
await page.waitForTimeout(500);
await page.getByLabel("持仓市值").fill("1000");
await page.getByLabel("份额").fill("100");
await page.getByRole("button", { name: "保存估值" }).click();
await page.waitForTimeout(1000);
assert.ok((await page.getByText("估值已保存").count()) > 0, "valuation toast missing");
console.log("user valuation saved");

// 4b. Header button must reopen the valuation form even when valuations already exist.
await page.getByRole("button", { name: "更新估值" }).first().click();
await page.waitForTimeout(600);
assert.equal(new URL(page.url()).searchParams.get("tab"), "snapshots", "header valuation did not select snapshots tab");
assert.ok((await page.getByPlaceholder("如 1183.82").count()) > 0, "header valuation did not open the form");
console.log("header valuation reopens form");

// 5. Real demo is read-only and uses demo routes.
await goto("/demo/real");
const realText = await page.locator("body").innerText();
assert.ok(realText.includes("019172") && realText.includes("022436"), "real demo funds missing");
assert.ok(realText.includes("只读"), "real demo read-only badge missing");
assert.equal(await page.getByRole("button", { name: "添加基金" }).count(), 0, "demo add fund visible");
assert.equal(await page.getByRole("button", { name: "导入", exact: true }).count(), 0, "demo import visible");
await page.locator(".rail-row").filter({ hasText: "019172" }).first().click();
await page.waitForURL(/\/demo\/real\/funds\/019172/, { timeout: 15000 });
await page.waitForTimeout(600);
assert.ok((await page.getByText("只读演示").count()) > 0, "demo fund read-only label missing");
await page.locator("button[data-status]").first().click();
await page.waitForTimeout(400);
assert.equal(await page.getByRole("button", { name: "保存" }).count(), 0, "demo transaction save visible");
await page.keyboard.press("Escape");
console.log("real demo is read-only");

// 6. Simulated demo.
await goto("/demo/sim");
const simText = await page.locator("body").innerText();
assert.ok(simText.includes("纳指100") && simText.includes("中证A500"), "sim demo funds missing");
assert.ok(simText.includes("只读"), "sim demo read-only badge missing");
console.log("simulated demo loads");

// 7. Legacy source links redirect to the new routes.
await goto("/portfolio?source=real");
await page.waitForURL(/\/demo\/real\/dashboard$/, { timeout: 15000 });
await goto("/funds/019172?source=real");
await page.waitForURL(/\/demo\/real\/funds\/019172/, { timeout: 15000 });
await goto("/portfolio?source=blank");
await page.waitForTimeout(600);
assert.equal(new URL(page.url()).pathname, "/portfolio");
assert.equal(new URL(page.url()).searchParams.get("source"), null);
console.log("legacy source links redirect");

// 8. Judge guide locks page navigation until closed.
await goto("/demo/real");
await page.getByRole("button", { name: "评委指引", exact: true }).click();
const guide = page.getByRole("dialog", { name: "评委指引" });
await guide.waitFor();
const lockedRow = page.locator(".rail-row").filter({ hasText: "019172" }).first();
const lockedBox = await lockedRow.boundingBox();
assert.ok(lockedBox, "fund row not visible while judge guide is open");
await page.mouse.click(lockedBox.x + lockedBox.width / 2, lockedBox.y + lockedBox.height / 2);
await page.waitForTimeout(500);
assert.equal(new URL(page.url()).pathname, "/demo/real", "judge guide did not lock navigation");
await guide.getByRole("button", { name: "下一步" }).click();
assert.ok((await guide.innerText()).includes("2 / 5"), "judge guide next step failed while locked");
await guide.getByRole("button", { name: "关闭评委指引" }).click();
await guide.waitFor({ state: "hidden" });
await page.locator(".rail-row").filter({ hasText: "019172" }).first().click();
await page.waitForURL(/\/demo\/real\/funds\/019172/, { timeout: 15000 });
console.log("judge guide locks navigation until closed");

// 9. Mobile read-only layout.
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
const mobilePage = await mobile.newPage();
await mobilePage.goto(`${base}/portfolio`, { waitUntil: "networkidle" });
await mobilePage.waitForTimeout(500);
assert.equal(await mobilePage.getByRole("button", { name: "编辑布局" }).count(), 0);
await mobilePage.goto(`${base}/demo/real`, { waitUntil: "networkidle" });
await mobilePage.waitForTimeout(500);
assert.equal(await mobilePage.getByRole("button", { name: "编辑布局" }).count(), 0);
await mobile.close();
console.log("mobile is read-only single column");

// 10. Real backup upload/download must preserve the restored layout, not mounted state.
async function waitForStoredLayout(target, count, locked) {
  // Keep the predicate synchronous: this Playwright build treats Promise results as truthy.
  const state = await target.evaluateHandle(() => ({ matches: false, pending: false }));
  try {
    await target.waitForFunction(({ state, count, locked }) => {
      if (state.matches) return true;
      if (!state.pending) {
        state.pending = true;
        const request = indexedDB.open("fund-insight");
        request.onerror = () => { state.pending = false; };
        request.onsuccess = () => {
          const db = request.result;
          const read = db.transaction("layouts", "readonly").objectStore("layouts").get("user");
          read.onerror = () => { db.close(); state.pending = false; };
          read.onsuccess = () => {
            db.close();
            state.matches = read.result?.items.length === count && read.result.locked === locked;
            state.pending = false;
          };
        };
      }
      return false;
    }, { state, count, locked });
  } finally {
    await state.dispose();
  }
}

async function downloadBackup(target) {
  await target.getByRole("button", { name: "更多操作", exact: true }).click();
  const pending = target.waitForEvent("download");
  await target.getByRole("menuitem", { name: "导出 JSON 备份", exact: true }).click();
  const download = await pending;
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const backup = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  assert.deepEqual(Object.keys(backup.portfolios), ["user"]);
  assert.ok(backup.batches.every((batch) => batch.source === "user"));
  assert.ok(backup.layouts.every((layout) => layout.source === "user"));
  return backup;
}

async function uploadBackup(target, backup, fails = false) {
  await target.getByRole("button", { name: "更多操作", exact: true }).click();
  const pending = target.waitForEvent("filechooser");
  await target.getByRole("menuitem", { name: "从 JSON 备份恢复", exact: true }).click();
  await (await pending).setFiles({
    name: "roundtrip.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)),
  });
  await target.getByRole("menu").waitFor({ state: "hidden" });
  await target.locator(`[data-sonner-toast][data-type="${fails ? "error" : "success"}"]`)
    .filter({ hasText: fails ? "备份" : "备份已恢复" }).last().waitFor();
}

async function assertRestoredLayout(target, backup) {
  await target.getByRole("heading", { name: "组合总览", exact: true }).waitFor();
  await target.getByText("正在恢复上次的卡片布局…", { exact: true }).waitFor({ state: "hidden" });
  assert.equal(await target.locator(".dashboard-card").count(), 2, "restore kept the old six-card layout");
  if (await target.getByRole("button", { name: "编辑布局", exact: true }).count()) {
    await target.getByRole("button", { name: "编辑布局", exact: true }).click();
  }
  assert.equal(await target.getByRole("button", { name: "已锁定", exact: true }).count(), 1, "restored lock missing");
  await waitForStoredLayout(target, 2, true);
  const { exportedAt: _actualTime, ...actual } = await downloadBackup(target);
  const { exportedAt: _expectedTime, ...expected } = backup;
  assert.deepEqual(actual, expected, "download changed restored ledger, batches or layout");
}

try {
  await goto("/portfolio");
  await page.getByRole("button", { name: "编辑布局", exact: true }).click();
  while (await page.locator('.dashboard-card button[aria-label^="删除 "]').count() > 2) {
    await page.locator('.dashboard-card button[aria-label^="删除 "]').last().click();
  }
  await page.getByRole("button", { name: "锁定", exact: true }).click();
  await waitForStoredLayout(page, 2, true);
  const backup = await downloadBackup(page);
  assert.equal(backup.portfolios.user.funds[0].code, "999999");
  assert.equal(backup.batches.length, 1);

  const invalid = structuredClone(backup);
  invalid.portfolios.user.funds.push(null);
  await uploadBackup(page, invalid, true);
  assert.equal(await page.getByRole("button", { name: "完成编辑", exact: true }).count(), 1, "failed restore remounted the dashboard");
  await assertRestoredLayout(page, backup);

  await page.getByRole("button", { name: "已锁定", exact: true }).click();
  await page.getByRole("button", { name: "恢复默认", exact: true }).click();
  await waitForStoredLayout(page, 6, false);
  await uploadBackup(page, backup);
  await assertRestoredLayout(page, backup);

  const restoredContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const restoredPage = await restoredContext.newPage();
  restoredPage.on("dialog", (dialog) => dialog.accept());
  restoredPage.on("pageerror", (error) => consoleErrors.push(error.message));
  restoredPage.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await restoredPage.goto(`${base}/portfolio`, { waitUntil: "networkidle" });
  await waitForStoredLayout(restoredPage, 6, false);
  await uploadBackup(restoredPage, backup);
  await assertRestoredLayout(restoredPage, backup);
  await restoredPage.reload({ waitUntil: "networkidle" });
  await assertRestoredLayout(restoredPage, backup);
  await restoredContext.close();
  console.log("backup UI roundtrip preserves two locked cards across restore, new context and refresh; failed restore preserves UI state");
} finally {
  await browser.close();
}
if (consoleErrors.length > 0) {
  console.error("BROWSER ERRORS:\n" + consoleErrors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no browser console errors");
}
