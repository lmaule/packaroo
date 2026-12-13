import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "../db/tauri";

const NAME = "claude-api-key";

/** True when a secure store exists. Only the desktop app has one; the key is never kept in the browser. */
export const keyStoreAvailable = isTauri;

export async function getApiKey(): Promise<string | null> {
  if (!isTauri()) return null;
  return invoke<string | null>("secret_get", { name: NAME });
}

export async function saveApiKey(key: string): Promise<void> {
  await invoke("secret_set", { name: NAME, value: key.trim() });
}

export async function clearApiKey(): Promise<void> {
  await invoke("secret_delete", { name: NAME });
}

/** Shows only the end of a key, e.g. "sk-ant-…a1b2". */
export function maskKey(key: string): string {
  return key.length <= 8 ? "••••" : `sk-ant-…${key.slice(-4)}`;
}

export function looksLikeKey(key: string): boolean {
  return /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(key.trim());
}
