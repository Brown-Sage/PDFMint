import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DownloadButtonProps {
  label: string;
  disabled: boolean;
  onClick: () => void;
}

export function DownloadButton({ label, disabled, onClick }: DownloadButtonProps) {
  return (
    <div className="download-action">
      <Button size="lg" type="button" disabled={disabled} onClick={onClick}>
        <Download size={17} aria-hidden="true" />
        {label}
      </Button>
    </div>
  );
}

export function pageCountLabel(count: number) {
  return `${count} ${count === 1 ? "page" : "pages"}`;
}
