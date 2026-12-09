import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createPasswordEngine, type PasswordEngine } from "../../pdf/password.service";
import { DownloadButton, type PdfHandoff } from "../workspace/DownloadButton";
import { PdfDropZone } from "../workspace/PdfDropZone";
import { ToolFrame } from "../workspace/ToolFrame";
import { useLocalDownload } from "../workspace/useLocalDownload";

export function PasswordTool({ tool, onHandoff, initialFile }: {
  tool: "protect" | "unlock"; onHandoff: PdfHandoff; initialFile?: File;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [engine, setEngine] = useState<PasswordEngine | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [fileError, setFileError] = useState("");
  const { busy, error, notice, run, clear } = useLocalDownload(onHandoff);
  const protecting = tool === "protect";
  const passwordError = password.includes("\0") ? "The password cannot contain null characters."
    : protecting && new TextEncoder().encode(password).length > 127 ? "Use a password that fits within 127 UTF-8 bytes." : "";
  const validPassword = password.length > 0 && !passwordError;
  const mismatch = protecting && confirmation.length > 0 && confirmation !== password;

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
    <ToolFrame tool={tool}>
      <input ref={input} type="file" hidden accept="application/pdf,.pdf" aria-label={`Select PDF to ${tool}`}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          selectFiles(files);
        }} />
      {(loadError || error || fileError) && <p className="error-panel tool-feedback" role="alert">
        {loadError ? "The local password tools could not start. Reload this tool to try again." : error || fileError}
      </p>}
      <p className="job-status" role="status">
        {busy ? (protecting ? "Encrypting PDF…" : "Removing PDF password…")
          : notice || (!engine && !loadError ? "Loading the local password engine…" : "")}
      </p>
      {!file ? (
        <PdfDropZone disabled={busy} single
          status={protecting ? "Choose a PDF to encrypt with a password." : "Choose a protected PDF whose password you know."}
          onChoose={choose} onDrop={selectFiles} />
      ) : (
        <section className="workspace-panel password-panel" aria-label="Password settings">
          <div className="panel-title panel-heading">
            <h2>Password settings</h2>
            <DownloadButton label={protecting ? "Download protected PDF" : "Download unlocked PDF"}
              handoff={protecting ? "protected" : "pdf"}
              disabled={!engine || busy || !validPassword || (protecting && password !== confirmation)} onClick={(next) => {
                if (!engine) return;
                if (protecting) void run("protected.pdf", () => engine.protect(file, password), next);
                else void run("unlocked.pdf", () => engine.unlock(file, password), next);
              }} />
          </div>
          <div className="tool-file">
            <span>{file.name}</span>
            <Button type="button" variant="outline" disabled={busy} onClick={choose}>Change PDF</Button>
          </div>
          <div className="password-fields">
            <label>
              {protecting ? "New password" : "Current PDF password"}
              <Input type="password" autoComplete={protecting ? "new-password" : "off"}
                value={password} disabled={busy} aria-invalid={Boolean(passwordError)}
                onChange={(event) => {
                  clear();
                  setPassword(event.target.value);
                }} />
            </label>
            {protecting && (
              <label>
                Confirm password
                <Input type="password" autoComplete="new-password" value={confirmation} disabled={busy}
                  aria-invalid={mismatch} onChange={(event) => setConfirmation(event.target.value)} />
              </label>
            )}
          </div>
          {(passwordError || mismatch) && <p className="field-error">{passwordError || "The passwords do not match."}</p>}
          <p className="panel-note">
            {protecting ? "The downloaded copy uses AES-256 encryption. You’ll need this password to open it."
              : "Enter the existing password. The downloaded copy will open without it."}
          </p>
        </section>
      )}
    </ToolFrame>
  );
}
