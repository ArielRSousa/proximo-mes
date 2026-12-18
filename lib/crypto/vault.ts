import { parseLedger, type Ledger } from "@/lib/plan";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const SESSION_DEK = "proximo-mes.dek.v1";

export type VaultRecord = {
  salt: string;
  wrapped_dek: string;
};

export type EncryptedPayload = {
  enc: true;
  v: 1;
  iv: string;
  ct: string;
};

function toB64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]!);
  return btoa(binary);
}

function fromB64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function asBuffer(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return bytes instanceof Uint8Array && bytes.buffer instanceof ArrayBuffer
    ? (bytes as Uint8Array<ArrayBuffer>)
    : new Uint8Array(bytes);
}

async function deriveKek(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: asBuffer(salt),
      iterations: 310_000,
      hash: "SHA-256",
    },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}

async function importDek(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", asBuffer(raw), { name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
}

export function isEncryptedPayload(value: unknown): value is EncryptedPayload {
  if (!value || typeof value !== "object") return false;
  const payload = value as EncryptedPayload;
  return (
    payload.enc === true &&
    payload.v === 1 &&
    typeof payload.iv === "string" &&
    typeof payload.ct === "string"
  );
}

export function isPlainLedgerPayload(value: unknown): boolean {
  return parseLedger(value) !== null;
}

export async function createVault(passphrase: string): Promise<{
  record: VaultRecord;
  dek: CryptoKey;
  recoveryKey: string;
}> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const rawDek = crypto.getRandomValues(new Uint8Array(32));
  const dek = await importDek(rawDek);
  const kek = await deriveKek(passphrase, salt);
  const wrapIv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey("raw", dek, kek, {
    name: "AES-GCM",
    iv: wrapIv,
  });
  return {
    record: {
      salt: toB64(salt),
      wrapped_dek: `${toB64(wrapIv)}.${toB64(wrapped)}`,
    },
    dek,
    recoveryKey: toB64(rawDek),
  };
}

export async function unlockVault(passphrase: string, record: VaultRecord): Promise<CryptoKey> {
  const salt = fromB64(record.salt);
  const [ivPart, ctPart] = record.wrapped_dek.split(".");
  if (!ivPart || !ctPart) throw new Error("Cofre inválido.");
  const kek = await deriveKek(passphrase, salt);
  return crypto.subtle.unwrapKey(
    "raw",
    asBuffer(fromB64(ctPart)),
    kek,
    { name: "AES-GCM", iv: asBuffer(fromB64(ivPart)) },
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

export async function unlockWithRecoveryKey(recoveryKey: string): Promise<CryptoKey> {
  return importDek(fromB64(recoveryKey.trim()));
}

export async function encryptLedger(ledger: Ledger, dek: CryptoKey): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    dek,
    encoder.encode(JSON.stringify(ledger)),
  );
  return { enc: true, v: 1, iv: toB64(iv), ct: toB64(ct) };
}

export async function decryptLedger(payload: EncryptedPayload, dek: CryptoKey): Promise<Ledger> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: asBuffer(fromB64(payload.iv)) },
    dek,
    asBuffer(fromB64(payload.ct)),
  );
  const ledger = parseLedger(JSON.parse(decoder.decode(plain)));
  if (!ledger) throw new Error("Dados descriptografados inválidos.");
  return ledger;
}

export async function rememberDek(dek: CryptoKey): Promise<void> {
  const raw = await crypto.subtle.exportKey("raw", dek);
  sessionStorage.setItem(SESSION_DEK, toB64(raw));
}

export async function recallDek(): Promise<CryptoKey | null> {
  try {
    const raw = sessionStorage.getItem(SESSION_DEK);
    if (!raw) return null;
    return importDek(fromB64(raw));
  } catch {
    return null;
  }
}

export function forgetDek(): void {
  try {
    sessionStorage.removeItem(SESSION_DEK);
  } catch {}
}
