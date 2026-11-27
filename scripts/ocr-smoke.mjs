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
await page.getByRole("button", { name: "识别", exact: true }).first().waitFor();
await page.getByRole("button", { name: "识别", exact: true }).first().click();
await page.locator("select").last().selectOption("cmb_detail");
const sample = process.env.OCR_SAMPLE;
if (!sample) {
  console.log("OCR_SAMPLE 未设置；已跳过真实图片冒烟（项目不内置真实交易截图）。");
  process.exit(0);
}
await page.locator('input[type="file"][accept="image/*"]').setInputFiles(sample);

const outcome = await Promise.race([
  page.getByText("导入审核").waitFor({ timeout: 120000 }).then(() => "review"),
  page.getByText("没有从截图里解析出交易行").waitFor({ timeout: 120000 }).then(() => "empty"),
  page.getByText("识别失败").waitFor({ timeout: 120000 }).then(() => "failed"),
]).catch(() => "timeout");

await page.waitForTimeout(800);
await page.screenshot({ path: path.join(outDir, "20261119_ocr_result.png"), fullPage: false });
console.log("ocr outcome:", outcome);
if (outcome === "review") {
  const text = await page.locator("body").innerText();
  console.log(text.slice(text.indexOf("导入审核"), text.indexOf("导入审核") + 500));
}
if (errors.length > 0) console.log("console errors:\n" + errors.join("\n"));
await browser.close();
