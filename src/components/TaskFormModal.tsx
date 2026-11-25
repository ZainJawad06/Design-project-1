import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { motion } from 'motion/react';
import type { Priority, TaskInput } from '../types';

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: TaskInput) => Promise<void>;
  initialCategories: string[];
  defaultDueDate?: string | null;
}

export function TaskFormModal({
  open,
  onClose,
  onSubmit,
  initialCategories,
  defaultDueDate = null,
}: TaskFormModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('med');
  const [category, setCategory] = useState('');
  const [dueLocal, setDueLocal] = useState('');
  const [remindLocal, setRemindLocal] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && defaultDueDate) {
      setDueLocal(`${defaultDueDate}T09:00`);
    } else if (!open) {
      setDueLocal('');
    }
  }, [open, defaultDueDate]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }

    const dueIso = dueLocal ? new Date(dueLocal).toISOString() : null;
    const remindIso = remindLocal ? new Date(remindLocal).toISOString() : null;

    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || null,
        priority,
        category: category.trim() || null,
        due_at: dueIso,
        remind_at: remindIso,
      });
      setTitle('');
      setDescription('');
      setPriority('med');
      setCategory('');
      setDueLocal('');
      setRemindLocal('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-lg border-2 border-[#111111] bg-[#F6F4EE] p-5 sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-[#BEB8AD] pb-3">
          <div>
            <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
              NEW ENTRY
            </p>
            <h2 id="task-modal-title" className="font-display text-xl font-bold text-[#111111]">
              Create Task
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create task dialog"
            className="border border-[#BEB8AD] p-1.5 text-[#333333] transition-colors hover:border-[#111111] hover:text-[#111111] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div>
            <label
              htmlFor="new-task-title"
              className="block font-mono-label text-[11px] tracking-[0.16em] text-[#333333] uppercase"
            >
              Title *
            </label>
            <input
              id="new-task-title"
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to get done?"
              className="mt-1 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 text-sm text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="new-task-desc"
              className="block font-mono-label text-[11px] tracking-[0.16em] text-[#333333] uppercase"
            >
              Details
            </label>
            <textarea
              id="new-task-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context or steps"
              className="mt-1 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 text-sm text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-task-priority"
                className="block font-mono-label text-[11px] tracking-[0.16em] text-[#333333] uppercase"
              >
                Priority
              </label>
              <select
                id="new-task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="mt-1 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="med">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-task-category"
                className="block font-mono-label text-[11px] tracking-[0.16em] text-[#333333] uppercase"
              >
                Category Chip
              </label>
              <input
                id="new-task-category"
                type="text"
                list="kanso-category-suggestions"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Design, Studio, Errand"
                className="mt-1 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 text-sm text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none"
              />
              <datalist id="kanso-category-suggestions">
                {initialCategories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-task-due"
                className="block font-mono-label text-[11px] tracking-[0.16em] text-[#333333] uppercase"
              >
                Due Date &amp; Time
              </label>
              <input
                id="new-task-due"
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className="mt-1 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 font-dm-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-task-remind"
                className="block font-mono-label text-[11px] tracking-[0.16em] text-[#333333] uppercase"
              >
                Reminder Time
              </label>
              <input
                id="new-task-remind"
                type="datetime-local"
                value={remindLocal}
                onChange={(e) => setRemindLocal(e.target.value)}
                className="mt-1 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 font-dm-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
              />
            </div>
          </div>

          <p className="text-[11px] text-[#777777]">
            Reminders trigger while this app tab remains open.
          </p>

          {error ? (
            <p role="alert" className="border border-[#111111] bg-[#E6E1D7] px-3 py-2 text-xs text-[#111111]">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-[#E6E1D7] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="border border-[#BEB8AD] bg-[#F6F4EE] px-4 py-2 font-mono-label text-xs uppercase tracking-[0.14em] text-[#333333] transition-colors hover:border-[#111111] hover:text-[#111111] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="border border-[#111111] bg-[#111111] px-5 py-2 font-mono-label text-xs uppercase tracking-[0.14em] text-[#F6F4EE] transition-colors hover:bg-[#333333] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save Task'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
