import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Database, X } from 'lucide-react';
import { motion } from 'motion/react';
import schemaSql from '../../supabase/schema.sql?raw';
import {
  clearRuntimeSupabaseConfig,
  getSupabaseConfig,
  isEnvSupabaseConfigured,
  saveRuntimeSupabaseConfig,
} from '../lib/supabase';

interface ConnectSupabaseModalProps {
  open: boolean;
  onClose: () => void;
  onConnected: () => void;
}

export function ConnectSupabaseModal({
  open,
  onClose,
  onConnected,
}: ConnectSupabaseModalProps) {
  const existingConfig = getSupabaseConfig();
  const envConfigured = isEnvSupabaseConfigured();

  const [url, setUrl] = useState(existingConfig?.url ?? '');
  const [anonKey, setAnonKey] = useState(existingConfig?.anonKey ?? '');
  const [error, setError] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState(false);

  useEffect(() => {
    if (!open) return;
    const cfg = getSupabaseConfig();
    setUrl(cfg?.url ?? '');
    setAnonKey(cfg?.anonKey ?? '');
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      saveRuntimeSupabaseConfig(url, anonKey);
      onConnected();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not validate Supabase credentials.'
      );
    }
  };

  const handleDisconnect = () => {
    clearRuntimeSupabaseConfig();
    setUrl('');
    setAnonKey('');
    onClose();
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2200);
    } catch {
      setError('Clipboard access was blocked. Copy from supabase/schema.sql.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="supabase-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xl border-2 border-[#111111] bg-[#F6F4EE] p-5 sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-[#BEB8AD] pb-3">
          <div>
            <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
              CLOUD SYNC
            </p>
            <h2
              id="supabase-modal-title"
              className="font-display text-xl font-bold text-[#111111]"
            >
              Connect Supabase
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Supabase settings"
            className="border border-[#BEB8AD] p-1.5 text-[#333333] transition-colors hover:border-[#111111] hover:text-[#111111] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 border border-[#BEB8AD] bg-[#E6E1D7]/45 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono-label text-[10px] tracking-[0.16em] text-[#111111] uppercase">
              <Database className="h-3.5 w-3.5" />
              <span>1. Run SQL Schema &amp; Enable Anonymous Sign-Ins</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopySql()}
              className="inline-flex items-center gap-1.5 border border-[#111111] bg-[#F6F4EE] px-2.5 py-1 font-mono-label text-[10px] uppercase tracking-[0.12em] text-[#111111] transition-colors hover:bg-[#111111] hover:text-[#F6F4EE] cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedSql ? (
                <>
                  <Check className="h-3 w-3" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy SQL</span>
                </>
              )}
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#333333]">
            Run the schema in your Supabase SQL Editor, then enable{' '}
            <strong>Anonymous Sign-Ins</strong> under Authentication → Providers
            so data syncs automatically with zero login screen.
          </p>
        </div>

        {envConfigured ? (
          <div className="mt-4 border border-[#BEB8AD] bg-[#F6F4EE] p-4 text-xs text-[#333333]">
            Connected via environment variables (
            <code className="font-dm-mono">VITE_SUPABASE_URL</code>).
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="modal-supabase-url"
                className="block font-mono-label text-[11px] tracking-[0.14em] text-[#333333] uppercase"
              >
                Supabase Project URL *
              </label>
              <input
                id="modal-supabase-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://your-project-ref.supabase.co"
                className="mt-1 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 font-dm-mono text-xs text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="modal-supabase-anon"
                className="block font-mono-label text-[11px] tracking-[0.14em] text-[#333333] uppercase"
              >
                Supabase Anon Key (Public) *
              </label>
              <textarea
                id="modal-supabase-anon"
                rows={3}
                required
                value={anonKey}
                onChange={(e) => setAnonKey(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                className="mt-1 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 font-dm-mono text-xs text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none"
              />
            </div>

            {error ? (
              <p
                role="alert"
                className="border border-[#111111] bg-[#E6E1D7] px-3 py-2 text-xs text-[#111111]"
              >
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E1D7] pt-4">
              {existingConfig?.source === 'runtime' ? (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#333333] hover:border-[#111111] hover:text-[#111111] cursor-pointer"
                >
                  Disconnect
                </button>
              ) : (
                <span className="text-[11px] text-[#777777]">
                  Works locally even before connecting.
                </span>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="border border-[#BEB8AD] bg-[#F6F4EE] px-4 py-2 font-mono-label text-xs uppercase tracking-[0.14em] text-[#333333] hover:border-[#111111] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="border border-[#111111] bg-[#111111] px-5 py-2 font-mono-label text-xs uppercase tracking-[0.14em] text-[#F6F4EE] hover:bg-[#333333] cursor-pointer"
                >
                  Save &amp; Connect
                </button>
              </div>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
