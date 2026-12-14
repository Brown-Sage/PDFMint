import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";

export function NativeSelect(props: ComponentProps<"select">) {
  return (
    <span data-slot="native-select-wrapper">
      <select {...props} data-slot="native-select" />
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  );
}
