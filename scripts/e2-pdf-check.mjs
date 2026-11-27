import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('D:/Qoder/fund-insight/package.json');
const { chromium } = require('playwright-core');
const base = process.env.BASE_URL ?? 'http://127.0.0.1:5174';
const dir = process.env.E2_SCREENSHOT_DIR ?? 'D:/Qoder/evidence/screenshots/20261122-E2-pdf';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Users/13095/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
const out = { errors };
await page.goto(base + '/', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(500);
await page.getByRole('banner').getByRole('button', { name: '导入' }).click();
const accountPdf = process.env.PDF_ACCOUNT ?? 'D:/下载/AccountStatement.pdf';
const checksheetPdf = process.env.PDF_CHECKSHEET ?? 'D:/下载/Checksheet (2).pdf';
await page.locator('input[type="file"][accept*=".pdf"]').setInputFiles([accountPdf, checksheetPdf]);
await page.getByRole('heading', { name: '导入审核' }).waitFor({ timeout: 60000 });
await page.waitForTimeout(1000);
out.reviewText = await page.getByRole('dialog').last().innerText();
await page.screenshot({ path: `${dir}/01-pdf-review.png`, fullPage: true });
await page.getByRole('button', { name: '取消' }).last().click();
await page.waitForTimeout(300);
out.afterCancel = await page.locator('body').innerText();
fs.writeFileSync(`${dir}/ui-check.json`, JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify({
  review: out.reviewText.includes('022436') && out.reviewText.includes('019172') && out.reviewText.includes('2026/11/20'),
  rows: (out.reviewText.match(/识别行\s*\n\s*(\d+)/)?.[1]) ?? null,
  valuations: (out.reviewText.match(/估值\s*\n\s*(\d+)/)?.[1]) ?? null,
  noPii: !/客户姓名|证件号码|基金账号|Identity certificate|Account Number/.test(out.reviewText),
  afterCancel: out.afterCancel.includes('先看一份坚持了 46 个月的账本'),
  errors,
}, null, 1));
await browser.close();
