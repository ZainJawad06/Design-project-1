import { useState, type FormEvent } from 'react';
import { format, isPast } from 'date-fns';
import { Bell, Calendar, Check, Pencil, Trash2, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { Priority, Task, TaskPatch } from '../types';
import { TornChip } from './ui/TornChip';

interface TaskCardProps {
  task: Task;
  onToggleComplete: (id: string) => void;
  onUpdate: (id: string, patch: TaskPatch) => Promise<boolean>;
  onDelete: (id: string) => void;
  onFilterCategory?: (category: string) => void;
}

function toLocalInputValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'HIGH',
  med: 'MED',
  low: 'LOW',
};

export function TaskCard({
  task,
  onToggleComplete,
  onUpdate,
  onDelete,
  onFilterCategory,
}: TaskCardProps) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description ?? '');
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [category, setCategory] = useState(task.category ?? '');
  const [dueLocal, setDueLocal] = useState(toLocalInputValue(task.due_at));
  const [remindLocal, setRemindLocal] = useState(toLocalInputValue(task.remind_at));
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isOverdue = Boolean(
    !task.completed && task.due_at && isPast(new Date(task.due_at))
  );

  const startEditing = () => {
    setTitle(task.title);
    setDescription(task.description ?? '');
    setPriority(task.priority);
    setCategory(task.category ?? '');
    setDueLocal(toLocalInputValue(task.due_at));
    setRemindLocal(toLocalInputValue(task.remind_at));
    setEditError(null);
    setEditing(true);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setEditError('Title cannot be empty.');
      return;
    }

    const nextDue = dueLocal ? new Date(dueLocal).toISOString() : null;
    const nextRemind = remindLocal ? new Date(remindLocal).toISOString() : null;
    const remindChanged = nextRemind !== task.remind_at;

    setSaving(true);
    const ok = await onUpdate(task.id, {
      title: title.trim(),
      description: description.trim() || null,
      priority,
      category: category.trim() || null,
      due_at: nextDue,
      remind_at: nextRemind,
      reminded_at: remindChanged ? null : task.reminded_at,
    });
    setSaving(false);
    if (ok) {
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <form
        onSubmit={handleSaveEdit}
        className="border border-[#111111] bg-[#F6F4EE] p-3.5"
        noValidate
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#E6E1D7] pb-2">
          <span className="font-mono-label text-[10px] tracking-[0.18em] text-[#777777] uppercase">
            EDIT TASK
          </span>
          <button
            type="button"
            onClick={() => setEditing(false)}
            aria-label="Cancel editing task"
            className="p-1 text-[#777777] hover:text-[#111111] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3 space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Task title"
            placeholder="Task title"
            autoFocus
            className="w-full border border-[#BEB8AD] bg-[#F6F4EE] px-2.5 py-1.5 text-sm font-medium text-[#111111] focus:border-[#111111] focus:outline-none"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-label="Task description"
            placeholder="Description (optional)"
            className="w-full border border-[#BEB8AD] bg-[#F6F4EE] px-2.5 py-1.5 text-xs text-[#333333] focus:border-[#111111] focus:outline-none"
          />

          <div className="grid gap-2 sm:grid-cols-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              aria-label="Task priority"
              className="border border-[#BEB8AD] bg-[#F6F4EE] px-2.5 py-1.5 font-dm-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
            >
              <option value="low">Priority: Low</option>
              <option value="med">Priority: Medium</option>
              <option value="high">Priority: High</option>
            </select>

            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Task category"
              placeholder="Category chip"
              className="border border-[#BEB8AD] bg-[#F6F4EE] px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="font-mono-label text-[10px] tracking-[0.14em] text-[#777777] uppercase">
                Due
              </span>
              <input
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className="mt-0.5 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-2 py-1 font-dm-mono text-[11px] text-[#111111] focus:border-[#111111] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-mono-label text-[10px] tracking-[0.14em] text-[#777777] uppercase">
                Remind
              </span>
              <input
                type="datetime-local"
                value={remindLocal}
                onChange={(e) => setRemindLocal(e.target.value)}
                className="mt-0.5 w-full border border-[#BEB8AD] bg-[#F6F4EE] px-2 py-1 font-dm-mono text-[11px] text-[#111111] focus:border-[#111111] focus:outline-none"
              />
            </label>
          </div>

          {editError ? (
            <p role="alert" className="text-xs text-[#111111] underline">
              {editError}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="border border-[#BEB8AD] px-3 py-1 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#333333] hover:border-[#111111] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="border border-[#111111] bg-[#111111] px-3 py-1 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#F6F4EE] hover:bg-[#333333] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </form>
    );
  }

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`group flex items-start gap-3 border px-3.5 py-3 transition-colors ${
        task.completed
          ? 'border-[#E6E1D7] bg-[#F6F4EE] opacity-75'
          : isOverdue
          ? 'border-[#111111] bg-[#E6E1D7]/50'
          : 'border-[#BEB8AD] bg-[#F6F4EE] hover:border-[#333333]'
      }`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={task.completed}
        aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`}
        onClick={() => onToggleComplete(task.id)}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border transition-colors cursor-pointer ${
          task.completed
            ? 'border-[#111111] bg-[#111111] text-[#F6F4EE]'
            : 'border-[#111111] bg-[#F6F4EE] text-transparent hover:bg-[#E6E1D7]'
        }`}
      >
        <Check className="h-3.5 w-3.5" />
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            onClick={startEditing}
            className={`cursor-pointer text-sm font-medium leading-snug ${
              task.completed ? 'line-through text-[#777777]' : 'text-[#111111]'
            }`}
          >
            {task.title}
          </span>

          <span
            className={`font-dm-mono text-[10px] tracking-[0.14em] uppercase tabular-nums ${
              task.priority === 'high'
                ? 'font-medium text-[#111111] underline underline-offset-2'
                : task.priority === 'med'
                ? 'text-[#333333]'
                : 'text-[#777777]'
            }`}
          >
            {PRIORITY_LABELS[task.priority]}
          </span>

          {task.category ? (
            <TornChip
              label={task.category}
              onClick={
                onFilterCategory ? () => onFilterCategory(task.category!) : undefined
              }
            />
          ) : null}
        </div>

        {task.description ? (
          <p className="mt-1 text-xs leading-relaxed text-[#333333]">
            {task.description}
          </p>
        ) : null}

        {task.due_at || task.remind_at ? (
          <div className="mt-2 flex flex-wrap items-center gap-3 font-dm-mono text-[11px] text-[#777777] tabular-nums">
            {task.due_at ? (
              <span
                className={`inline-flex items-center gap-1 ${
                  isOverdue ? 'font-medium text-[#111111]' : ''
                }`}
              >
                <Calendar className="h-3 w-3" />
                <span>
                  {isOverdue ? 'Overdue · ' : 'Due '}
                  {format(new Date(task.due_at), 'MMM d, HH:mm')}
                </span>
              </span>
            ) : null}

            {task.remind_at ? (
              <span className="inline-flex items-center gap-1">
                <Bell className="h-3 w-3" />
                <span>
                  {task.reminded_at
                    ? `Reminded ${format(new Date(task.reminded_at), 'MMM d, HH:mm')}`
                    : `Remind ${format(new Date(task.remind_at), 'MMM d, HH:mm')}`}
                </span>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={startEditing}
          aria-label={`Edit "${task.title}"`}
          className="p-1.5 text-[#777777] transition-colors hover:text-[#111111] cursor-pointer"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(task.id)}
          aria-label={`Delete "${task.title}"`}
          className="p-1.5 text-[#777777] transition-colors hover:text-[#111111] cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
