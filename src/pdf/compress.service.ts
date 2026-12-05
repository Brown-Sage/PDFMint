import type { Qpdf } from "@mssio/qpdf-wasm";

export interface CompressionResult {
  size: number;
  optimized: Blob | null;
}

export async function compressPdf(
  file: File,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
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

    const { output, warnings } = await qpdf.compress(file, { level: 6, onProgress });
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
