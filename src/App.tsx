import { useEffect } from 'react';
import {
  getSessionUser,
  subscribeAuthState,
  subscribeBoardRealtime,
} from './lib/api';
import { useStore } from './store/useStore';
import { useReminderScheduler } from './hooks/useReminderScheduler';
import { AuthScreen } from './components/AuthScreen';
import { BoardWorkspace } from './components/BoardWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ui/Toast';
import { CatRunnerIcon } from './components/ui/BauhausIllustrations';

export default function App() {
  const user = useStore((s) => s.user);
  const authChecked = useStore((s) => s.authChecked);
  const setUser = useStore((s) => s.setUser);
  const setAuthChecked = useStore((s) => s.setAuthChecked);
  const setOnline = useStore((s) => s.setOnline);
  const hydrateAndFetch = useStore((s) => s.hydrateAndFetch);
  const resetForLogout = useStore((s) => s.resetForLogout);
  const applyTaskRealtime = useStore((s) => s.applyTaskRealtime);
  const applyNoteRealtime = useStore((s) => s.applyNoteRealtime);
  const applyHabitRealtime = useStore((s) => s.applyHabitRealtime);
  const applyFocusSessionRealtime = useStore((s) => s.applyFocusSessionRealtime);
  const applyNotificationRealtime = useStore((s) => s.applyNotificationRealtime);

  useReminderScheduler();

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

  // Firebase Auth session bootstrap & subscription
  useEffect(() => {
    let mounted = true;
    void getSessionUser()
      .then((sessionUser) => {
        if (!mounted) return;
        setUser(sessionUser);
        setAuthChecked(true);
        if (sessionUser) {
          void hydrateAndFetch(sessionUser.id);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
        setAuthChecked(true);
      });

    const unsubscribeAuth = subscribeAuthState((nextUser) => {
      const prevUserId = useStore.getState().user?.id ?? null;
      const nextUserId = nextUser?.id ?? null;

      if (nextUserId && nextUserId !== prevUserId) {
        setUser(nextUser);
        void hydrateAndFetch(nextUserId);
      } else if (!nextUserId && prevUserId) {
        resetForLogout();
      }
    });

    return () => {
      mounted = false;
      unsubscribeAuth();
    };
  }, [hydrateAndFetch, resetForLogout, setAuthChecked, setUser]);

  // Realtime Firestore onSnapshot sync per authenticated user
  useEffect(() => {
    if (!user) return;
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
      {user ? <BoardWorkspace /> : <AuthScreen />}
      <ToastContainer />
    </ErrorBoundary>
  );
}
