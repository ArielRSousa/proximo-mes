"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Planner } from "@/components/planner";
import {
  createVault,
  decryptLedger,
  encryptLedger,
  forgetDek,
  isEncryptedPayload,
  isPlainLedgerPayload,
  rememberDek,
  recallDek,
  unlockVault,
  unlockWithRecoveryKey,
  type EncryptedPayload,
  type VaultRecord,
} from "@/lib/crypto/vault";
import { parseLedger, seedLedger, type Ledger } from "@/lib/plan";
import { createClient } from "@/lib/supabase/client";
import type { SimpleDate } from "@/lib/cards";

type Mode = "loading" | "setup" | "unlock" | "recovery" | "ready";

export function VaultGate({
  userId,
  email,
  initialToday,
  vault,
  sealed,
}: {
  userId: string;
  email: string;
  initialToday: SimpleDate;
  vault: VaultRecord | null;
  sealed: unknown;
}) {
  const formId = useId();
  const [mode, setMode] = useState<Mode>("loading");
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [dek, setDek] = useState<CryptoKey | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function openWithDek(key: CryptoKey, payload: unknown): Promise<Ledger> {
      if (payload == null) return seedLedger();
      if (isEncryptedPayload(payload)) return decryptLedger(payload, key);
      if (isPlainLedgerPayload(payload)) {
        const plain = parseLedger(payload)!;
        const encrypted = await encryptLedger(plain, key);
        const supabase = createClient();
        await supabase
          .from("ledgers")
          .upsert({ user_id: userId, data: encrypted, updated_at: new Date().toISOString() });
        return plain;
      }
      throw new Error("Não reconheci os dados salvos.");
    }
    (async () => {
      const remembered = await recallDek();
      if (cancelled) return;
      if (remembered) {
        try {
          const opened = await openWithDek(remembered, sealed);
          if (cancelled) return;
          setDek(remembered);
          setLedger(opened);
          setMode("ready");
          return;
        } catch {
          forgetDek();
        }
      }
      setMode(vault ? "unlock" : "setup");
    })();
    return () => {
      cancelled = true;
    };
  }, [sealed, userId, vault]);

  async function openWithDek(key: CryptoKey, payload: unknown): Promise<Ledger> {
    if (payload == null) return seedLedger();
    if (isEncryptedPayload(payload)) return decryptLedger(payload, key);
    if (isPlainLedgerPayload(payload)) {
      const plain = parseLedger(payload)!;
      const encrypted = await encryptLedger(plain, key);
      const supabase = createClient();
      await supabase
        .from("ledgers")
        .upsert({ user_id: userId, data: encrypted, updated_at: new Date().toISOString() });
      return plain;
    }
    throw new Error("Não reconheci os dados salvos.");
  }

  async function finish(key: CryptoKey, nextLedger: Ledger, shownRecovery?: string) {
    await rememberDek(key);
    setDek(key);
    setLedger(nextLedger);
    if (shownRecovery) {
      setRecoveryKey(shownRecovery);
      setMode("ready");
      return;
    }
    setMode("ready");
  }

  async function setup(event: FormEvent) {
    event.preventDefault();
    if (passphrase.length < 8) {
      setError("A senha de criptografia precisa de pelo menos 8 caracteres.");
      return;
    }
    if (passphrase !== confirm) {
      setError("As duas senhas não são iguais.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { record, dek: key, recoveryKey: recovery } = await createVault(passphrase);
      const supabase = createClient();
      const { error: vaultError } = await supabase.from("vault_keys").upsert({
        user_id: userId,
        salt: record.salt,
        wrapped_dek: record.wrapped_dek,
      });
      if (vaultError) throw vaultError;
      const opened = await openWithDek(key, sealed);
      const encrypted = await encryptLedger(opened, key);
      await supabase
        .from("ledgers")
        .upsert({ user_id: userId, data: encrypted, updated_at: new Date().toISOString() });
      setRecoveryKey(recovery);
      await finish(key, opened, recovery);
    } catch {
      setError("Não deu pra criar o cofre agora. Tenta de novo.");
    } finally {
      setBusy(false);
    }
  }

  async function unlock(event: FormEvent) {
    event.preventDefault();
    if (!vault) return;
    setBusy(true);
    setError(null);
    try {
      const key = await unlockVault(passphrase, vault);
      const opened = await openWithDek(key, sealed);
      await finish(key, opened);
    } catch {
      setError("Senha de criptografia não confere.");
    } finally {
      setBusy(false);
    }
  }

  async function recover(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const key = await unlockWithRecoveryKey(recoveryInput);
      const opened = await openWithDek(key, sealed);
      await finish(key, opened);
    } catch {
      setError("Chave de recuperação inválida ou dados incompatíveis.");
    } finally {
      setBusy(false);
    }
  }

  if (mode === "loading" || (mode === "ready" && (!dek || !ledger))) {
    return <div className="min-h-screen bg-paper" />;
  }

  if (mode === "ready" && dek && ledger) {
    return (
      <>
        {recoveryKey ? (
          <RecoveryBanner
            recoveryKey={recoveryKey}
            onDismiss={() => setRecoveryKey(null)}
          />
        ) : null}
        <Planner
          initialToday={initialToday}
          initialLedger={ledger}
          userId={userId}
          email={email}
          dek={dek}
        />
      </>
    );
  }

  return (
    <main className="relative min-h-screen bg-paper px-4 py-10 text-ink">
      <div className="absolute right-4 top-4 sm:right-8 sm:top-8">
        <ThemeToggle />
      </div>
      <div className="mx-auto w-full max-w-md rounded-[28px] border border-line bg-surface p-6 shadow-sm">
        <div className="grid size-12 place-items-center rounded-2xl bg-mint text-forest">
          {mode === "setup" ? <ShieldCheck className="size-5" aria-hidden /> : <KeyRound className="size-5" aria-hidden />}
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">
          {mode === "setup"
            ? "Protege teus números"
            : mode === "recovery"
              ? "Recuperar cofre"
              : "Desbloquear cofre"}
        </h1>
        <p className="mt-2 text-sm text-mist">
          {mode === "setup"
            ? "Cria uma senha de criptografia. Os valores são cifrados no teu aparelho com AES-GCM antes de ir pro banco. Nem o servidor consegue ler."
            : mode === "recovery"
              ? "Cola a chave de recuperação que tu guardou quando criou o cofre."
              : "Essa senha é diferente do login. Só ela abre os números neste aparelho."}
        </p>

        {mode === "setup" ? (
          <form onSubmit={setup} className="mt-5 grid gap-3">
            <PassField
              id={`${formId}-pass`}
              label="Senha de criptografia"
              value={passphrase}
              show={show}
              onShow={setShow}
              onChange={setPassphrase}
              autoComplete="new-password"
            />
            <PassField
              id={`${formId}-confirm`}
              label="Repete a senha"
              value={confirm}
              show={show}
              onShow={setShow}
              onChange={setConfirm}
              autoComplete="new-password"
            />
            {error ? (
              <p role="alert" className="text-sm text-clay">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-11 rounded-full" disabled={busy}>
              {busy ? "Criando cofre…" : "Criar cofre"}
            </Button>
          </form>
        ) : null}

        {mode === "unlock" ? (
          <form onSubmit={unlock} className="mt-5 grid gap-3">
            <PassField
              id={`${formId}-unlock`}
              label="Senha de criptografia"
              value={passphrase}
              show={show}
              onShow={setShow}
              onChange={setPassphrase}
              autoComplete="current-password"
            />
            {error ? (
              <p role="alert" className="text-sm text-clay">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-11 rounded-full" disabled={busy}>
              {busy ? "Abrindo…" : "Desbloquear"}
            </Button>
            <button
              type="button"
              className="text-sm font-medium text-forest underline-offset-2 hover:underline"
              onClick={() => {
                setError(null);
                setMode("recovery");
              }}
            >
              Usar chave de recuperação
            </button>
          </form>
        ) : null}

        {mode === "recovery" ? (
          <form onSubmit={recover} className="mt-5 grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor={`${formId}-recovery`}>Chave de recuperação</Label>
              <Input
                id={`${formId}-recovery`}
                value={recoveryInput}
                autoComplete="off"
                className="h-11 rounded-xl font-mono text-sm"
                onChange={(event) => setRecoveryInput(event.target.value)}
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-clay">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="h-11 rounded-full" disabled={busy}>
              {busy ? "Abrindo…" : "Recuperar"}
            </Button>
            <button
              type="button"
              className="text-sm font-medium text-forest underline-offset-2 hover:underline"
              onClick={() => {
                setError(null);
                setMode("unlock");
              }}
            >
              Voltar pra senha
            </button>
          </form>
        ) : null}
      </div>
    </main>
  );
}

function PassField({
  id,
  label,
  value,
  show,
  onShow,
  onChange,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  show: boolean;
  onShow: (value: boolean) => void;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          autoComplete={autoComplete}
          className="h-11 rounded-xl pr-12"
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          aria-label={show ? "Esconder" : "Mostrar"}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-mist hover:text-ink"
          onClick={() => onShow(!show)}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

function RecoveryBanner({ recoveryKey, onDismiss }: { recoveryKey: string; onDismiss: () => void }) {
  return (
    <div className="border-b border-amber/40 bg-warn px-4 py-3 text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold">Guarda esta chave de recuperação</p>
          <p className="text-sm text-mist">
            Se esquecer a senha de criptografia, só com ela recupera os números. Não fica no servidor.
          </p>
          <p className="mt-1 break-all font-mono text-xs sm:text-sm">{recoveryKey}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-full bg-surface"
            onClick={() => void navigator.clipboard.writeText(recoveryKey)}
          >
            Copiar
          </Button>
          <Button type="button" className="h-10 rounded-full" onClick={onDismiss}>
            Já guardei
          </Button>
        </div>
      </div>
    </div>
  );
}

export type { EncryptedPayload };
