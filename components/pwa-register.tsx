"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, X } from "lucide-react";

import { Button } from "@/components/ui/button";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "proximo-mes.pwa-dismiss";

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function wasDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function subscribe() {
  return () => {};
}

function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

export function PwaRegister() {
  const hydrated = useHydrated();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch(() => {});

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!hydrated || isStandalone() || dismissed || wasDismissed()) return null;

  const showIosTip = isIos() && !deferred;
  if (!deferred && !showIosTip) return null;

  function dismiss() {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setDismissed(true);
    setDeferred(null);
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    dismiss();
  }

  return (
    <div className="fixed inset-x-0 bottom-[4.75rem] z-50 px-3 sm:bottom-4 sm:px-4">
      <div className="mx-auto flex max-w-lg items-start gap-3 rounded-[22px] border border-line bg-surface p-3 shadow-[0_12px_40px_rgba(23,48,40,0.12)] sm:items-center">
        <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-mint text-forest">
          <Download className="size-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">Instalar o Próximo Mês</p>
          <p className="mt-0.5 text-xs text-mist sm:text-sm">
            {deferred
              ? "Abre na tela inicial, igual app. Rápido e offline pra o essencial."
              : "No iPhone: Compartilhar → Adicionar à Tela de Início."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {deferred ? (
            <Button type="button" className="h-9 rounded-full px-3 text-sm" onClick={() => void install()}>
              Instalar
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Fechar"
            className="size-9 text-mist"
            onClick={dismiss}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
