"use client";

import { useEffect, useRef, useState } from "react";

import { encryptLedger } from "@/lib/crypto/vault";
import type { Ledger } from "@/lib/plan";
import { createClient } from "@/lib/supabase/client";

export type SaveStatus = "saved" | "saving" | "error";

const SAVE_DELAY_MS = 500;

export function useLedger(initial: Ledger, userId: string, dek: CryptoKey) {
  const [ledger, setLedger] = useState(initial);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [supabase] = useState(createClient);
  const latest = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const snapshot = latest.current;
    try {
      const sealed = await encryptLedger(snapshot, dek);
      const { error } = await supabase
        .from("ledgers")
        .upsert({ user_id: userId, data: sealed, updated_at: new Date().toISOString() });
      if (latest.current !== snapshot) return;
      setStatus(error ? "error" : "saved");
    } catch {
      if (latest.current !== snapshot) return;
      setStatus("error");
    }
  }

  function update(updater: (ledger: Ledger) => Ledger) {
    const next = updater(latest.current);
    latest.current = next;
    setLedger(next);
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }

  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });

  useEffect(() => {
    function onHide() {
      if (document.visibilityState === "hidden" && timer.current) void flushRef.current();
    }
    function onLeave(event: BeforeUnloadEvent) {
      if (timer.current) {
        void flushRef.current();
        event.preventDefault();
      }
    }
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, []);

  return { ledger, update, status, retry: () => void flush() };
}
