import { loadLedger, saveLedger, seedLedger, type Ledger } from "@/lib/plan";

type Snapshot = {
  ledger: Ledger;
  saveFailed: boolean;
};

const listeners = new Set<() => void>();
let loaded = false;
let snapshot: Snapshot = { ledger: seedLedger(), saveFailed: false };
const serverSnapshot: Snapshot = snapshot;

function emit() {
  listeners.forEach((listener) => listener());
}

function loadOnce() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const stored = loadLedger();
  if (stored) {
    snapshot = { ledger: stored, saveFailed: false };
    return;
  }
  const saved = saveLedger(snapshot.ledger);
  if (!saved) snapshot = { ledger: snapshot.ledger, saveFailed: true };
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot() {
  loadOnce();
  return snapshot;
}

export function getServerSnapshot() {
  return serverSnapshot;
}

export function updateLedger(updater: (ledger: Ledger) => Ledger) {
  loadOnce();
  const ledger = updater(snapshot.ledger);
  const saved = saveLedger(ledger);
  snapshot = { ledger, saveFailed: !saved };
  emit();
}
