import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const executablePath =
  process.env.CHROME_PATH ??
  path.join(process.env.USERPROFILE ?? "", "AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe");
const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";
const outDir = path.resolve(import.meta.dirname, "../../evidence/screenshots");

const csvPath = path.join(os.tmpdir(), "fund-insight-shot-import.csv");
fs.writeFileSync(
  csvPath,
  [
    "交易日期,基金代码,基金名称,类型,状态,金额,费用,份额,净值,确认日期,币种,备注",
    "2026-12-01,019172,摩根纳斯达克100指数（QDII）人民币A,定投,成功,10.00,0,5.50,1.8182,2026-12-03,CNY,截图",
    "2026-12-02,999999,新基金示例,申购,成功,20.00,0,10.00,2.0000,2026-12-04,CNY,截图",
  ].join("\n"),
  "utf8",
);

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("dialog", (dialog) => dialog.dismiss());

await page.goto(`${base}/portfolio`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "导入", exact: true }).first().click();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(outDir, "20261107_v2_import_dialog.png"), fullPage: false });

await page.locator('input[type="file"][accept*=".xlsx"]').setInputFiles(csvPath);
await page.getByText("导入审核").waitFor({ timeout: 15000 });
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(outDir, "20261107_v2_import_review.png"), fullPage: false });
await page.goto(`${base}/portfolio`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "组合总览" }).waitFor({ timeout: 15000 });
await page.waitForTimeout(400);

await page.getByRole("button", { name: "识别", exact: true }).first().click();
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(outDir, "20261107_v2_ocr_dialog.png"), fullPage: false });

await browser.close();
console.log("saved import/ocr dialogs");
