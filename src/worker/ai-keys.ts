const SECRET_BYTES = 32;
const IV_BYTES = 12;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
  try {
    return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

export function newSecret(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));
}

export async function secretKey(secret: string | undefined): Promise<CryptoKey | null> {
  const raw = fromBase64((secret ?? '').trim());
  if (raw === null || raw.length !== SECRET_BYTES) return null;
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

const boundTo = (accountId: number): Uint8Array<ArrayBuffer> => Uint8Array.from(new TextEncoder().encode(`ai-key:${accountId}`));

export async function sealKey(secret: CryptoKey, accountId: number, value: string): Promise<{ cipher: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: boundTo(accountId) }, secret, new TextEncoder().encode(value));
  return { cipher: toBase64(new Uint8Array(sealed)), iv: toBase64(iv) };
}

export async function openKey(secret: CryptoKey, accountId: number, cipher: string, iv: string): Promise<string | null> {
  const sealed = fromBase64(cipher);
  const vector = fromBase64(iv);
  if (sealed === null || vector === null || vector.length !== IV_BYTES) return null;
  try {
    const opened = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: vector, additionalData: boundTo(accountId) }, secret, sealed);
    return new TextDecoder().decode(opened);
  } catch {
    return null;
  }
}
