import { Link } from "react-router-dom";
import { Logo } from "../../components/Logo";
import { AuthForm } from "./AuthForm";

export function Login() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-bg px-5 pb-8 pt-10 text-ink">
      <Logo />

      <AuthForm />

      <Link
        to="/"
        className="rounded p-2 text-[13px] font-medium text-ink-3 transition-colors duration-150 hover:text-ink-2 hover:underline"
      >
        What Quotify does
      </Link>
    </div>
  );
}
