import path from "node:path";
import fs from "node:fs";
import { createWorker } from "tesseract.js";

const base = "C:/Users/13095/.qoder/tmp/D--Qoder/images/ec5b55e2-1995-4636-8a8b-b0319c3cee34";
const images = [
  ["1029_detail", "a487d118-62f1-415b-a944-a87df4d45a7d.png"],
  ["conversion", "04f98f77-9740-4d24-8efd-c82fd1345d40.png"],
  ["0831_redeem", "18bcc851-bdec-4cae-9b08-e7624c50bd0f.png"],
  ["0729_failed", "b86e886c-8782-4e65-85fa-8cd2903f1b36.png"],
  ["1013_a500", "c4cbaa2a-2a6c-4335-97ed-aaa3b7d3ef4a.png"],
];
const worker = await createWorker("chi_sim+eng", 1, {
  langPath: "http://127.0.0.1:8010",
  cachePath: path.resolve(process.cwd(), "tmp/tesseract-cache"),
});
try {
  for (const [name, file] of images) {
    console.error(`recognizing ${name}...`);
    const result = await worker.recognize(`${base}/${file}`);
    fs.writeFileSync(path.resolve(process.cwd(), "tmp/ocr", `${name}.txt`), result.data.text, "utf8");
    console.error(`done ${name}`);
  }
} finally {
  await worker.terminate();
}
