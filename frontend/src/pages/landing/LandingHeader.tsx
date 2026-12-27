import { LinkButton } from "../../components/Button";
import { Logo } from "../../components/Logo";
import { ThemeToggle } from "../../components/ThemeToggle";
import type { Theme } from "../../lib/useTheme";

export function LandingHeader({
  theme,
  onToggleTheme,
}: {
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-3.5 border-b border-line bg-bg/90 px-4 py-3.5 backdrop-blur-sm sm:px-10">
      <Logo />
      <div className="ms-auto flex items-center gap-2">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <LinkButton to="/login" variant="primary" size="sm">
          Sign in
        </LinkButton>
      </div>
    </header>
  );
}
