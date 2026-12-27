import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/Button";
import { useToast } from "../../components/Toast";
import { useAuth } from "../../lib/AuthContext";
import { useI18n } from "../../lib/i18n/I18nContext";
import { inputClass } from "../../lib/styles";

export function AuthForm() {
  const { t, errorText } = useI18n();
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: () => (isSignup ? register({ name, email, password }) : login(email, password)),
    onSuccess: () => {
      navigate("/home");
      toast({ text: isSignup ? t.auth.signedUp(name) : t.auth.signedIn });
    },
  });
  const action = isSignup ? t.auth.signUp : t.auth.signIn;

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-5 rounded-xl bg-surface p-5 sm:p-7">
      <h1 className="text-2xl font-semibold">{action}</h1>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        {isSignup && (
          <label className="flex flex-col gap-1.5 font-medium">
            {t.auth.business}
            <input
              required
              dir="auto"
              autoComplete="organization"
              placeholder={t.auth.businessPlaceholder}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
            />
          </label>
        )}
        <label className="flex flex-col gap-1.5 font-medium">
          {t.auth.email}
          <input
            type="email"
            required
            dir="ltr"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1.5 font-medium">
          {t.auth.password}
          <input
            type="password"
            required
            dir="ltr"
            autoComplete={isSignup ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        <p role="alert" className="text-sm font-medium text-alert empty:hidden">
          {mutation.error && errorText(mutation.error)}
        </p>
        <Button type="submit" variant="primary" pending={mutation.isPending && t.common.loading}>
          {action}
        </Button>
      </form>
      <p className="flex flex-wrap items-center justify-between gap-x-3 border-t border-line pt-2 text-ink-3">
        {isSignup ? t.auth.haveAccount : t.auth.noAccount}
        <button
          type="button"
          onClick={() => {
            mutation.reset();
            setIsSignup(!isSignup);
          }}
          className="min-h-11 font-semibold text-accent underline"
        >
          {isSignup ? t.auth.signIn : t.auth.signUp}
        </button>
      </p>
    </div>
  );
}
