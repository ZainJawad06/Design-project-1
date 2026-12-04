import { useEffect, useState } from 'react';
import {
  ensureWorkspaceUser,
  isRemoteUser,
  LOCAL_WORKSPACE_ID,
  subscribeAuthState,
  subscribeBoardRealtime,
} from './lib/api';
import {
  isSupabaseConfigured,
  subscribeSupabaseConfig,
} from './lib/supabase';
import { useStore } from './store/useStore';
import { useReminderScheduler } from './hooks/useReminderScheduler';
import { BoardWorkspace } from './components/BoardWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ui/Toast';
import { CatRunnerIcon } from './components/ui/BauhausIllustrations';

export default function App() {
  const [supabaseReady, setSupabaseReady] = useState<boolean>(() =>
    isSupabaseConfigured()
  );

  const user = useStore((s) => s.user);
  const authChecked = useStore((s) => s.authChecked);
  const setUser = useStore((s) => s.setUser);
  const setAuthChecked = useStore((s) => s.setAuthChecked);
  const setOnline = useStore((s) => s.setOnline);
  const addToast = useStore((s) => s.addToast);
  const hydrateAndFetch = useStore((s) => s.hydrateAndFetch);
  const applyTaskRealtime = useStore((s) => s.applyTaskRealtime);
  const applyNoteRealtime = useStore((s) => s.applyNoteRealtime);
  const applyHabitRealtime = useStore((s) => s.applyHabitRealtime);
  const applyFocusSessionRealtime = useStore((s) => s.applyFocusSessionRealtime);
  const applyNotificationRealtime = useStore((s) => s.applyNotificationRealtime);

  useReminderScheduler();

  // Listen for runtime Supabase configuration changes
  useEffect(() => {
    return subscribeSupabaseConfig(() => {
      setSupabaseReady(isSupabaseConfigured());
    });
  }, []);

  // Online / Offline listeners
  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOnline]);

  // Bootstrap workspace immediately (no login page) using anonymous Supabase session or local storage
  useEffect(() => {
    let mounted = true;
    void ensureWorkspaceUser()
      .then(({ user: workspaceUser, warning }) => {
        if (!mounted) return;
        setUser(workspaceUser);
        setAuthChecked(true);
        void hydrateAndFetch(workspaceUser.id);
        if (warning) {
          addToast('info', 'Running locally until Supabase anonymous auth is enabled', {
            detail: warning,
            durationMs: 6500,
          });
        }
      })
      .catch(() => {
        if (!mounted) return;
        const fallback = { id: LOCAL_WORKSPACE_ID, email: null, isLocal: true };
        setUser(fallback);
        setAuthChecked(true);
        void hydrateAndFetch(fallback.id);
      });

    const unsubscribeAuth = subscribeAuthState((nextUser) => {
      if (!nextUser) return;
      const prevUserId = useStore.getState().user?.id ?? null;
      if (nextUser.id !== prevUserId) {
        setUser(nextUser);
        void hydrateAndFetch(nextUser.id);
      }
    });

    return () => {
      mounted = false;
      unsubscribeAuth();
    };
  }, [supabaseReady, addToast, hydrateAndFetch, setAuthChecked, setUser]);

  // Realtime Supabase postgres_changes sync when connected with an active session
  useEffect(() => {
    if (!isRemoteUser(user) || !user) return;
    const unsubscribeRealtime = subscribeBoardRealtime(user.id, {
      onTask: applyTaskRealtime,
      onNote: applyNoteRealtime,
      onHabit: applyHabitRealtime,
      onFocusSession: applyFocusSessionRealtime,
      onNotification: applyNotificationRealtime,
    });
    return () => {
      unsubscribeRealtime();
    };
  }, [
    user,
    applyTaskRealtime,
    applyNoteRealtime,
    applyHabitRealtime,
    applyFocusSessionRealtime,
    applyNotificationRealtime,
  ]);

  if (!authChecked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F4EE] text-[#111111]">
        <CatRunnerIcon className="h-12 w-14" />
        <p className="mt-3 font-mono-label text-xs tracking-[0.24em] text-[#333333] uppercase">
          INITIALIZING BOARD...
        </p>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <BoardWorkspace />
      <ToastContainer />
    </ErrorBoundary>
  );
}
