import path from "node:path";
import { createWorker } from "tesseract.js";

const imagePath = process.argv[2];
if (!imagePath) process.exit(1);
const worker = await createWorker("chi_sim+eng", 1, {
  langPath: "http://127.0.0.1:8010",
  cachePath: path.resolve(process.cwd(), "tmp/tesseract-cache"),
  logger: (message) => {
    if (message.status && message.progress !== undefined) {
      console.error(`${message.status} ${Math.round(message.progress * 100)}%`);
    }
  },
});
try {
  const result = await worker.recognize(imagePath);
  console.log("--- text ---");
  console.log(result.data.text);
} finally {
  await worker.terminate();
}
