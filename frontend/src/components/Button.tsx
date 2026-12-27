import type { ButtonHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router-dom";

type Variant = "primary" | "secondary";
type Size = "sm" | "md";

const BASE =
  "inline-flex items-center whitespace-nowrap justify-center rounded-lg border transition-colors duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "border-accent bg-accent text-accent-on font-semibold hover:bg-accent-deep hover:border-accent-deep",
  secondary: "border-line-strong bg-transparent font-medium hover:bg-surface-2",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "min-h-11 px-3.5 text-sm",
  md: "min-h-12 px-5 text-base",
};

function classes(variant: Variant, size: Size, className: string) {
  return `${BASE} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`;
}

export function LinkButton({
  to,
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: { to: string; variant?: Variant; size?: Size } & Omit<LinkProps, "to">) {
  return <Link to={to} className={classes(variant, size, className)} {...props} />;
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: { variant?: Variant; size?: Size } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={classes(variant, size, className)} {...props} />;
}
