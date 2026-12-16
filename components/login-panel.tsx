"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Eye, EyeOff, HandCoins, Mail, MailCheck, TrendingUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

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

export function LoginPanel({ linkFailed }: { linkFailed: boolean }) {
  const router = useRouter();
  const formId = useId();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    linkFailed ? "O link de confirmação expirou ou já foi usado. Entra com email e senha." : null,
  );
  const [sentTo, setSentTo] = useState<string | null>(null);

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

      <section className="flex items-start justify-center px-4 py-10 sm:px-8 lg:items-center">
        <div className="w-full max-w-sm">
          {sentTo ? (
            <div className="rounded-[28px] border border-line bg-white p-6 shadow-[0_10px_40px_rgba(23,48,40,0.06)]">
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
            <div className="rounded-[28px] border border-line bg-white p-6 shadow-[0_10px_40px_rgba(23,48,40,0.06)]">
              <h2 className="text-2xl font-semibold tracking-tight">
                {mode === "signin" ? "Entrar" : "Criar conta"}
              </h2>
              <p className="mt-1 text-sm text-mist">
                {mode === "signin"
                  ? "Use o email e a senha da sua conta."
                  : "Só email e senha. Leva meio minuto."}
              </p>

              <Tabs
                value={mode}
                onValueChange={(value) => {
                  setMode(value as Mode);
                  setError(null);
                }}
                className="mt-5"
              >
                <TabsList className="h-11 w-full rounded-full border border-line bg-[#f6f8f6] p-1">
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
                <Button type="submit" className="h-11 rounded-full text-base" disabled={busy}>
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
