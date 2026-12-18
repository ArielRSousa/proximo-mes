"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Eye, EyeOff, HandCoins, Mail, MailCheck, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

type Mode = "signin" | "signup";
type Failure = "link" | "google";

const FAILURE_MESSAGES: Record<Failure, string> = {
  link: "O link de confirmação expirou ou já foi usado. Entra com email e senha.",
  google: "Não deu para entrar com o Google. Tenta de novo.",
};

async function googleEnabled(): Promise<boolean> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
  });
  if (!response.ok) throw new Error(`settings ${response.status}`);
  const settings: { external?: { google?: boolean } } = await response.json();
  return settings.external?.google === true;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.28a7.2 7.2 0 0 1 0-4.56v-3.1H1.28a12 12 0 0 0 0 10.76l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.53 11.53 0 0 0 12 0 12 12 0 0 0 1.28 6.62l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}

function explain(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("invalid login credentials")) return "Email ou senha não conferem.";
  if (text.includes("email not confirmed"))
    return "Falta confirmar o email. O link de confirmação está na sua caixa de entrada.";
  if (text.includes("already registered")) return "Esse email já tem conta. Use Entrar.";
  if (text.includes("password should be")) return "A senha precisa de pelo menos 6 caracteres.";
  if (text.includes("rate limit") || text.includes("too many"))
    return "Muitas tentativas seguidas. Espera um pouco e tenta de novo.";
  if (text.includes("invalid") && text.includes("email")) return "Esse email não parece certo.";
  return "Não deu certo agora. Confere a internet e tenta de novo.";
}

