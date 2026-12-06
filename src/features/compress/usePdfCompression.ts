import { useEffect, useRef, useState } from "react";
import { compressPdf, type CompressionOptions, type CompressionProgress, type CompressionResult } from "../../pdf/compress.service";

type CompressionState =
  | { status: "idle" }
  | { status: "running"; progress: CompressionProgress | null }
  | { status: "cancelled" }
  | { status: "failed"; message: string }
  | { status: "complete"; result: CompressionResult };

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

  async function run(file: File, options: CompressionOptions) {
    if (active.current) return;

    const job = new AbortController();
    active.current = job;
    setState({ status: "running", progress: null });

    try {
      const result = await compressPdf(file, job.signal, (progress) => {
        if (!job.signal.aborted) setState({ status: "running", progress });
      }, options);
      if (!job.signal.aborted) setState({ status: "complete", result });
    } catch (error) {
      if (!job.signal.aborted) {
        const message = error instanceof Error ? error.message : "Could not compress this PDF.";
        setState({ status: "failed", message });
      }
    } finally {
      if (active.current === job) active.current = null;
    }
  }

  return { state, run, reset, cancel };
}
