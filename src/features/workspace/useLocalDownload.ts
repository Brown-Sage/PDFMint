import { useRef, useState } from "react";
import { downloadFile } from "../../app/download";

export function useLocalDownload() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(fileName: string, generate: () => Promise<Blob>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    clear();
    try {
      downloadFile(await generate(), fileName);
      setNotice("Download started.");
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
