import { useState } from 'react';
import { motion } from 'motion/react';
import { signInWithGoogle } from '../lib/api';
import { useStore } from '../store/useStore';
import { CatCompanion } from './CatCompanion';
import {
  CatJumpIcon,
  CatRestIcon,
  CatRunnerIcon,
  PaletteStrip,
} from './ui/BauhausIllustrations';

export function AuthScreen() {
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const setUser = useStore((s) => s.setUser);
  const hydrateAndFetch = useStore((s) => s.hydrateAndFetch);

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setSubmitting(true);
    try {
      const user = await signInWithGoogle();
      setUser(user);
      void hydrateAndFetch(user.id);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Google sign-in failed. Please try again.';
      setFormError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#111111] px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-col gap-6 border-b border-[#BEB8AD] pb-8 md:flex-row md:items-start md:justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              かんそ・ボード
            </h1>
            <p className="mt-1 font-mono-label text-xs tracking-[0.28em] text-[#333333] uppercase">
              CONCEPT DESIGN · TASKS &amp; NOTES
            </p>
            <p className="mt-4 text-sm text-[#333333]">
              Quiet focus for daily work. Every item stays scoped to your account.
            </p>
          </div>
          <div>
            <p className="font-mono-label text-[11px] tracking-[0.2em] text-[#777777] uppercase">
              SYSTEM
            </p>
            <ul className="mt-2.5 space-y-1 text-xs text-[#333333]">
              <li>· Optimistic tasks with 5-second undo.</li>
              <li>· Polaroid lined notes with 800ms autosave.</li>
              <li>· In-tab reminders and realtime multi-tab sync.</li>
            </ul>
          </div>
        </header>

        <motion.main
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="relative mt-11 rounded-[26px] border-2 border-[#111111] bg-[#F6F4EE] p-4 sm:p-8 device-frame-shadow"
        >
          <CatCompanion />
          <div className="bg-bauhaus-grid grid gap-8 border border-[#BEB8AD] p-5 sm:p-8 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="font-mono-label text-[11px] tracking-[0.2em] text-[#777777] uppercase">
                  WORKSPACE ACCESS
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-[#111111] text-balance">
                  Sign in with your Google account
                </h2>
                <p className="mt-2 text-sm text-[#333333] leading-relaxed">
                  Powered by Firebase Authentication and Firestore security rules. All tasks, Polaroid notes, and notifications stay strictly private to your user ID.
                </p>
              </div>

              <div className="mt-8 grid grid-cols-3 gap-3 border-t border-[#BEB8AD] pt-5">
                <div className="flex flex-col items-center gap-1 text-center">
                  <CatRunnerIcon className="h-9 w-11" />
                  <span className="font-mono-label text-[10px] tracking-[0.14em] text-[#777777] uppercase">
                    PLAN
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1 border-x border-[#E6E1D7] text-center">
                  <CatJumpIcon className="h-9 w-11" />
                  <span className="font-mono-label text-[10px] tracking-[0.14em] text-[#777777] uppercase">
                    NOTE
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1 text-center">
                  <CatRestIcon className="h-9 w-11" />
                  <span className="font-mono-label text-[10px] tracking-[0.14em] text-[#777777] uppercase">
                    DONE
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-center border border-[#BEB8AD] bg-[#F6F4EE] p-5 sm:p-7 lg:col-span-6">
              <p className="font-mono-label text-[11px] tracking-[0.18em] text-[#777777] uppercase">
                AUTHENTICATION
              </p>
              <p className="mt-2 text-sm text-[#333333] leading-relaxed">
                Continue with Google to open your synced board across tabs and devices.
              </p>

              {formError ? (
                <p
                  role="alert"
                  className="mt-4 border border-[#111111] bg-[#E6E1D7] px-3 py-2 text-xs text-[#111111]"
                >
                  {formError}
                </p>
              ) : null}

              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={submitting}
                className="mt-6 flex w-full items-center justify-center gap-3 border border-[#111111] bg-[#111111] px-4 py-3 font-mono-label text-xs uppercase tracking-[0.18em] text-[#F6F4EE] transition-colors hover:bg-[#333333] disabled:opacity-50 cursor-pointer"
              >
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>
                  {submitting ? 'Connecting...' : 'Continue with Google'}
                </span>
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E6E1D7] pt-5">
            <div className="flex flex-wrap items-center gap-2">
              {['Simple', 'Bauhaus', 'Lined', 'Realtime', 'Private'].map((kw) => (
                <span
                  key={kw}
                  className="rounded-full border border-[#BEB8AD] px-3 py-0.5 text-[11px] text-[#333333]"
                >
                  {kw}
                </span>
              ))}
            </div>
            <PaletteStrip />
          </div>
        </motion.main>
      </div>
    </div>
  );
}
