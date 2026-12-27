import type { ButtonHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router-dom";

type Variant = "primary" | "secondary" | "danger";
type Size = "sm" | "md";

const BASE =
  "inline-flex items-center whitespace-nowrap justify-center rounded-lg border transition-colors duration-150 not-disabled:active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 aria-busy:cursor-progress";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "border-accent bg-accent text-accent-on font-semibold not-disabled:hover:bg-accent-deep not-disabled:hover:border-accent-deep aria-busy:bg-accent-deep",
  danger: "border-alert bg-alert text-surface font-semibold not-disabled:hover:brightness-90",
  secondary: "border-line-strong bg-transparent font-medium not-disabled:hover:bg-surface-2 aria-busy:bg-surface-2",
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
  pending = false,
  onClick,
  children,
  ...props
}: {
  variant?: Variant;
  size?: Size;
  /** What the button says while its action runs. It keeps the focus but ignores presses. */
  pending?: string | false;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={classes(variant, size, className)}
      aria-busy={!!pending}
      aria-disabled={!!pending}
      onClick={pending ? (e) => e.preventDefault() : onClick}
      {...props}
    >
      {pending && (
        <span
          aria-hidden="true"
          className="me-2 size-4 shrink-0 rounded-full border-2 border-current border-e-transparent motion-safe:animate-spin"
        />
      )}
      {pending || children}
    </button>
  );
}
