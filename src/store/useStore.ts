import { create } from 'zustand';
import * as api from '../lib/api';
import type {
  AppNotification,
  AuthUser,
  FocusSession,
  FocusSessionInput,
  Habit,
  HabitInput,
  HabitPatch,
  Note,
  NoteInput,
  NotePatch,
  NoteSaveStatus,
  NotificationType,
  QueuedMutation,
  RealtimeChange,
  Task,
  TaskInput,
  TaskPatch,
  ToastItem,
  ToastKind,
} from '../types';

interface CachePayload {
  tasks: Record<string, Task>;
  notes: Record<string, Note>;
  habits: Record<string, Habit>;
  focusSessions: Record<string, FocusSession>;
  notifications: Record<string, AppNotification>;
}

interface PendingDeleteEntry {
  task: Task;
  timerId: number;
}

interface StoreState {
  user: AuthUser | null;
  authChecked: boolean;
  tasks: Record<string, Task>;
  notes: Record<string, Note>;
  habits: Record<string, Habit>;
  focusSessions: Record<string, FocusSession>;
  notifications: Record<string, AppNotification>;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  isOnline: boolean;
  pendingMutations: QueuedMutation[];
  pendingDeletes: Record<string, PendingDeleteEntry>;
  noteSaveStatus: Record<string, NoteSaveStatus>;
  noteSaveErrors: Record<string, string>;
  inFlightTaskIds: Record<string, number>;
  inFlightNoteIds: Record<string, number>;
  toasts: ToastItem[];

  setAuthChecked: (checked: boolean) => void;
  setUser: (user: AuthUser | null) => void;
  setOnline: (online: boolean) => void;
  addToast: (
    kind: ToastKind,
    message: string,
    options?: {
      detail?: string;
      actionLabel?: string;
      onAction?: () => void;
      durationMs?: number;
    }
  ) => string;
  dismissToast: (id: string) => void;

  hydrateAndFetch: (userId: string) => Promise<void>;
  resetForLogout: () => void;

  createTask: (input: TaskInput) => Promise<Task | null>;
  updateTask: (id: string, patch: TaskPatch, options?: { silent?: boolean }) => Promise<boolean>;
  toggleTaskComplete: (id: string) => Promise<void>;
  scheduleDeleteTask: (id: string) => void;
  undoDeleteTask: (id: string) => void;
  commitDeleteTask: (id: string) => Promise<void>;

  createNote: (input?: NoteInput) => Promise<Note | null>;
  updateNoteDraft: (id: string, patch: NotePatch) => void;
  saveNoteNow: (id: string, patch?: NotePatch) => Promise<boolean>;
  deleteNote: (id: string) => Promise<void>;

  createHabit: (input: HabitInput) => Promise<Habit | null>;
  updateHabit: (id: string, patch: HabitPatch) => Promise<boolean>;
  toggleHabitDate: (id: string, dateKey: string) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;

  logFocusSession: (input: FocusSessionInput) => Promise<FocusSession | null>;
  deleteFocusSession: (id: string) => Promise<void>;

  createNotification: (
    type: NotificationType,
    message: string,
    taskId?: string | null
  ) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  applyTaskRealtime: (change: RealtimeChange<Task>) => void;
  applyNoteRealtime: (change: RealtimeChange<Note>) => void;
  applyHabitRealtime: (change: RealtimeChange<Habit>) => void;
  applyFocusSessionRealtime: (change: RealtimeChange<FocusSession>) => void;
  applyNotificationRealtime: (change: RealtimeChange<AppNotification>) => void;

  flushMutationQueue: () => Promise<void>;
}

const CACHE_PREFIX = 'kanso_board_cache_v1_';
const EPOCH_ISO = '1970-01-01T00:00:00.000Z';

function getCacheKey(userId: string): string {
  return `${CACHE_PREFIX}${userId}`;
}

function readCache(userId: string): CachePayload | null {
  try {
    const raw = localStorage.getItem(getCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachePayload>;
    return {
      tasks: parsed.tasks ?? {},
      notes: parsed.notes ?? {},
      habits: parsed.habits ?? {},
      focusSessions: parsed.focusSessions ?? {},
      notifications: parsed.notifications ?? {},
    };
  } catch {
    return null;
  }
}

let cacheWriteTimer: number | null = null;

function scheduleCacheWrite(userId: string | null, state: CachePayload): void {
  if (!userId) return;
  if (cacheWriteTimer !== null) {
    window.clearTimeout(cacheWriteTimer);
  }
  cacheWriteTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(getCacheKey(userId), JSON.stringify(state));
    } catch {
      // Ignore quota errors cleanly
    }
    cacheWriteTimer = null;
  }, 220);
}

function toRecordMap<T extends { id: string }>(items: T[]): Record<string, T> {
  const map: Record<string, T> = {};
  for (const item of items) {
    map[item.id] = item;
  }
  return map;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return 'An unexpected error occurred.';
}

