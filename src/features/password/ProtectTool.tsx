import { useEffect, useRef, useState } from "react";
import { createPasswordEngine, type PasswordEngine } from "../../pdf/password.service";
import { DownloadButton } from "../workspace/DownloadButton";
import { PdfDropZone } from "../workspace/PdfDropZone";
import { ToolFrame } from "../workspace/ToolFrame";
import { useLocalDownload } from "../workspace/useLocalDownload";

export function ProtectTool() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [engine, setEngine] = useState<PasswordEngine | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [fileError, setFileError] = useState("");
  const { busy, error, notice, run, clear } = useLocalDownload();
  const validPassword = password.length > 0 && !password.includes("\0") && new TextEncoder().encode(password).length <= 127;
  const passwordError = password && !validPassword ? "Use a password that fits within 127 UTF-8 bytes and contains no null characters." : "";
  const mismatch = confirmation.length > 0 && confirmation !== password;

  useEffect(() => {
    let active = true;
    let instance: PasswordEngine | undefined;
    void createPasswordEngine().then((ready) => {
      if (active) {
        instance = ready;
        setEngine(ready);
      } else {
        ready.close();
      }
    }).catch(() => {
      if (active) setLoadError(true);
    });
    return () => {
      active = false;
      instance?.close();
    };
  }, []);

  function selectFiles(files: File[]) {
    if (busy || files.length === 0) return;
    const selected = files[0];
    clear();
    if (files.length !== 1 || (selected.type !== "application/pdf" && !/\.pdf$/i.test(selected.name))) {
      setFileError("Choose one PDF file.");
      return;
    }
    setFileError("");
    setFile(selected);
    setPassword("");
    setConfirmation("");
  }

  const choose = () => input.current?.click();

  return (
    <ToolFrame tool="protect">
      <input ref={input} type="file" hidden accept="application/pdf,.pdf" aria-label="Select PDF to protect"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          selectFiles(files);
        }} />
      {(loadError || error || fileError) && <p className="error-panel tool-feedback" role="alert">
        {loadError ? "The local password tools could not start. Reload this tool to try again." : error || fileError}
      </p>}
      <p className="job-status" role="status">{busy ? "Encrypting PDF…" : notice || (!engine && !loadError ? "Loading the local password engine…" : "")}</p>
      {!file ? (
        <PdfDropZone disabled={busy} single status="Choose a PDF to encrypt with a password." onChoose={choose} onDrop={selectFiles} />
      ) : (
        <section className="workspace-panel password-panel" aria-label="Password settings">
          <div className="panel-title panel-heading">
            <h2>Password settings</h2>
            <DownloadButton label="Download protected PDF"
              disabled={!engine || busy || !validPassword || password !== confirmation} onClick={() => {
                if (!engine) return;
                void run("protected.pdf", () => engine.protect(file, password));
              }} />
          </div>
          <div className="password-file">
            <span>{file.name}</span>
            <button type="button" className="button button-secondary" disabled={busy} onClick={choose}>Change PDF</button>
          </div>
          <div className="password-fields">
            <label>
              New password
              <input className="field" type="password" autoComplete="new-password" value={password} disabled={busy}
                aria-invalid={Boolean(passwordError)} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label>
              Confirm password
              <input className="field" type="password" autoComplete="new-password" value={confirmation} disabled={busy}
                aria-invalid={mismatch} onChange={(event) => setConfirmation(event.target.value)} />
            </label>
          </div>
          {(passwordError || mismatch) && <p className="field-error">{passwordError || "The passwords do not match."}</p>}
          <p className="panel-note">The downloaded copy uses AES-256 encryption. You’ll need this password to open it.</p>
        </section>
      )}
    </ToolFrame>
  );
}
