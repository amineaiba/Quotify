import { Link } from "react-router-dom";

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2.5 text-lg font-semibold">
      <img src="/favicon.svg" alt="" width="24" height="24" />
      <span className={compact ? "sr-only" : ""}>Quotify</span>
    </Link>
  );
}
