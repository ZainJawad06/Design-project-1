import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useStore } from '../../store/useStore';

export function ToastContainer() {
  const toasts = useStore((s) => s.toasts);
  const dismissToast = useStore((s) => s.dismissToast);

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2 px-2 sm:px-0"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const isError = toast.kind === 'error';
          const isReminder = toast.kind === 'reminder';
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              className={`pointer-events-auto flex items-start justify-between gap-3 border px-3.5 py-2.5 ${
                isError
                  ? 'border-[#111111] bg-[#111111] text-[#F6F4EE]'
                  : isReminder
                  ? 'border-[#111111] bg-[#E6E1D7] text-[#111111]'
                  : 'border-[#333333] bg-[#F6F4EE] text-[#111111]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-mono-label text-[11px] uppercase tracking-[0.14em]">
                  {toast.kind === 'error'
                    ? 'SYNC ERROR'
                    : toast.kind === 'reminder'
                    ? 'REMINDER'
                    : toast.kind === 'undo'
                    ? 'DELETED'
                    : 'NOTICE'}
                </p>
                <p className="mt-0.5 text-sm font-medium leading-snug">
                  {toast.message}
                </p>
                {toast.detail ? (
                  <p
                    className={`mt-0.5 truncate text-xs ${
                      isError ? 'text-[#BEB8AD]' : 'text-[#777777]'
                    }`}
                  >
                    {toast.detail}
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {toast.actionLabel && toast.onAction ? (
                  <button
                    type="button"
                    onClick={() => {
                      toast.onAction?.();
                      dismissToast(toast.id);
                    }}
                    className="border border-[#111111] bg-[#111111] px-2.5 py-1 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#F6F4EE] transition-colors hover:bg-[#333333] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {toast.actionLabel}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className={`p-1 transition-colors cursor-pointer ${
                    isError
                      ? 'text-[#BEB8AD] hover:text-[#F6F4EE]'
                      : 'text-[#777777] hover:text-[#111111]'
                  }`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
