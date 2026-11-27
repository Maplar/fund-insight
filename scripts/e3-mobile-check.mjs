import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const require = createRequire('D:/Qoder/fund-insight/package.json');
const { chromium } = require('playwright-core');
const base = process.env.BASE_URL ?? 'http://127.0.0.1:5174';
const dir = process.env.E3_SCREENSHOT_DIR ?? 'D:/Qoder/evidence/screenshots/20261122-E3-mobile-import';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Users/13095/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe', headless: true });
const csv = [
  '日期,基金代码,基金名称,类型,状态,金额,份额,净值,备注',
  '2026-08-20,900001,移动端列标记测试,定投,成功,300,240,1.25,E3 移动导入',
].join('\n');
const file = path.join(os.tmpdir(), 'fund-insight-e3-mobile.csv');
fs.writeFileSync(file, csv, 'utf8');
const errors = [];
const results = [];
for (const height of [844, 667, 600]) {
  const context = await browser.newContext({ viewport: { width: 390, height }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`${height}: console: ${message.text()}`); });
  page.on('pageerror', (error) => errors.push(`${height}: pageerror: ${error.message}`));
  await page.goto(base + '/', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(500);
  const beforeOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  await page.getByRole('button', { name: '导入', exact: true }).click();
  await page.locator('input[type="file"][accept*=".xlsx"]').setInputFiles(file);
  await page.getByRole('heading', { name: '确认列语义' }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  const markingDialog = page.getByRole('dialog').last();
  const markingBox = await markingDialog.boundingBox();
  const markingInnerOverflow = await markingDialog.evaluate((element) => element.scrollWidth > element.clientWidth + 1);
  const markingOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  await page.screenshot({ path: `${dir}/01-mobile-column-marking-${height}.png`, fullPage: true });
  await page.getByRole('button', { name: '确认列语义并解析' }).click();
  await page.getByText('导入审核').waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  const reviewDialog = page.getByRole('dialog').last();
  const reviewBox = await reviewDialog.boundingBox();
  const reviewInnerOverflow = await reviewDialog.evaluate((element) => element.scrollWidth > element.clientWidth + 1);
  const reviewOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  const submitBox = await page.getByRole('button', { name: '提交导入' }).boundingBox();
  const footerVisible = Boolean(submitBox && submitBox.y + submitBox.height <= height + 1);
  const mobileCardVisible = await page.evaluate(() => [...document.querySelectorAll('[data-status] div')].some((element) => element.classList.contains('sm:hidden') && element.offsetParent !== null));
  const desktopRowHidden = await page.evaluate(() => [...document.querySelectorAll('[data-status] div')].filter((element) => element.classList.contains('hidden') && element.classList.contains('sm:flex')).every((element) => element.offsetParent === null));
  const reviewText = await reviewDialog.innerText();
  await page.screenshot({ path: `${dir}/02-mobile-review-${height}.png`, fullPage: true });
  results.push({ height, beforeOverflow, markingOverflow, markingInnerOverflow, markingFits: markingBox ? markingBox.width <= 390 : false, reviewOverflow, reviewInnerOverflow, reviewFits: reviewBox ? reviewBox.width <= 390 : false, footerVisible, mobileCardVisible, desktopRowHidden, reviewHasRow: reviewText.includes('2026/08/20') && reviewText.includes('¥300.00') });
  await context.close();
}
fs.writeFileSync(`${dir}/ui-check.json`, JSON.stringify({ results, errors }, null, 2) + '\n');
console.log(JSON.stringify({ results, errors }, null, 1));
await browser.close();
