import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

type DotPatternProps = ComponentProps<"svg"> & {
  width?: number;
  height?: number;
  cr?: number;
};

// Magic UI's static dot pattern, tiled by SVG rather than animated one dot at a time.
export function DotPattern({ width = 16, height = 16, cr = 1, className, ...props }: DotPatternProps) {
  const id = useId();

  return (
    <svg
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 size-full text-neutral-400", className)}
      {...props}
    >
      <defs>
        <pattern id={id} width={width} height={height} patternUnits="userSpaceOnUse">
          <circle cx={width / 2} cy={height / 2} r={cr} fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
