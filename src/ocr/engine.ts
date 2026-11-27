import { createWorker, type Worker } from "tesseract.js";
import type { FundMaster } from "@/src/domain/types";
import { parseOcrText, type OcrPageType, type OcrResult } from "./parse";

export type OcrProgress = (status: string, progress: number) => void;

const STATUS_LABELS: Record<string, string> = {
  "loading tesseract core": "加载识别引擎",
  "initializing tesseract": "初始化识别引擎",
  "loading language traineddata": "加载中英文语言包",
  "initializing api": "初始化识别接口",
  "recognizing text": "识别截图文字",
};

let progressListener: OcrProgress | null = null;
let workerPromise: Promise<Worker> | null = null;

export function setOcrProgressListener(listener: OcrProgress | null): void {
  progressListener = listener;
}

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker("chi_sim+eng", 1, {
      workerPath: "/tesseract/worker.min.js",
      corePath: "/tesseract/core",
      langPath: "/tesseract",
      logger: (message) => {
        if (!progressListener) return;
        const label = STATUS_LABELS[message.status ?? ""] ?? message.status ?? "";
        progressListener(label, message.progress ?? 0);
      },
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

export async function recognizeScreenshot(
  image: File | Blob | string,
  funds: FundMaster[],
  pageType: OcrPageType,
  onProgress?: OcrProgress,
): Promise<OcrResult> {
  setOcrProgressListener(onProgress ?? null);
  try {
    const worker = await getWorker();
    const result = await worker.recognize(image);
    const parsed = parseOcrText(
      result.data.text,
      funds,
      pageType,
      result.data.confidence ?? 0,
    );
    if ((result.data.confidence ?? 0) < 70) {
      parsed.warnings.push("整体识别置信度偏低，请重点核对数字与日期");
    }
    return parsed;
  } finally {
    setOcrProgressListener(null);
  }
}
