import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";

const executablePath =
  process.env.CHROME_PATH ??
  path.join(process.env.USERPROFILE ?? "", "AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe");
const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";
const outDir = path.resolve(import.meta.dirname, "../../evidence/screenshots");

const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.on("pageerror", (error) => errors.push(error.message));

await page.goto(`${base}/portfolio`, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "组合总览" }).waitFor();
await page.getByRole("button", { name: "编辑布局" }).click();
await page.waitForTimeout(500);

const core = page.locator(".dashboard-card").filter({ hasText: "组合核心指标" }).first();
const allocation = page.locator(".dashboard-card").filter({ hasText: "基金配置占比" }).first();
const invested = page.locator(".dashboard-card").filter({ hasText: "累计投入 vs 市值" }).first();
const recent = page.locator(".dashboard-card").filter({ hasText: "最近流水 / 数据质量" }).first();

const coreBefore = await core.boundingBox();
assert.ok(coreBefore);
await allocation.locator('button[aria-label^="删除"]').click();
await page.waitForTimeout(900);

const coreAfter = await core.boundingBox();
const investedAfter = await invested.boundingBox();
assert.ok(coreAfter && investedAfter, "cards missing after remove");
assert.ok(Math.abs(coreAfter.y - investedAfter.y) < 20, "removed card gap was not filled");
assert.ok(investedAfter.x > coreAfter.x, "second card did not move to the right column");
const recentAfter = await recent.boundingBox();
assert.ok(recentAfter, "recent card missing after remove");
assert.ok(Math.abs(recentAfter.x - coreAfter.x) < 20, "bottom gap was not filled");
console.log("remove gap filled", Math.round(coreAfter.y), Math.round(investedAfter.y), Math.round(recentAfter.y));
await page.screenshot({ path: path.join(outDir, "20261107_v2_dashboard_compact.png"), fullPage: true });

await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(900);
const coreReload = await core.boundingBox();
const investedReload = await invested.boundingBox();
assert.ok(coreReload && investedReload);
assert.ok(Math.abs(coreReload.y - investedReload.y) < 20, "compaction did not persist after reload");
console.log("compact layout persists");

await browser.close();
if (errors.length > 0) {
  console.error("BROWSER ERRORS:\n" + errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("no browser console errors");
}
