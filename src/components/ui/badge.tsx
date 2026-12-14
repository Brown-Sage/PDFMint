import { Chip } from "@heroui/react/chip";
import type { ReactNode } from "react";

export function Badge({ children, variant = "secondary" }: { children: ReactNode; variant?: "secondary" | "outline" }) {
  return <Chip variant="soft" size="sm" color={variant === "outline" ? "warning" : "accent"}>{children}</Chip>;
}
