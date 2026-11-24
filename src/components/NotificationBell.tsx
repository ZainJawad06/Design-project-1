import { useEffect, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Bell, CheckCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../store/useStore';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

  const panelRef = useRef<HTMLDivElement>(null);
  const notificationsMap = useStore((s) => s.notifications);
  const markRead = useStore((s) => s.markNotificationRead);
  const markAllRead = useStore((s) => s.markAllNotificationsRead);

  const notifications = Object.values(notificationsMap).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const handleRequestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
    } catch {
      // Ignore permission rejection
    }
  };

  return (
    <div ref={panelRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative inline-flex items-center gap-2 border border-[#333333] bg-[#F6F4EE] px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#111111] transition-colors hover:bg-[#E6E1D7] cursor-pointer whitespace-nowrap shrink-0"
      >
        <Bell className="h-3.5 w-3.5" />
        <span>Alerts</span>
        {unreadCount > 0 ? (
          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#111111] px-1 font-dm-mono text-[10px] text-[#F6F4EE] tabular-nums">
            {unreadCount}
          </span>
        ) : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-label="Notifications panel"
            className="absolute right-0 z-40 mt-2 w-80 max-w-[90vw] border border-[#111111] bg-[#F6F4EE] p-3"
          >
            <div className="flex items-center justify-between border-b border-[#E6E1D7] pb-2">
              <span className="font-mono-label text-[11px] tracking-[0.18em] text-[#111111] uppercase">
                IN-APP ALERTS
              </span>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="inline-flex items-center gap-1 text-[11px] text-[#333333] underline-offset-2 hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3 w-3" />
                  <span>Mark all read</span>
                </button>
              ) : null}
            </div>

            <div className="mt-2 border-b border-[#E6E1D7] pb-2.5">
              <p className="text-[11px] leading-relaxed text-[#777777]">
                Reminders fire while this app tab is open.
              </p>
              {permission === 'default' ? (
                <button
                  type="button"
                  onClick={() => void handleRequestPermission()}
                  className="mt-2 w-full border border-[#333333] bg-[#E6E1D7] px-2.5 py-1.5 font-mono-label text-[10px] uppercase tracking-[0.14em] text-[#111111] transition-colors hover:bg-[#BEB8AD] cursor-pointer"
                >
                  Enable browser notifications
                </button>
              ) : permission === 'granted' ? (
                <p className="mt-1 font-dm-mono text-[10px] text-[#333333]">
                  Browser notifications: enabled
                </p>
              ) : permission === 'denied' ? (
                <p className="mt-1 font-dm-mono text-[10px] text-[#777777]">
                  Browser notifications blocked in browser settings.
                </p>
              ) : null}
            </div>

            <div className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#777777]">
                  No notifications yet.
                </p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void markRead(n.id)}
                    className={`w-full border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      n.read
                        ? 'border-[#E6E1D7] bg-[#F6F4EE] text-[#777777]'
                        : 'border-[#333333] bg-[#E6E1D7] text-[#111111]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-label text-[10px] uppercase tracking-[0.14em]">
                        {n.type}
                      </span>
                      <span className="font-dm-mono text-[10px] tabular-nums">
                        {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-snug">{n.message}</p>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
