import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'runtime';
}

const RUNTIME_CONFIG_KEY = 'kanso_supabase_config_v1';

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';
const listeners = new Set<() => void>();

export function validateSupabaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Supabase Project URL is required.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid URL (e.g. https://xyzcompany.supabase.co).');
  }
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('Supabase URL must start with https://.');
  }
  return parsed.origin;
}

export function validateSupabaseAnonKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    throw new Error('Supabase Anon Key is required.');
  }
  // Reject service_role JWTs if pasted accidentally into the browser client
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = JSON.parse(atob(base64)) as { role?: unknown };
      if (json.role === 'service_role') {
        throw new Error(
          'Use your public anon key, never your secret service_role key.'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('service_role')) {
        throw err;
      }
    }
  }
  return trimmed;
}

function readEnvConfig(): SupabaseConfig | null {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anonKey) return null;
  try {
    return {
      url: validateSupabaseUrl(url),
      anonKey: validateSupabaseAnonKey(anonKey),
      source: 'env',
    };
  } catch {
    return null;
  }
}

function readRuntimeConfig(): SupabaseConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
    if (!parsed.url || !parsed.anonKey) return null;
    return {
      url: validateSupabaseUrl(parsed.url),
      anonKey: validateSupabaseAnonKey(parsed.anonKey),
      source: 'runtime',
    };
  } catch {
    return null;
  }
}

export function getSupabaseConfig(): SupabaseConfig | null {
  return readEnvConfig() ?? readRuntimeConfig();
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function isEnvSupabaseConfigured(): boolean {
  return readEnvConfig() !== null;
}

function notifyConfigChange(): void {
  listeners.forEach((cb) => cb());
}

export function subscribeSupabaseConfig(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function saveRuntimeSupabaseConfig(
  rawUrl: string,
  rawAnonKey: string
): SupabaseConfig {
  const url = validateSupabaseUrl(rawUrl);
  const anonKey = validateSupabaseAnonKey(rawAnonKey);
  window.localStorage.setItem(
    RUNTIME_CONFIG_KEY,
    JSON.stringify({ url, anonKey })
  );
  cachedClient = null;
  cachedSignature = '';
  notifyConfigChange();
  return { url, anonKey, source: 'runtime' };
}

export function clearRuntimeSupabaseConfig(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(RUNTIME_CONFIG_KEY);
  }
  cachedClient = null;
  cachedSignature = '';
  notifyConfigChange();
}

export function getSupabase(): SupabaseClient {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error(
      'Supabase is not configured. Provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }

  const signature = `${cfg.url}|${cfg.anonKey}`;
  if (!cachedClient || cachedSignature !== signature) {
    cachedClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    cachedSignature = signature;
  }

  return cachedClient;
}
