import { createRequire } from "node:module";
const require = createRequire("D:/Qoder/fund-insight/package.json");
const { chromium } = require("playwright-core");

const base = process.env.BASE_URL ?? "http://127.0.0.1:5174";
const browser = await chromium.launch({
  executablePath: "C:/Users/13095/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe",
  headless: true,
});
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
await page.goto(base + "/portfolio", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
const tokens = await page.evaluate(() => {
  const style = getComputedStyle(document.documentElement);
  return {
    bg: style.getPropertyValue("--site-bg").trim(),
    surface: style.getPropertyValue("--site-surface").trim(),
    fg: style.getPropertyValue("--site-fg").trim(),
    accent: style.getPropertyValue("--site-accent").trim(),
    border: style.getPropertyValue("--site-border").trim(),
    radius: style.getPropertyValue("--site-radius").trim(),
    font: style.getPropertyValue("--site-font").trim(),
  };
});
const fontLoaded = await page.evaluate(async () => {
  await document.fonts.ready;
  return document.fonts.check('16px "IBM Plex Sans"');
});
const shell = await page.evaluate(() => {
  const aside = document.querySelector("aside");
  const header = document.querySelector(".app-header");
  return {
    asideWidth: aside ? Math.round(aside.getBoundingClientRect().width) : 0,
    headerHeight: header ? Math.round(header.getBoundingClientRect().height) : 0,
  };
});
await page.goto(base + "/demo/sim", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
const demo = await page.evaluate(() => ({
  stats: document.querySelectorAll("[data-stat-strip] > div").length,
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
}));
await page.goto(base + "/demo/real/funds/019172", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
const fund = await page.evaluate(() => ({
  headerBorder: getComputedStyle(document.querySelector("[data-fund-header]") ?? document.body).borderTopWidth,
  stats: document.querySelectorAll("[data-stat-strip] > div").length,
  tabs: document.querySelectorAll(".text-tab").length,
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
}));
await page.goto(base + "/portfolio", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.getByRole("banner").getByRole("button", { name: "导入" }).click();
await page.locator('input[type="file"][accept*=".pdf"]').setInputFiles(["D:/下载/Checksheet (2).pdf"]);
await page.getByRole("heading", { name: "导入审核" }).waitFor({ timeout: 60000 });
await page.waitForTimeout(500);
const review = await page.getByRole("dialog").last().evaluate((node) => ({
  width: Math.round(node.getBoundingClientRect().width),
  radius: getComputedStyle(node).borderRadius,
}));
await page.keyboard.press("Escape");
await page.goto(base + "/demo/sim/report", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
const report = await page.evaluate(() => ({
  overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  cardRadius: (() => {
    const card = document.querySelector(".report-card");
    return card ? getComputedStyle(card).borderRadius : "";
  })(),
}));
const darkToggle = page.getByRole("button", { name: "切换到深色" });
if ((await darkToggle.count()) > 0) {
  await darkToggle.first().click();
  await page.waitForTimeout(500);
}
const dark = await page.evaluate(() => {
  const style = getComputedStyle(document.documentElement);
  return {
    bg: style.getPropertyValue("--site-bg").trim(),
    fg: style.getPropertyValue("--site-fg").trim(),
  };
});
const checks = {
  bg: tokens.bg === "#f7f8f9",
  surface: tokens.surface === "#ffffff",
  fg: tokens.fg === "#14161a",
  accent: tokens.accent === "#2563eb",
  border: tokens.border === "#e6e8eb",
  radius: tokens.radius === "12px",
  font: tokens.font.includes("IBM Plex Sans"),
  fontLoaded,
  asideWidth: shell.asideWidth === 248,
  headerHeight: shell.headerHeight === 56,
  demoStats: demo.stats >= 6,
  demoNoOverflow: !demo.overflow,
  fundHeaderFlat: fund.headerBorder === "0px",
  fundStats: fund.stats >= 7,
  fundTabs: fund.tabs >= 5,
  fundNoOverflow: !fund.overflow,
  reviewWidth: review.width >= 1000,
  reviewRadius: parseFloat(review.radius) >= 16,
  reportNoOverflow: !report.overflow,
  reportCardRadius: parseFloat(report.cardRadius) >= 12,
  darkBg: dark.bg === "#0f1115",
  darkFg: dark.fg === "#f3f4f6",
};
console.log(JSON.stringify({ tokens, shell, demo, fund, review, report, dark, checks }, null, 2));
await browser.close();
if (Object.values(checks).some((value) => !value)) process.exit(1);
