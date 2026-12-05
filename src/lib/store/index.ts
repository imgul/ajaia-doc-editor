import { LocalFileDocumentStore } from "./memory-store";
import { SupabaseDocumentStore } from "./supabase-store";
import type { DocumentStore } from "./types";

declare global {
  // eslint-disable-next-line no-var
  var __ajaiaDocumentStore: DocumentStore | undefined;
}

export function getDocumentStore(): DocumentStore {
  if (globalThis.__ajaiaDocumentStore) {
    return globalThis.__ajaiaDocumentStore;
  }

  const forceLocal = process.env.DATA_BACKEND === "local";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!forceLocal && supabaseUrl && serviceRoleKey) {
    globalThis.__ajaiaDocumentStore = new SupabaseDocumentStore(
      supabaseUrl,
      serviceRoleKey
    );
    return globalThis.__ajaiaDocumentStore;
  }

  globalThis.__ajaiaDocumentStore = new LocalFileDocumentStore();
  return globalThis.__ajaiaDocumentStore;
}

export { StoreError } from "./types";
export type { DocumentStore } from "./types";
