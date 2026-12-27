import { Link } from "react-router-dom";
import { LanguageSelect } from "../../components/LanguageSelect";
import { Logo } from "../../components/Logo";
import { useI18n } from "../../lib/i18n/I18nContext";
import { AuthForm } from "./AuthForm";
import { SampleQuote } from "./SampleQuote";

export function Login() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip px-4 pb-6 lg:px-8">
      <title>{`${t.auth.signIn} | Quotify`}</title>
      <header className="flex min-h-16 flex-wrap items-center justify-between gap-3">
        <Logo />
        <LanguageSelect />
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 content-center items-center gap-16 py-6 lg:grid-cols-2">
        <SampleQuote />
        <AuthForm />
      </main>
      <Link to="/" className="mx-auto flex min-h-11 items-center text-ink-3 hover:underline">
        {t.auth.about}
      </Link>
    </div>
  );
}
