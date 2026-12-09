import { useEffect, useRef, useState } from "react";
import { compressPdf, ProtectedCompressionError, type CompressionProgress, type CompressionResult } from "../../pdf/compress.service";
import type { CompressionLevel } from "../../pdf/image-compression.worker";

export type CompressionOutcome =
  | { file: File; result: CompressionResult }
  | { file: File; error: string; protected: boolean };

type CompressionState =
  | { status: "idle" }
  | { status: "running"; index: number; progress: CompressionProgress | null }
  | { status: "cancelled" }
  | { status: "complete"; outcomes: CompressionOutcome[] };

export function usePdfCompression() {
  const [state, setState] = useState<CompressionState>({ status: "idle" });
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);

  function stop() {
    active.current?.abort();
    active.current = null;
  }

  function reset() {
    stop();
    setState({ status: "idle" });
  }

  function cancel() {
    stop();
    setState({ status: "cancelled" });
  }

  async function run(files: File[], level: CompressionLevel) {
    if (active.current || !files.length) return;

    const job = new AbortController();
    active.current = job;
    const outcomes: CompressionOutcome[] = [];
    try {
      for (const [index, file] of files.entries()) {
        if (job.signal.aborted) return;
        setState({ status: "running", index, progress: null });
        try {
          const result = await compressPdf(file, job.signal, (progress) => {
            if (!job.signal.aborted) setState({ status: "running", index, progress });
          }, level);
          outcomes.push({ file, result });
        } catch (error) {
          if (job.signal.aborted) return;
          outcomes.push({
            file,
            error: error instanceof Error ? error.message : "Could not compress this PDF.",
            protected: error instanceof ProtectedCompressionError,
          });
        }
      }
      if (!job.signal.aborted) setState({ status: "complete", outcomes });
    } finally {
      if (active.current === job) active.current = null;
    }
  }

  return { state, run, reset, cancel };
}