function isNewerOrEqualTimestamp(incomingIso: string, existingIso: string): boolean {
  return new Date(incomingIso).getTime() > new Date(existingIso).getTime();
}

function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const useStore = create<StoreState>((set, get) => {
  const persistCache = () => {
    const s = get();
    scheduleCacheWrite(s.user?.id ?? null, {
      tasks: s.tasks,
      notes: s.notes,
      habits: s.habits,
      focusSessions: s.focusSessions,
      notifications: s.notifications,
    });
  };

  const enqueueMutation = (mutation: QueuedMutation) => {
    set((s) => ({
      pendingMutations: [...s.pendingMutations, mutation],
    }));
  };

  return {
    user: null,
    authChecked: false,
    tasks: {},
    notes: {},
    habits: {},
    focusSessions: {},
    notifications: {},
    loading: false,
    syncing: false,
    error: null,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingMutations: [],
    pendingDeletes: {},
    noteSaveStatus: {},
    noteSaveErrors: {},
    inFlightTaskIds: {},
    inFlightNoteIds: {},
    toasts: [],

    setAuthChecked: (checked) => set({ authChecked: checked }),

    setUser: (user) => set({ user }),

    setOnline: (online) => {
      set({ isOnline: online });
      if (online && get().pendingMutations.length > 0 && api.isRemoteUser(get().user)) {
        void get().flushMutationQueue();
      }
    },

    addToast: (kind, message, options) => {
      const id = crypto.randomUUID();
      const durationMs = options?.durationMs ?? (kind === 'undo' ? 5000 : 4000);
      const item: ToastItem = {
        id,
        kind,
        message,
        detail: options?.detail,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
        durationMs,
      };
      set((s) => ({
        toasts: [...s.toasts.slice(-4), item],
      }));
      if (durationMs > 0) {
        window.setTimeout(() => {
          get().dismissToast(id);
        }, durationMs);
      }
      return id;
    },

    dismissToast: (id) => {
      set((s) => ({
        toasts: s.toasts.filter((t) => t.id !== id),
      }));
    },

    hydrateAndFetch: async (userId) => {
      const cached = readCache(userId);
      if (cached) {
        set({
          tasks: cached.tasks,
          notes: cached.notes,
          habits: cached.habits,
          focusSessions: cached.focusSessions,
          notifications: cached.notifications,
          loading: true,
          error: null,
        });
      } else {
        set({ loading: true, error: null });
      }

      if (!api.isRemoteUser(get().user)) {
        set({ loading: false, error: null });
        return;
      }

      try {
        const [tasks, notes, habits, focusSessions, notifications] =
          await Promise.all([
            api.fetchTasks(),
            api.fetchNotes(),
            api.fetchHabits(),
            api.fetchFocusSessions(),
            api.fetchNotifications(),
          ]);

        set((s) => {
          const taskMap = toRecordMap(tasks);
          for (const pendingId of Object.keys(s.pendingDeletes)) {
            delete taskMap[pendingId];
          }
          return {
            tasks: taskMap,
            notes: toRecordMap(notes),
            habits: toRecordMap(habits),
            focusSessions: toRecordMap(focusSessions),
            notifications: toRecordMap(notifications),
            loading: false,
            error: null,
          };
        });
        persistCache();
      } catch (err) {
        const msg = getErrorMessage(err);
        set({ loading: false, error: msg });
        if (!api.isNetworkError(err)) {
          get().addToast('error', 'Failed to sync with Supabase', { detail: msg });
        }
      }
    },

    resetForLogout: () => {
      const pending = get().pendingDeletes;
      for (const entry of Object.values(pending)) {
        window.clearTimeout(entry.timerId);
      }
      if (cacheWriteTimer !== null) {
        window.clearTimeout(cacheWriteTimer);
        cacheWriteTimer = null;
      }
      set({
        user: null,
        tasks: {},
        notes: {},
        habits: {},
        focusSessions: {},
        notifications: {},
        loading: false,
        syncing: false,
        error: null,
        pendingMutations: [],
        pendingDeletes: {},
        noteSaveStatus: {},
        noteSaveErrors: {},
        inFlightTaskIds: {},
        inFlightNoteIds: {},
      });
    },

    createTask: async (input) => {
      const user = get().user;
      if (!user) return null;

      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const optimisticTask: Task = {
        id,
        user_id: user.id,
        title: input.title.trim(),
        description: input.description?.trim() ? input.description.trim() : null,
        priority: input.priority ?? 'med',
        category: input.category?.trim() ? input.category.trim() : null,
        due_at: input.due_at ?? null,
        remind_at: input.remind_at ?? null,
        reminded_at: null,
        completed: false,
        completed_at: null,
        created_at: nowIso,
        updated_at: EPOCH_ISO,
      };

      const prevTasks = get().tasks;
      set((s) => ({
        tasks: { ...s.tasks, [id]: optimisticTask },
        syncing: true,
        inFlightTaskIds: { ...s.inFlightTaskIds, [id]: (s.inFlightTaskIds[id] ?? 0) + 1 },
      }));
      persistCache();

      if (!api.isRemoteUser(user)) {
        set((s) => {
          const nextInFlight = { ...s.inFlightTaskIds };
          delete nextInFlight[id];
          return { syncing: false, inFlightTaskIds: nextInFlight };
        });
        get().addToast('success', 'Task added', { detail: optimisticTask.title });
        return optimisticTask;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'task', action: 'insert', record: optimisticTask });
        set({ syncing: false });
        get().addToast('info', 'Task saved offline — will sync when online');
        return optimisticTask;
      }

      try {
        const saved = await api.insertTask(optimisticTask);
        set((s) => {
          const nextInFlight = { ...s.inFlightTaskIds };
          nextInFlight[id] = Math.max(0, (nextInFlight[id] ?? 1) - 1);
          if (nextInFlight[id] === 0) delete nextInFlight[id];
          return {
            tasks: { ...s.tasks, [id]: saved },
            syncing: false,
            inFlightTaskIds: nextInFlight,
          };
        });
        persistCache();
        get().addToast('success', 'Task added', { detail: saved.title });
        return saved;
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'task', action: 'insert', record: optimisticTask });
          set({ isOnline: false, syncing: false });
          get().addToast('info', 'Offline — task queued to sync');
          return optimisticTask;
        }
        set((s) => {
          const nextInFlight = { ...s.inFlightTaskIds };
          delete nextInFlight[id];
          return {
            tasks: prevTasks,
            syncing: false,
            inFlightTaskIds: nextInFlight,
          };
        });
        persistCache();
        get().addToast('error', 'Could not create task', { detail: getErrorMessage(err) });
        return null;
      }
    },

    updateTask: async (id, patch, options) => {
      const current = get().tasks[id];
      if (!current) return false;

      const prevTasks = get().tasks;
      const optimistic: Task = {
        ...current,
        ...patch,
      };

      set((s) => ({
        tasks: { ...s.tasks, [id]: optimistic },
        syncing: true,
        inFlightTaskIds: { ...s.inFlightTaskIds, [id]: (s.inFlightTaskIds[id] ?? 0) + 1 },
      }));
      persistCache();

      if (!api.isRemoteUser(get().user)) {
        set((s) => {
          const nextInFlight = { ...s.inFlightTaskIds };
          delete nextInFlight[id];
          return { syncing: false, inFlightTaskIds: nextInFlight };
        });
        if (!options?.silent) {
          get().addToast('success', 'Task updated', { detail: optimistic.title });
        }
        return true;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'task', action: 'update', recordId: id, patch });
        set({ syncing: false });
        return true;
      }

      try {
        const saved = await api.patchTask(id, patch, current);
        set((s) => {
          const nextInFlight = { ...s.inFlightTaskIds };
          nextInFlight[id] = Math.max(0, (nextInFlight[id] ?? 1) - 1);
          if (nextInFlight[id] === 0) delete nextInFlight[id];
          if (s.pendingDeletes[id]) {
            return { syncing: false, inFlightTaskIds: nextInFlight };
          }
          return {
            tasks: { ...s.tasks, [id]: saved },
            syncing: false,
            inFlightTaskIds: nextInFlight,
          };
        });
        persistCache();
        if (!options?.silent) {
          get().addToast('success', 'Task updated', { detail: saved.title });
        }
        return true;
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'task', action: 'update', recordId: id, patch });
          set({ isOnline: false, syncing: false });
          return true;
        }
        set((s) => {
          const nextInFlight = { ...s.inFlightTaskIds };
          delete nextInFlight[id];
          return {
            tasks: prevTasks,
            syncing: false,
            inFlightTaskIds: nextInFlight,
          };
        });
        persistCache();
        get().addToast('error', 'Could not update task', { detail: getErrorMessage(err) });
        return false;
      }
    },

    toggleTaskComplete: async (id) => {
      const current = get().tasks[id];
      if (!current) return;
      const nextCompleted = !current.completed;
      const patch: TaskPatch = {
        completed: nextCompleted,
        completed_at: nextCompleted ? new Date().toISOString() : null,
      };
      const ok = await get().updateTask(id, patch, { silent: true });
      if (ok) {
        get().addToast(
          'success',
          nextCompleted ? 'Task completed' : 'Task reopened',
          { detail: current.title }
        );
      }
    },

    scheduleDeleteTask: (id) => {
      const task = get().tasks[id];
      if (!task) return;

      const timerId = window.setTimeout(() => {
        void get().commitDeleteTask(id);
      }, 5000);

      set((s) => {
        const nextTasks = { ...s.tasks };
        delete nextTasks[id];
        return {
          tasks: nextTasks,
          pendingDeletes: {
            ...s.pendingDeletes,
            [id]: { task, timerId },
          },
        };
      });
      persistCache();

      get().addToast('undo', `Deleted "${task.title}"`, {
        actionLabel: 'Undo',
        durationMs: 5000,
        onAction: () => get().undoDeleteTask(id),
      });
    },

    undoDeleteTask: (id) => {
      const entry = get().pendingDeletes[id];
      if (!entry) return;
      window.clearTimeout(entry.timerId);
      set((s) => {
        const nextPending = { ...s.pendingDeletes };
        delete nextPending[id];
        return {
          tasks: { ...s.tasks, [id]: entry.task },
          pendingDeletes: nextPending,
        };
      });
      persistCache();
      get().addToast('info', 'Task restored', { detail: entry.task.title });
    },

    commitDeleteTask: async (id) => {
      const entry = get().pendingDeletes[id];
      if (!entry) return;

      set((s) => {
        const nextPending = { ...s.pendingDeletes };
        delete nextPending[id];
        return {
          pendingDeletes: nextPending,
          syncing: true,
        };
      });

      if (!api.isRemoteUser(get().user)) {
        set({ syncing: false });
        persistCache();
        return;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'task', action: 'delete', recordId: id });
        set({ syncing: false });
        return;
      }

      try {
        await api.removeTask(id);
        set({ syncing: false });
        persistCache();
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'task', action: 'delete', recordId: id });
          set({ isOnline: false, syncing: false });
          return;
        }
        set((s) => ({
          tasks: { ...s.tasks, [id]: entry.task },
          syncing: false,
        }));
        persistCache();
        get().addToast('error', 'Could not delete task', { detail: getErrorMessage(err) });
      }
    },

    createNote: async (input) => {
      const user = get().user;
      if (!user) return null;

      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const optimisticNote: Note = {
        id,
        user_id: user.id,
        task_id: input?.task_id ?? null,
        title: input?.title ?? '',
        body: input?.body ?? '',
        tape_color: input?.tape_color ?? 'stone',
        created_at: nowIso,
        updated_at: EPOCH_ISO,
      };

      const prevNotes = get().notes;
      set((s) => ({
        notes: { ...s.notes, [id]: optimisticNote },
        noteSaveStatus: { ...s.noteSaveStatus, [id]: 'saving' },
        inFlightNoteIds: { ...s.inFlightNoteIds, [id]: (s.inFlightNoteIds[id] ?? 0) + 1 },
      }));
      persistCache();

      if (!api.isRemoteUser(user)) {
        set((s) => {
          const nextInFlight = { ...s.inFlightNoteIds };
          delete nextInFlight[id];
          return {
            noteSaveStatus: { ...s.noteSaveStatus, [id]: 'saved' },
            inFlightNoteIds: nextInFlight,
          };
        });
        return optimisticNote;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'note', action: 'insert', record: optimisticNote });
        set((s) => ({
          noteSaveStatus: { ...s.noteSaveStatus, [id]: 'error' },
          noteSaveErrors: { ...s.noteSaveErrors, [id]: 'Offline — queued to sync' },
        }));
        return optimisticNote;
      }

      try {
        const saved = await api.insertNote(optimisticNote);
        set((s) => {
          const nextInFlight = { ...s.inFlightNoteIds };
          nextInFlight[id] = Math.max(0, (nextInFlight[id] ?? 1) - 1);
          if (nextInFlight[id] === 0) delete nextInFlight[id];
          const currentDraft = s.notes[id];
          const merged: Note = currentDraft
            ? {
                ...saved,
                title: currentDraft.title,
                body: currentDraft.body,
                tape_color: currentDraft.tape_color,
                task_id: currentDraft.task_id,
              }
            : saved;
          return {
            notes: { ...s.notes, [id]: merged },
            noteSaveStatus: { ...s.noteSaveStatus, [id]: 'saved' },
            inFlightNoteIds: nextInFlight,
          };
        });
        persistCache();
        return saved;
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'note', action: 'insert', record: optimisticNote });
          set((s) => ({
            isOnline: false,
            noteSaveStatus: { ...s.noteSaveStatus, [id]: 'error' },
            noteSaveErrors: { ...s.noteSaveErrors, [id]: 'Offline — will retry' },
          }));
          return optimisticNote;
        }
        set((s) => {
          const nextInFlight = { ...s.inFlightNoteIds };
          delete nextInFlight[id];
          return {
            notes: prevNotes,
            inFlightNoteIds: nextInFlight,
          };
        });
        persistCache();
        get().addToast('error', 'Could not create note', { detail: getErrorMessage(err) });
        return null;
      }
    },

    updateNoteDraft: (id, patch) => {
      const current = get().notes[id];
      if (!current) return;
      set((s) => ({
        notes: {
          ...s.notes,
          [id]: { ...current, ...patch },
        },
        noteSaveStatus: { ...s.noteSaveStatus, [id]: 'saving' },
      }));
      persistCache();
    },

    saveNoteNow: async (id, explicitPatch) => {
      const current = get().notes[id];
      if (!current) return false;

      const patch: NotePatch = explicitPatch ?? {
        title: current.title,
        body: current.body,
        task_id: current.task_id,
        tape_color: current.tape_color,
      };

      set((s) => ({
        notes: {
          ...s.notes,
          [id]: { ...current, ...patch },
        },
        noteSaveStatus: { ...s.noteSaveStatus, [id]: 'saving' },
        syncing: true,
        inFlightNoteIds: { ...s.inFlightNoteIds, [id]: (s.inFlightNoteIds[id] ?? 0) + 1 },
      }));
      persistCache();

      if (!api.isRemoteUser(get().user)) {
        set((s) => {
          const nextInFlight = { ...s.inFlightNoteIds };
          delete nextInFlight[id];
          return {
            syncing: false,
            noteSaveStatus: { ...s.noteSaveStatus, [id]: 'saved' },
            inFlightNoteIds: nextInFlight,
          };
        });
        return true;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'note', action: 'update', recordId: id, patch });
        set((s) => ({
          syncing: false,
          noteSaveStatus: { ...s.noteSaveStatus, [id]: 'error' },
          noteSaveErrors: { ...s.noteSaveErrors, [id]: 'Offline — draft kept locally' },
        }));
        return false;
      }

      try {
        const saved = await api.patchNote(id, patch, current);
        set((s) => {
          const nextInFlight = { ...s.inFlightNoteIds };
          nextInFlight[id] = Math.max(0, (nextInFlight[id] ?? 1) - 1);
          if (nextInFlight[id] === 0) delete nextInFlight[id];

          const latestInMemory = s.notes[id];
          const hasNewerLocalTyping =
            latestInMemory &&
            (latestInMemory.title !== patch.title ||
              latestInMemory.body !== patch.body ||
              latestInMemory.task_id !== patch.task_id ||
              latestInMemory.tape_color !== patch.tape_color);

          const nextNote = hasNewerLocalTyping
            ? { ...saved, ...latestInMemory, updated_at: saved.updated_at }
            : saved;

          const nextErrors = { ...s.noteSaveErrors };
          delete nextErrors[id];

          return {
            notes: { ...s.notes, [id]: nextNote },
            noteSaveStatus: {
              ...s.noteSaveStatus,
              [id]: hasNewerLocalTyping ? 'saving' : 'saved',
            },
            noteSaveErrors: nextErrors,
            syncing: false,
            inFlightNoteIds: nextInFlight,
          };
        });
        persistCache();
        return true;
      } catch (err) {
        const msg = getErrorMessage(err);
        if (api.isNetworkError(err)) {
          set({ isOnline: false });
        }
        set((s) => {
          const nextInFlight = { ...s.inFlightNoteIds };
          delete nextInFlight[id];
          return {
            syncing: false,
            noteSaveStatus: { ...s.noteSaveStatus, [id]: 'error' },
            noteSaveErrors: { ...s.noteSaveErrors, [id]: msg },
            inFlightNoteIds: nextInFlight,
          };
        });
        persistCache();
        return false;
      }
    },

    deleteNote: async (id) => {
      const current = get().notes[id];
      if (!current) return;
      const prevNotes = get().notes;

      set((s) => {
        const nextNotes = { ...s.notes };
        delete nextNotes[id];
        const nextStatuses = { ...s.noteSaveStatus };
        delete nextStatuses[id];
        return {
          notes: nextNotes,
          noteSaveStatus: nextStatuses,
          syncing: true,
        };
      });
      persistCache();

      if (!api.isRemoteUser(get().user)) {
        set({ syncing: false });
        get().addToast('info', 'Note deleted');
        return;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'note', action: 'delete', recordId: id });
        set({ syncing: false });
        get().addToast('info', 'Note deleted offline — will sync');
        return;
      }

      try {
        await api.removeNote(id);
        set({ syncing: false });
        get().addToast('info', 'Note deleted');
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'note', action: 'delete', recordId: id });
          set({ isOnline: false, syncing: false });
          return;
        }
        set({ notes: prevNotes, syncing: false });
        persistCache();
        get().addToast('error', 'Could not delete note', { detail: getErrorMessage(err) });
      }
    },

    createHabit: async (input) => {
      const user = get().user;
      if (!user) return null;

      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const optimisticHabit: Habit = {
        id,
        user_id: user.id,
        title: input.title.trim().slice(0, 120),
        category: input.category?.trim() ? input.category.trim().slice(0, 64) : null,
        target_per_week: Math.min(7, Math.max(1, Math.round(input.target_per_week ?? 5))),
        completed_dates: [],
        created_at: nowIso,
        updated_at: EPOCH_ISO,
      };

      const prevHabits = get().habits;
      set((s) => ({
        habits: { ...s.habits, [id]: optimisticHabit },
        syncing: true,
      }));
      persistCache();

      if (!api.isRemoteUser(user)) {
        set({ syncing: false });
        get().addToast('success', 'Tracker habit added', { detail: optimisticHabit.title });
        return optimisticHabit;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'habit', action: 'insert', record: optimisticHabit });
        set({ syncing: false });
        get().addToast('info', 'Habit saved offline — will sync');
        return optimisticHabit;
      }

      try {
        const saved = await api.insertHabit(optimisticHabit);
        set((s) => ({
          habits: { ...s.habits, [id]: saved },
          syncing: false,
        }));
        persistCache();
        get().addToast('success', 'Tracker habit added', { detail: saved.title });
        return saved;
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'habit', action: 'insert', record: optimisticHabit });
          set({ isOnline: false, syncing: false });
          return optimisticHabit;
        }
        set({ habits: prevHabits, syncing: false });
        persistCache();
        get().addToast('error', 'Could not create habit', { detail: getErrorMessage(err) });
        return null;
      }
    },

    updateHabit: async (id, patch) => {
      const current = get().habits[id];
      if (!current) return false;
      const prevHabits = get().habits;

      set((s) => ({
        habits: { ...s.habits, [id]: { ...current, ...patch } },
        syncing: true,
      }));
      persistCache();

      if (!api.isRemoteUser(get().user)) {
        set({ syncing: false });
        return true;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'habit', action: 'update', recordId: id, patch });
        set({ syncing: false });
        return true;
      }

      try {
        const saved = await api.patchHabit(id, patch, current);
        set((s) => ({
          habits: { ...s.habits, [id]: saved },
          syncing: false,
        }));
        persistCache();
        return true;
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'habit', action: 'update', recordId: id, patch });
          set({ isOnline: false, syncing: false });
          return true;
        }
        set({ habits: prevHabits, syncing: false });
        persistCache();
        get().addToast('error', 'Could not update habit', { detail: getErrorMessage(err) });
        return false;
      }
    },

    toggleHabitDate: async (id, dateKey) => {
      const current = get().habits[id];
      if (!current) return;
      const exists = current.completed_dates.includes(dateKey);
      const nextDates = exists
        ? current.completed_dates.filter((d) => d !== dateKey)
        : [...current.completed_dates, dateKey].slice(-366).sort();

      await get().updateHabit(id, { completed_dates: nextDates });
    },

    deleteHabit: async (id) => {
      const current = get().habits[id];
      if (!current) return;
      const prevHabits = get().habits;

      set((s) => {
        const next = { ...s.habits };
        delete next[id];
        return { habits: next, syncing: true };
      });
      persistCache();

      if (!api.isRemoteUser(get().user)) {
        set({ syncing: false });
        get().addToast('info', 'Habit removed', { detail: current.title });
        return;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'habit', action: 'delete', recordId: id });
        set({ syncing: false });
        return;
      }

      try {
        await api.removeHabit(id);
        set({ syncing: false });
        get().addToast('info', 'Habit removed', { detail: current.title });
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'habit', action: 'delete', recordId: id });
          set({ isOnline: false, syncing: false });
          return;
        }
        set({ habits: prevHabits, syncing: false });
        persistCache();
        get().addToast('error', 'Could not delete habit', { detail: getErrorMessage(err) });
      }
    },

    logFocusSession: async (input) => {
      const user = get().user;
      if (!user) return null;

      const id = crypto.randomUUID();
      const nowIso = new Date().toISOString();
      const session: FocusSession = {
        id,
        user_id: user.id,
        task_id: input.task_id ?? null,
        label: input.label.trim().slice(0, 120) || 'Focus Session',
        minutes: Math.min(240, Math.max(1, Math.round(input.minutes))),
        date: input.date ?? toDateKey(),
        created_at: nowIso,
      };

      const prevSessions = get().focusSessions;
      set((s) => ({
        focusSessions: { ...s.focusSessions, [id]: session },
        syncing: true,
      }));
      persistCache();

      if (!api.isRemoteUser(user)) {
        set({ syncing: false });
        get().addToast('success', `Logged ${session.minutes}m focus`, {
          detail: session.label,
        });
        return session;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'focusSession', action: 'insert', record: session });
        set({ syncing: false });
        get().addToast('info', 'Focus session saved offline — will sync');
        return session;
      }

      try {
        const saved = await api.insertFocusSession(session);
        set((s) => ({
          focusSessions: { ...s.focusSessions, [id]: saved },
          syncing: false,
        }));
        persistCache();
        get().addToast('success', `Logged ${saved.minutes}m focus`, {
          detail: saved.label,
        });
        return saved;
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'focusSession', action: 'insert', record: session });
          set({ isOnline: false, syncing: false });
          return session;
        }
        set({ focusSessions: prevSessions, syncing: false });
        persistCache();
        get().addToast('error', 'Could not save focus session', {
          detail: getErrorMessage(err),
        });
        return null;
      }
    },

    deleteFocusSession: async (id) => {
      const current = get().focusSessions[id];
      if (!current) return;
      const prevSessions = get().focusSessions;

      set((s) => {
        const next = { ...s.focusSessions };
        delete next[id];
        return { focusSessions: next, syncing: true };
      });
      persistCache();

      if (!api.isRemoteUser(get().user)) {
        set({ syncing: false });
        return;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'focusSession', action: 'delete', recordId: id });
        set({ syncing: false });
        return;
      }

      try {
        await api.removeFocusSession(id);
        set({ syncing: false });
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'focusSession', action: 'delete', recordId: id });
          set({ isOnline: false, syncing: false });
          return;
        }
        set({ focusSessions: prevSessions, syncing: false });
        persistCache();
        get().addToast('error', 'Could not delete focus session', {
          detail: getErrorMessage(err),
        });
      }
    },

    createNotification: async (type, message, taskId = null) => {
      const user = get().user;
      if (!user) return;
      const id = crypto.randomUUID();
      const record: AppNotification = {
        id,
        user_id: user.id,
        task_id: taskId,
        type,
        message,
        read: false,
        created_at: new Date().toISOString(),
      };

      set((s) => ({
        notifications: { ...s.notifications, [id]: record },
      }));
      persistCache();

      if (!api.isRemoteUser(user)) {
        return;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'notification', action: 'insert', record });
        return;
      }

      try {
        const saved = await api.insertNotification(record);
        set((s) => ({
          notifications: { ...s.notifications, [id]: saved },
        }));
        persistCache();
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'notification', action: 'insert', record });
          set({ isOnline: false });
        }
      }
    },

    markNotificationRead: async (id) => {
      const current = get().notifications[id];
      if (!current || current.read) return;
      const prev = get().notifications;

      set((s) => ({
        notifications: {
          ...s.notifications,
          [id]: { ...current, read: true },
        },
      }));
      persistCache();

      if (!api.isRemoteUser(get().user)) {
        return;
      }

      if (!get().isOnline) {
        enqueueMutation({ id: crypto.randomUUID(), entity: 'notification', action: 'markRead', recordId: id });
        return;
      }

      try {
        const saved = await api.markNotificationReadRemote(id, current);
        set((s) => ({
          notifications: { ...s.notifications, [id]: saved },
        }));
        persistCache();
      } catch (err) {
        if (api.isNetworkError(err)) {
          enqueueMutation({ id: crypto.randomUUID(), entity: 'notification', action: 'markRead', recordId: id });
          set({ isOnline: false });
          return;
        }
        set({ notifications: prev });
        persistCache();
        get().addToast('error', 'Failed to mark notification read');
      }
    },

    markAllNotificationsRead: async () => {
      const user = get().user;
      if (!user) return;
      const prev = get().notifications;
      const next: Record<string, AppNotification> = {};
      for (const [id, n] of Object.entries(prev)) {
        next[id] = { ...n, read: true };
      }
      set({ notifications: next });
      persistCache();

      if (!api.isRemoteUser(user)) return;

      const unreadIds = Object.values(prev)
        .filter((n) => !n.read)
        .map((n) => n.id);
      try {
        await api.markAllNotificationsReadRemote(user.id, unreadIds);
      } catch (err) {
        if (!api.isNetworkError(err)) {
          set({ notifications: prev });
          persistCache();
          get().addToast('error', 'Could not mark notifications read');
        }
      }
    },

    applyTaskRealtime: (change) => {
      if (change.eventType === 'DELETE') {
        if (!change.oldId) return;
        set((s) => {
          if (!s.tasks[change.oldId!]) return s;
          const next = { ...s.tasks };
          delete next[change.oldId!];
          return { tasks: next };
        });
        persistCache();
        return;
      }

      const incoming = change.newRecord;
      if (!incoming) return;

      set((s) => {
        if (s.pendingDeletes[incoming.id]) return s;
        const existing = s.tasks[incoming.id];
        if (existing && !isNewerOrEqualTimestamp(incoming.updated_at, existing.updated_at)) {
          return s;
        }
        return {
          tasks: { ...s.tasks, [incoming.id]: incoming },
        };
      });
      persistCache();
    },

    applyNoteRealtime: (change) => {
      if (change.eventType === 'DELETE') {
        if (!change.oldId) return;
        set((s) => {
          if (!s.notes[change.oldId!]) return s;
          const next = { ...s.notes };
          delete next[change.oldId!];
          return { notes: next };
        });
        persistCache();
        return;
      }

      const incoming = change.newRecord;
      if (!incoming) return;

      set((s) => {
        const existing = s.notes[incoming.id];
        if (existing && !isNewerOrEqualTimestamp(incoming.updated_at, existing.updated_at)) {
          return s;
        }
        if (s.noteSaveStatus[incoming.id] === 'saving') {
          return s;
        }
        return {
          notes: { ...s.notes, [incoming.id]: incoming },
        };
      });
      persistCache();
    },

    applyHabitRealtime: (change) => {
      if (change.eventType === 'DELETE') {
        if (!change.oldId) return;
        set((s) => {
          if (!s.habits[change.oldId!]) return s;
          const next = { ...s.habits };
          delete next[change.oldId!];
          return { habits: next };
        });
        persistCache();
        return;
      }

      const incoming = change.newRecord;
      if (!incoming) return;

      set((s) => {
        const existing = s.habits[incoming.id];
        if (existing && !isNewerOrEqualTimestamp(incoming.updated_at, existing.updated_at)) {
          return s;
        }
        return {
          habits: { ...s.habits, [incoming.id]: incoming },
        };
      });
      persistCache();
    },

    applyFocusSessionRealtime: (change) => {
      if (change.eventType === 'DELETE') {
        if (!change.oldId) return;
        set((s) => {
          if (!s.focusSessions[change.oldId!]) return s;
          const next = { ...s.focusSessions };
          delete next[change.oldId!];
          return { focusSessions: next };
        });
        persistCache();
        return;
      }

      const incoming = change.newRecord;
      if (!incoming) return;

      set((s) => {
        if (s.focusSessions[incoming.id]) return s;
        return {
          focusSessions: { ...s.focusSessions, [incoming.id]: incoming },
        };
      });
      persistCache();
    },

    applyNotificationRealtime: (change) => {
      if (change.eventType === 'DELETE') {
        if (!change.oldId) return;
        set((s) => {
          if (!s.notifications[change.oldId!]) return s;
          const next = { ...s.notifications };
          delete next[change.oldId!];
          return { notifications: next };
        });
        persistCache();
        return;
      }

      const incoming = change.newRecord;
      if (!incoming) return;

      set((s) => {
        const existing = s.notifications[incoming.id];
        if (existing && existing.read === incoming.read && existing.message === incoming.message) {
          return s;
        }
        return {
          notifications: { ...s.notifications, [incoming.id]: incoming },
        };
      });
      persistCache();
    },

    flushMutationQueue: async () => {
      const queue = [...get().pendingMutations];
      if (queue.length === 0 || !api.isRemoteUser(get().user)) return;

      set({ syncing: true });
      const remaining: QueuedMutation[] = [];

      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        try {
          if (item.entity === 'task') {
            if (item.action === 'insert') {
              const saved = await api.insertTask(item.record);
              set((s) => ({ tasks: { ...s.tasks, [saved.id]: saved } }));
            } else if (item.action === 'update') {
              const saved = await api.patchTask(item.recordId, item.patch, get().tasks[item.recordId]);
              set((s) => ({ tasks: { ...s.tasks, [saved.id]: saved } }));
            } else if (item.action === 'delete') {
              await api.removeTask(item.recordId);
            }
          } else if (item.entity === 'note') {
            if (item.action === 'insert') {
              const saved = await api.insertNote(item.record);
              set((s) => ({
                notes: { ...s.notes, [saved.id]: saved },
                noteSaveStatus: { ...s.noteSaveStatus, [saved.id]: 'saved' },
              }));
            } else if (item.action === 'update') {
              const saved = await api.patchNote(item.recordId, item.patch, get().notes[item.recordId]);
              set((s) => ({
                notes: { ...s.notes, [saved.id]: saved },
                noteSaveStatus: { ...s.noteSaveStatus, [saved.id]: 'saved' },
              }));
            } else if (item.action === 'delete') {
              await api.removeNote(item.recordId);
            }
          } else if (item.entity === 'habit') {
            if (item.action === 'insert') {
              const saved = await api.insertHabit(item.record);
              set((s) => ({ habits: { ...s.habits, [saved.id]: saved } }));
            } else if (item.action === 'update') {
              const saved = await api.patchHabit(item.recordId, item.patch, get().habits[item.recordId]);
              set((s) => ({ habits: { ...s.habits, [saved.id]: saved } }));
            } else if (item.action === 'delete') {
              await api.removeHabit(item.recordId);
            }
          } else if (item.entity === 'focusSession') {
            if (item.action === 'insert') {
              const saved = await api.insertFocusSession(item.record);
              set((s) => ({ focusSessions: { ...s.focusSessions, [saved.id]: saved } }));
            } else if (item.action === 'delete') {
              await api.removeFocusSession(item.recordId);
            }
          } else if (item.entity === 'notification') {
            if (item.action === 'insert') {
              const saved = await api.insertNotification(item.record);
              set((s) => ({ notifications: { ...s.notifications, [saved.id]: saved } }));
            } else if (item.action === 'markRead') {
              const saved = await api.markNotificationReadRemote(item.recordId, get().notifications[item.recordId]);
              set((s) => ({ notifications: { ...s.notifications, [saved.id]: saved } }));
            }
          }
        } catch (err) {
          if (api.isNetworkError(err)) {
            remaining.push(...queue.slice(i));
            set({ isOnline: false });
            break;
          }
          get().addToast('error', 'Sync conflict on queued change', { detail: getErrorMessage(err) });
        }
      }

      set({ pendingMutations: remaining, syncing: false });
      persistCache();
      if (remaining.length === 0) {
        get().addToast('success', 'Offline changes synced');
      }
    },
  };
});
