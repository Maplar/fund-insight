import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('D:/Qoder/fund-insight/package.json');
const { chromium } = require('playwright-core');
const base = 'https://fund-insight-d8gdwshgeur.qoder.website';
const dir = 'D:/Qoder/evidence/screenshots/20261122-importfix-public';
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Users/13095/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe', headless: true });
const errors = [];
const external = new Set();
const shots = [];
async function open(url, viewport, name) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${url}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
  page.on('request', (request) => {
    const host = new URL(request.url()).hostname;
    if (host !== new URL(base).hostname) external.add(host);
  });
  const response = await page.goto(base + url, { waitUntil: 'networkidle', timeout: 45000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  shots.push({ name, url, status: response?.status() });
  return { context, page };
}
{
  const { context, page } = await open('/', { width: 1440, height: 1000 }, '01-public-home');
  const hasImport = await page.getByRole('banner').getByRole('button', { name: '导入' }).count();
  await context.close();
  console.log('home import entry', hasImport);
}
for (const [url, name] of [['/demo/sim', '02-public-demo-sim'], ['/demo/real', '03-public-demo-real']]) {
  const { context, page } = await open(url, { width: 1440, height: 1000 }, name);
  const readOnly = await page.getByText('只读').count();
  console.log(url, 'readonly markers', readOnly);
  await context.close();
}
{
  const { context, page } = await open('/', { width: 390, height: 844 }, '04-public-mobile-390');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  console.log('mobile overflow', overflow);
  await context.close();
}
const summary = { checkedAt: new Date().toISOString(), shots, errors, externalHosts: [...external] };
fs.writeFileSync(`${dir}/ui-check.json`, JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 1));
await browser.close();
