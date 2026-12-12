import type { EncryptedSnapshotPayload } from "@/types";

export type { EncryptedSnapshotPayload };

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (str: string): Uint8Array => {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
};

const compressBytes = async (plainBytes: Uint8Array): Promise<Uint8Array> => {
  if (typeof CompressionStream === "undefined") return plainBytes;
  const stream = new Blob([plainBytes as unknown as BlobPart]).stream().pipeThrough(
    new CompressionStream("gzip"),
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

const decompressBytes = async (bytes: Uint8Array): Promise<Uint8Array> => {
  if (typeof DecompressionStream === "undefined") return bytes;
  // Detect gzip magic bytes (0x1f, 0x8b)
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return bytes;
  }
  const stream = new Blob([bytes as unknown as BlobPart]).stream().pipeThrough(
    new DecompressionStream("gzip"),
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

const importAesKey = async (keyB64Url: string): Promise<CryptoKey> => {
  const raw = fromBase64Url(keyB64Url);
  return await crypto.subtle.importKey(
    "raw",
    raw as unknown as BufferSource,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
};

export const generateChatKey = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return toBase64Url(bytes);
};

export const encryptSnapshot = async <T>(
  data: T,
  keyB64Url: string,
): Promise<{ v: number; iv: string; ciphertext: string }> => {
  const key = await importAesKey(keyB64Url);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const jsonBytes = new TextEncoder().encode(JSON.stringify(data));
  const compressed = await compressBytes(jsonBytes);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as unknown as BufferSource },
    key,
    compressed as unknown as BufferSource,
  );
  return {
    v: 1,
    iv: toBase64Url(iv),
    ciphertext: toBase64Url(new Uint8Array(encrypted)),
  };
};

export const decryptSnapshot = async <T>(
  payload: { iv: string; ciphertext: string },
  keyB64Url: string,
): Promise<T> => {
  const key = await importAesKey(keyB64Url);
  const iv = fromBase64Url(payload.iv);
  const cipherBytes = fromBase64Url(payload.ciphertext);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv as unknown as BufferSource },
    key,
    cipherBytes as unknown as BufferSource,
  );
  const plainBytes = await decompressBytes(new Uint8Array(decrypted));
  const jsonText = new TextDecoder().decode(plainBytes);
  return JSON.parse(jsonText) as T;
};
