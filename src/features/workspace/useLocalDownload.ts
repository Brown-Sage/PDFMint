import { useRef, useState } from "react";
import { downloadFile } from "../../app/download";
import type { Tool } from "../../app/tools";
import type { PdfHandoff } from "./DownloadButton";

export function useLocalDownload(onHandoff: PdfHandoff) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(fileName: string, generate: () => Promise<Blob>, next?: Tool) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    clear();
    try {
      const output = await generate();
      if (next) {
        onHandoff(next, new File([output], fileName, { type: "application/pdf" }));
      } else {
        downloadFile(output, fileName);
        setNotice("Download started.");
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not prepare the download.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  function clear() {
    setError("");
    setNotice("");
  }

  return { busy, error, notice, run, clear };
}
