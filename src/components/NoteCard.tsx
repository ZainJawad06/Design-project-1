import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Link2, RotateCw, Trash2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import type { Note, NotePatch, TapeColor, Task } from '../types';
import { Polaroid } from './ui/Polaroid';
import { TAPE_OPTIONS } from './ui/Tape';

interface NoteCardProps {
  note: Note;
  tasks: Task[];
}

export function NoteCard({ note, tasks }: NoteCardProps) {
  const saveStatus = useStore((s) => s.noteSaveStatus[note.id] ?? 'idle');
  const saveError = useStore((s) => s.noteSaveErrors[note.id]);
  const updateNoteDraft = useStore((s) => s.updateNoteDraft);
  const saveNoteNow = useStore((s) => s.saveNoteNow);
  const deleteNote = useStore((s) => s.deleteNote);

  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [taskId, setTaskId] = useState<string | null>(note.task_id);
  const [tapeColor, setTapeColor] = useState<TapeColor>(note.tape_color);

  const dirtyRef = useRef(false);
  const latestPatchRef = useRef<NotePatch>({
    title: note.title,
    body: note.body,
    task_id: note.task_id,
    tape_color: note.tape_color,
  });
  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retryAttemptRef = useRef(0);

  // Sync incoming realtime updates when not actively dirty
  useEffect(() => {
    if (!dirtyRef.current) {
      setTitle(note.title);
      setBody(note.body);
      setTaskId(note.task_id);
      setTapeColor(note.tape_color);
      latestPatchRef.current = {
        title: note.title,
        body: note.body,
        task_id: note.task_id,
        tape_color: note.tape_color,
      };
    }
  }, [note.title, note.body, note.task_id, note.tape_color]);

  const clearTimers = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const executeSave = useCallback(async () => {
    clearTimers();
    dirtyRef.current = false;
    const ok = await saveNoteNow(note.id, latestPatchRef.current);
    if (ok) {
      retryAttemptRef.current = 0;
    } else {
      // Keep draft in state and retry with exponential backoff
      const delay = Math.min(16_000, 2000 * 2 ** retryAttemptRef.current);
      retryAttemptRef.current += 1;
      retryTimerRef.current = window.setTimeout(() => {
        void executeSave();
      }, delay);
    }
  }, [clearTimers, note.id, saveNoteNow]);

  const scheduleAutosave = useCallback(
    (patch: NotePatch, immediate = false) => {
      dirtyRef.current = true;
      latestPatchRef.current = patch;
      updateNoteDraft(note.id, patch);
      clearTimers();

      if (immediate) {
        void executeSave();
        return;
      }

      debounceTimerRef.current = window.setTimeout(() => {
        void executeSave();
      }, 800);
    },
    [clearTimers, executeSave, note.id, updateNoteDraft]
  );

  // Flush dirty note on visibilitychange / beforeunload
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && dirtyRef.current) {
        void executeSave();
      }
    };
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        void executeSave();
        e.preventDefault();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (dirtyRef.current) {
        void executeSave();
      } else {
        clearTimers();
      }
    };
  }, [clearTimers, executeSave]);

  const handleBlur = () => {
    if (dirtyRef.current) {
      void executeSave();
    }
  };

  return (
    <Polaroid
      tapeColor={tapeColor}
      footer={
        <>
          <div className="flex items-center gap-1.5" role="group" aria-label="Tape color">
            {TAPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-label={`Set tape color ${opt.label}`}
                aria-pressed={tapeColor === opt.value}
                onClick={() => {
                  setTapeColor(opt.value);
                  scheduleAutosave(
                    {
                      title,
                      body,
                      task_id: taskId,
                      tape_color: opt.value,
                    },
                    true
                  );
                }}
                className={`h-3.5 w-3.5 rounded-full border cursor-pointer transition-transform ${
                  tapeColor === opt.value
                    ? 'scale-110 border-[#111111] ring-1 ring-[#111111] ring-offset-1'
                    : 'border-[#777777] opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: opt.hex }}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {saveStatus === 'saving' ? (
              <span className="font-dm-mono text-[10px] text-[#777777]">
                saving…
              </span>
            ) : saveStatus === 'saved' ? (
              <span className="inline-flex items-center gap-0.5 font-dm-mono text-[10px] text-[#333333]">
                <span>saved</span>
                <Check className="h-3 w-3" />
              </span>
            ) : saveStatus === 'error' ? (
              <button
                type="button"
                onClick={() => void executeSave()}
                title={saveError ?? 'Retry saving note'}
                className="inline-flex items-center gap-1 border border-[#111111] bg-[#E6E1D7] px-1.5 py-0.5 font-dm-mono text-[10px] text-[#111111] hover:bg-[#BEB8AD] cursor-pointer"
              >
                <RotateCw className="h-2.5 w-2.5" />
                <span>failed, retry</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => void deleteNote(note.id)}
              aria-label={`Delete note ${title || 'untitled'}`}
              className="p-1 text-[#777777] transition-colors hover:text-[#111111] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      }
    >
      <input
        type="text"
        value={title}
        onChange={(e) => {
          const next = e.target.value;
          setTitle(next);
          scheduleAutosave({
            title: next,
            body,
            task_id: taskId,
            tape_color: tapeColor,
          });
        }}
        onBlur={handleBlur}
        aria-label="Note title"
        placeholder="Untitled note..."
        className="w-full border-b border-[#E6E1D7] bg-transparent pb-1 font-hand text-xl font-bold text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none"
      />

      <textarea
        rows={5}
        value={body}
        onChange={(e) => {
          const next = e.target.value;
          setBody(next);
          scheduleAutosave({
            title,
            body: next,
            task_id: taskId,
            tape_color: tapeColor,
          });
        }}
        onBlur={handleBlur}
        aria-label="Note body"
        placeholder="Write thoughts, fragments, reminders..."
        className="mt-1 w-full resize-y bg-transparent font-hand text-base leading-[28px] text-[#333333] placeholder:text-[#777777] focus:outline-none"
      />

      <div className="mt-1 flex items-center gap-1.5 border-t border-[#E6E1D7] pt-1.5">
        <Link2 className="h-3 w-3 shrink-0 text-[#777777]" aria-hidden="true" />
        <select
          value={taskId ?? ''}
          onChange={(e) => {
            const nextTaskId = e.target.value || null;
            setTaskId(nextTaskId);
            scheduleAutosave(
              {
                title,
                body,
                task_id: nextTaskId,
                tape_color: tapeColor,
              },
              true
            );
          }}
          aria-label="Link note to a task"
          className="w-full truncate bg-transparent font-dm-mono text-[10px] text-[#333333] focus:outline-none cursor-pointer"
        >
          <option value="">No linked task</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              Task: {t.title}
            </option>
          ))}
        </select>
      </div>
    </Polaroid>
  );
}
