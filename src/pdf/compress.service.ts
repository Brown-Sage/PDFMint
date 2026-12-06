import type { Qpdf } from "@mssio/qpdf-wasm";
import { compressRenderedPages, type RasterProgress } from "./raster-compression.service";
import type { TargetMessage, TargetRequest } from "./target-compression.worker";

export interface CompressionResult {
  size: number;
  optimized: Blob | null;
  reducedImageQuality?: boolean;
  imageCompressionFailed?: boolean;
  rasterized?: boolean;
  rasterCompressionFailed?: boolean;
}

export type CompressionProgress =
  | { kind: "lossless"; percent: number }
  | { kind: "images"; attempt: number; total: number }
  | RasterProgress;

export interface CompressionOptions {
  targetBytes?: number;
  aggressive?: boolean;
}

async function optimizeLosslessly(
  file: File,
  signal: AbortSignal,
  onProgress: (progress: CompressionProgress) => void,
  targetBytes: number | undefined,
): Promise<CompressionResult> {
  const { createQpdf, QpdfError } = await import("@mssio/qpdf-wasm");
  signal.throwIfAborted();

  let worker: Qpdf | undefined;
  function close() {
    worker?.terminate();
    worker = undefined;
  }

  signal.addEventListener("abort", close, { once: true });
  try {
    const qpdf = await createQpdf();
    worker = qpdf;
    signal.throwIfAborted();

    const info = await qpdf.info(file);
    signal.throwIfAborted();
    if (info.encrypted) throw new Error("Unlock this PDF before compressing it.");
    if (info.pageCount === 0 || info.warnings.length > 0) {
      throw new Error("This PDF is empty or needs repair. Try a fresh copy.");
    }
    if (targetBytes !== undefined && file.size <= targetBytes) return { size: file.size, optimized: null };

    const { output, warnings } = await qpdf.compress(file, {
      level: 6,
      onProgress: (percent) => onProgress({ kind: "lossless", percent }),
    });
    signal.throwIfAborted();
    if (warnings.length > 0) throw new Error("The PDF could not be compressed without repairs. Try a fresh copy.");

    return {
      size: output.byteLength,
      optimized: output.byteLength < file.size ? new Blob([output], { type: "application/pdf" }) : null,
    };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof QpdfError) {
      if (error.code === "INVALID_PASSWORD") throw new Error("Unlock this PDF before compressing it.");
      throw new Error("Could not compress this PDF. Check that it opens or try a smaller file.");
    }
    throw error;
  } finally {
    signal.removeEventListener("abort", close);
    close();
  }
}

function reduceImages(
  request: TargetRequest,
  signal: AbortSignal,
  onProgress: (progress: CompressionProgress) => void,
) {
  signal.throwIfAborted();
  return new Promise<ArrayBuffer | null>((resolve, reject) => {
    const worker = new Worker(new URL("./target-compression.worker.ts", import.meta.url), { type: "module" });

    function close() {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }

    function fail() {
      close();
      reject(new Error("Could not reduce image quality."));
    }

    function abort() {
      close();
      reject(signal.reason);
    }

    worker.onmessage = ({ data }: MessageEvent<TargetMessage>) => {
      switch (data.kind) {
        case "progress":
          onProgress({ ...data, kind: "images" });
          break;
        case "result":
          close();
          resolve(data.bytes);
          break;
        case "error":
          fail();
          break;
      }
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    signal.addEventListener("abort", abort, { once: true });
    try {
      worker.postMessage(request);
    } catch {
      fail();
    }
  });
}

export async function compressPdf(
  file: File,
  signal: AbortSignal,
  onProgress: (progress: CompressionProgress) => void,
  { targetBytes, aggressive }: CompressionOptions = {},
): Promise<CompressionResult> {
  const lossless = await optimizeLosslessly(file, signal, onProgress, targetBytes);
  const source = lossless.optimized ?? file;
  if (targetBytes === undefined || source.size <= targetBytes) return lossless;

  let best = lossless;
  try {
    const bytes = await reduceImages({ source, targetBytes }, signal, onProgress);
    signal.throwIfAborted();
    if (bytes) {
      best = {
        size: bytes.byteLength,
        optimized: new Blob([bytes], { type: "application/pdf" }),
        reducedImageQuality: true,
      };
    }
  } catch {
    signal.throwIfAborted();
    best = { ...lossless, imageCompressionFailed: true };
  }

  const bestSize = best.optimized?.size ?? file.size;
  if (!aggressive || bestSize <= targetBytes) return best;

  try {
    const bytes = await compressRenderedPages(file, targetBytes, bestSize, signal, onProgress);
    signal.throwIfAborted();
    return bytes ? {
      size: bytes.byteLength,
      optimized: new Blob([bytes], { type: "application/pdf" }),
      rasterized: true,
    } : best;
  } catch {
    signal.throwIfAborted();
    return { ...best, rasterCompressionFailed: true };
  }
}