export function LoginPanel({ failure }: { failure: Failure | null }) {
  const router = useRouter();
  const formId = useId();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(failure ? FAILURE_MESSAGES[failure] : null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function continueWithGoogle() {
    setGoogleBusy(true);
    setError(null);
    try {
      if (!(await googleEnabled())) {
        setGoogleBusy(false);
        setError("Entrar com Google ainda não está ligado. Por enquanto, use email e senha.");
        return;
      }
      const { error: oauthError } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback?via=google` },
      });
      if (oauthError) throw oauthError;
    } catch {
      setGoogleBusy(false);
      setError(FAILURE_MESSAGES.google);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!address || !password) {
      setError("Preenche email e senha.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setError("A senha precisa de pelo menos 6 caracteres.");
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const result =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email: address, password })
        : await supabase.auth.signUp({
            email: address,
            password,
            options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
          });
    if (result.error) {
      setBusy(false);
      setError(explain(result.error.message));
      return;
    }
    if (!result.data.session) {
      setBusy(false);
      setSentTo(address);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="min-h-screen bg-paper text-ink lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="flex flex-col justify-between gap-10 bg-forest px-6 py-8 text-white sm:px-10 lg:min-h-screen lg:py-12">
        <div className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-white/12">
            <Mail className="size-5" aria-hidden />
          </div>
          <div>
            <p className="text-lg font-semibold leading-tight">Próximo Mês</p>
            <p className="text-sm text-white/70">Seu dinheiro, sem surpresa</p>
          </div>
        </div>
        <div className="hidden max-w-md lg:block">
          <h1 className="text-[3rem] font-semibold leading-[1.08] tracking-[-0.03em]">
            Quanto sobra depois do que já está combinado.
          </h1>
          <ul className="mt-10 space-y-5 text-white/85">
            <li className="flex gap-3">
              <TrendingUp className="mt-0.5 size-5 shrink-0 text-white/60" aria-hidden />
              Rendas, gastos fixos e reserva de cada mês, com o saldo dia a dia.
            </li>
            <li className="flex gap-3">
              <CreditCard className="mt-0.5 size-5 shrink-0 text-white/60" aria-hidden />
              Cartões com limite, fatura e o dia do vencimento sempre à vista.
            </li>
            <li className="flex gap-3">
              <HandCoins className="mt-0.5 size-5 shrink-0 text-white/60" aria-hidden />
              Quem pegou seu limite emprestado e quanto ainda falta voltar.
            </li>
          </ul>
        </div>
        <p className="hidden text-sm text-white/55 lg:block">
          Entrando, os números ficam na sua conta e abrem igual no celular e no computador.
        </p>
      </section>

      <section className="relative flex items-start justify-center px-4 py-10 sm:px-8 lg:items-center">
        <div className="absolute right-4 top-4 sm:right-8 sm:top-8">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-sm">
          {sentTo ? (
            <div className="rounded-[28px] border border-line bg-surface p-6 shadow-sm">
              <div className="grid size-12 place-items-center rounded-full bg-mint text-forest">
                <MailCheck className="size-5" aria-hidden />
              </div>
              <h2 className="mt-4 text-xl font-semibold">Confirma seu email</h2>
              <p className="mt-2 text-sm text-mist">
                Mandei um link para <strong className="text-ink">{sentTo}</strong>. Abre ele neste
                aparelho e você já entra. Se não achar, olha no spam.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-5 h-11 w-full rounded-full"
                onClick={() => {
                  setSentTo(null);
                  setMode("signin");
                }}
              >
                Voltar para entrar
              </Button>
            </div>
          ) : (
            <div className="rounded-[28px] border border-line bg-surface p-6 shadow-sm">
              <h2 className="text-2xl font-semibold tracking-tight">
                {mode === "signin" ? "Entrar" : "Criar conta"}
              </h2>
              <p className="mt-1 text-sm text-mist">
                {mode === "signin"
                  ? "Com sua conta Google ou com email e senha."
                  : "Com sua conta Google, ou só email e senha."}
              </p>

              <Button
                type="button"
                variant="outline"
                className="mt-5 h-11 w-full gap-2.5 rounded-full text-base"
                disabled={googleBusy || busy}
                onClick={continueWithGoogle}
              >
                <GoogleMark />
                {googleBusy ? "Abrindo o Google…" : "Continuar com Google"}
              </Button>

              <div className="mt-5 flex items-center gap-3 text-xs text-mist">
                <span className="h-px flex-1 bg-line" />
                ou com email
                <span className="h-px flex-1 bg-line" />
              </div>

              <Tabs
                value={mode}
                onValueChange={(value) => {
                  setMode(value as Mode);
                  setError(null);
                }}
                className="mt-5"
              >
                <TabsList className="h-11 w-full rounded-full border border-line bg-soft p-1">
                  <TabsTrigger
                    value="signin"
                    className="h-full rounded-full data-active:bg-forest data-active:text-white"
                  >
                    Entrar
                  </TabsTrigger>
                  <TabsTrigger
                    value="signup"
                    className="h-full rounded-full data-active:bg-forest data-active:text-white"
                  >
                    Criar conta
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <form onSubmit={submit} className="mt-5 grid gap-4" noValidate>
                <div className="grid gap-2">
                  <Label htmlFor={`${formId}-email`}>Email</Label>
                  <Input
                    id={`${formId}-email`}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    autoFocus
                    value={email}
                    placeholder="voce@email.com"
                    className="h-11 rounded-xl text-base"
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`${formId}-password`}>Senha</Label>
                  <div className="relative">
                    <Input
                      id={`${formId}-password`}
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "signin" ? "current-password" : "new-password"}
                      value={password}
                      placeholder={mode === "signup" ? "Pelo menos 6 caracteres" : ""}
                      className="h-11 rounded-xl pr-12 text-base"
                      onChange={(event) => setPassword(event.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Esconder senha" : "Mostrar senha"}
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center text-mist hover:text-ink"
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                {error ? (
                  <p role="alert" className="text-sm text-clay">
                    {error}
                  </p>
                ) : null}
                <Button type="submit" className="h-11 rounded-full text-base" disabled={busy || googleBusy}>
                  {busy ? "Um instante…" : mode === "signin" ? "Entrar" : "Criar conta"}
                </Button>
              </form>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
