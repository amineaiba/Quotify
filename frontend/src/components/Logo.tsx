import { Link } from "react-router-dom";

export function Logo() {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2.5 text-lg font-semibold">
      <img src="/favicon.svg" alt="" width="24" height="24" />
      Quotify
    </Link>
  );
}
