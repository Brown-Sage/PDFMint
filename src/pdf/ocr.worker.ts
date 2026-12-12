import { createWorker, OEM, PSM, type Worker as TesseractWorker } from "tesseract.js";
import type { OcrLine, OcrPage } from "./ocr-layout";
import { writeOcrTextLayer } from "./pdf-ocr-text-layer";

export type OcrRequest =
  | { kind: "start"; assetRoot: string }
  | { kind: "recognize"; image: Blob }
  | { kind: "build"; file: File; pages: OcrPage[] };

export type OcrResponse =
  | { kind: "progress"; value: number }
  | { kind: "ready" }
  | { kind: "words"; lines: OcrLine[] }
  | { kind: "result"; added: number; output?: Blob }
  | { kind: "error"; message: string };

const scope = self as DedicatedWorkerGlobalScope;
let engine: TesseractWorker | undefined;
let assetRoot = "";

function send(response: OcrResponse) {
  scope.postMessage(response);
}

scope.onmessage = async ({ data }: MessageEvent<OcrRequest>) => {
  try {
    switch (data.kind) {
      case "start": {
        assetRoot = data.assetRoot;
        // Initialization errors during language loading do not always reject createWorker().
        engine = await new Promise<TesseractWorker>((resolve, reject) => {
          void createWorker("eng", OEM.LSTM_ONLY, {
            workerPath: `${assetRoot}worker.min.js`,
            corePath: assetRoot,
            langPath: assetRoot,
            workerBlobURL: false,
            cacheMethod: "none",
            gzip: true,
            errorHandler: reject,
            logger: ({ status, progress }) => {
              if (status === "recognizing text") send({ kind: "progress", value: progress });
            },
          }).then(resolve, reject);
        });
        await engine.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
        send({ kind: "ready" });
        break;
      }
      case "recognize": {
        if (!engine) throw new Error("The OCR engine could not start.");
        const { data: { blocks } } = await engine.recognize(data.image, {}, { blocks: true });
        const lines = (blocks ?? []).flatMap(({ paragraphs }) => paragraphs.flatMap(({ lines }) => lines.map(
          ({ baseline, words }) => ({ baseline, words: words.map(({ text, bbox }) => ({ text, bbox })) }),
        )));
        send({ kind: "words", lines });
        break;
      }
      case "build": {
        await engine?.terminate();
        engine = undefined;
        const response = await fetch(`${assetRoot}noto-sans-latin-400-normal.woff`);
        if (!response.ok) throw new Error("Could not load the OCR text font. Try again.");
        const result = await writeOcrTextLayer(data.file, data.pages, await response.arrayBuffer());
        send({ kind: "result", ...result });
        break;
      }
    }
  } catch (error) {
    await engine?.terminate();
    const message = data.kind === "start" ? "Could not load the OCR engine or English language data. Try again."
      : error instanceof Error ? error.message : "OCR could not finish. Try again.";
    send({ kind: "error", message });
  }
};
