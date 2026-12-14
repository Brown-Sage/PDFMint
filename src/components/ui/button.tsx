import { Button as HeroButton } from "@heroui/react/button";
import type { ComponentProps } from "react";

interface ButtonProps extends Omit<ComponentProps<typeof HeroButton>, "variant" | "size" | "isDisabled"> {
  disabled?: boolean;
  title?: string;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "lg" | "icon" | "icon-sm" | "icon-lg";
}

export function Button({ variant = "default", size = "default", disabled, ...props }: ButtonProps) {
  return (
    <HeroButton
      {...props}
      variant={variant === "default" ? "primary" : variant}
      size={size === "sm" || size === "icon-sm" ? "sm" : size === "lg" || size === "icon-lg" ? "lg" : "md"}
      isIconOnly={size.startsWith("icon")}
      isDisabled={disabled}
    />
  );
}
