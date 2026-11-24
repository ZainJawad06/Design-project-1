import { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';

export function useReminderScheduler(): void {
  const user = useStore((s) => s.user);
  const processingRemindersRef = useRef<Set<string>>(new Set());
  const notifiedOverdueRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!user) {
      processingRemindersRef.current.clear();
      notifiedOverdueRef.current.clear();
      return;
    }

    const checkSchedule = async () => {
      const state = useStore.getState();
      if (!state.user) return;
      const nowMs = Date.now();
      const tasks = Object.values(state.tasks);
      const existingNotifications = Object.values(state.notifications);

      for (const task of tasks) {
        if (task.completed) continue;

        // 1. Scheduled reminders
        if (
          task.remind_at &&
          !task.reminded_at &&
          !processingRemindersRef.current.has(task.id) &&
          new Date(task.remind_at).getTime() <= nowMs
        ) {
          processingRemindersRef.current.add(task.id);
          const nowIso = new Date().toISOString();
          try {
            const ok = await state.updateTask(
              task.id,
              { reminded_at: nowIso },
              { silent: true }
            );
            if (ok) {
              await state.createNotification(
                'reminder',
                `Reminder: ${task.title}`,
                task.id
              );
              state.addToast('reminder', 'Task reminder', {
                detail: task.title,
                durationMs: 6000,
              });
              if (
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  new Notification('Kanso Board Reminder', {
                    body: task.title,
                  });
                } catch {
                  // Ignore browser notification errors cleanly
                }
              }
            }
          } finally {
            processingRemindersRef.current.delete(task.id);
          }
        }

        // 2. Overdue task alert (once per task)
        if (
          task.due_at &&
          new Date(task.due_at).getTime() < nowMs &&
          !notifiedOverdueRef.current.has(task.id)
        ) {
          const alreadyHasOverdueNotif = existingNotifications.some(
            (n) => n.type === 'overdue' && n.task_id === task.id
          );
          notifiedOverdueRef.current.add(task.id);
          if (!alreadyHasOverdueNotif) {
            await state.createNotification(
              'overdue',
              `Overdue: ${task.title}`,
              task.id
            );
            state.addToast('info', 'Task overdue', {
              detail: task.title,
            });
          }
        }
      }
    };

    void checkSchedule();

    const intervalId = window.setInterval(() => {
      void checkSchedule();
    }, 30_000);

    const handleFocusOrVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkSchedule();
      }
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [user]);
}
