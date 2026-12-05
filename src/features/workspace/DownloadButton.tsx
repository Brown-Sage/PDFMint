import { Download } from "lucide-react";

interface DownloadButtonProps {
  label: string;
  disabled: boolean;
  onClick: () => void;
}

export function DownloadButton({ label, disabled, onClick }: DownloadButtonProps) {
  return (
    <div className="download-action">
      <button className="button button-primary" type="button" disabled={disabled} onClick={onClick}>
        <Download size={17} aria-hidden="true" />
        {label}
      </button>
    </div>
  );
}

export function pageCountLabel(count: number) {
  return `${count} ${count === 1 ? "page" : "pages"}`;
}
