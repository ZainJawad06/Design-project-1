import { getSupabase, isSupabaseConfigured } from './supabase';
import type {
  AppNotification,
  AuthUser,
  FocusSession,
  Habit,
  HabitPatch,
  Note,
  NotePatch,
  NotificationType,
  Priority,
  RealtimeChange,
  TapeColor,
  Task,
  TaskPatch,
} from '../types';

function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function clampNullableString(
  value: string | null | undefined,
  maxLength: number
): string | null {
  if (!value) return null;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : null;
}

function toIsoString(val: unknown): string {
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function sanitizeCompletedDates(dates: unknown): string[] {
  if (!Array.isArray(dates)) return [];
  const valid = dates
    .filter(
      (d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
    )
    .slice(-366);
  return Array.from(new Set(valid)).sort();
}

function mapTaskRow(row: Record<string, unknown>): Task {
  return {
    id: String(row.id),
    user_id: String(row.user_id ?? ''),
    title: String(row.title ?? ''),
    description: typeof row.description === 'string' ? row.description : null,
    priority: (row.priority as Priority) ?? 'med',
    category: typeof row.category === 'string' ? row.category : null,
    due_at: typeof row.due_at === 'string' ? row.due_at : null,
    remind_at: typeof row.remind_at === 'string' ? row.remind_at : null,
    reminded_at: typeof row.reminded_at === 'string' ? row.reminded_at : null,
    completed: Boolean(row.completed),
    completed_at:
      typeof row.completed_at === 'string' ? row.completed_at : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

function mapNoteRow(row: Record<string, unknown>): Note {
  return {
    id: String(row.id),
    user_id: String(row.user_id ?? ''),
    task_id: typeof row.task_id === 'string' ? row.task_id : null,
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    tape_color: (row.tape_color as TapeColor) ?? 'stone',
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

function mapHabitRow(row: Record<string, unknown>): Habit {
  const rawTarget = Number(row.target_per_week ?? 5);
  const target = Number.isFinite(rawTarget)
    ? Math.min(7, Math.max(1, Math.round(rawTarget)))
    : 5;
  return {
    id: String(row.id),
    user_id: String(row.user_id ?? ''),
    title: String(row.title ?? ''),
    category: typeof row.category === 'string' ? row.category : null,
    target_per_week: target,
    completed_dates: sanitizeCompletedDates(row.completed_dates),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
}

function mapFocusSessionRow(row: Record<string, unknown>): FocusSession {
  const rawMinutes = Number(row.minutes ?? 25);
  const minutes = Number.isFinite(rawMinutes)
    ? Math.min(240, Math.max(1, Math.round(rawMinutes)))
    : 25;
  return {
    id: String(row.id),
    user_id: String(row.user_id ?? ''),
    task_id: typeof row.task_id === 'string' ? row.task_id : null,
    label: String(row.label ?? 'Focus'),
    minutes,
    date:
      typeof row.date === 'string'
        ? row.date
        : new Date().toISOString().slice(0, 10),
    created_at: toIsoString(row.created_at),
  };
}

function mapNotificationRow(row: Record<string, unknown>): AppNotification {
  return {
    id: String(row.id),
    user_id: String(row.user_id ?? ''),
    task_id: typeof row.task_id === 'string' ? row.task_id : null,
    type: (row.type as NotificationType) ?? 'info',
    message: String(row.message ?? ''),
    read: Boolean(row.read),
    created_at: toIsoString(row.created_at),
  };
}

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message: unknown }).message).toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network request failed') ||
      msg.includes('load failed')
    );
  }
  return false;
}

export const LOCAL_WORKSPACE_ID = 'local_workspace';

export function isRemoteUser(user: AuthUser | null): boolean {
  return Boolean(user && !user.isLocal && isSupabaseConfigured());
}

async function getCurrentUserId(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = getSupabase();
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

export async function ensureWorkspaceUser(): Promise<{
  user: AuthUser;
  warning?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { user: { id: LOCAL_WORKSPACE_ID, email: null, isLocal: true } };
  }
  const supabase = getSupabase();
  const { data: sessionData, error: sessionErr } =
    await supabase.auth.getSession();
  if (sessionErr) {
    return {
      user: { id: LOCAL_WORKSPACE_ID, email: null, isLocal: true },
      warning: sessionErr.message,
    };
  }
  if (sessionData.session?.user) {
    const u = sessionData.session.user;
    return {
      user: { id: u.id, email: u.email ?? null, isLocal: false },
    };
  }

  const { data: anonData, error: anonErr } =
    await supabase.auth.signInAnonymously();
  if (anonErr || !anonData.user) {
    return {
      user: { id: LOCAL_WORKSPACE_ID, email: null, isLocal: true },
      warning:
        anonErr?.message ??
        'Enable Anonymous Sign-Ins in Supabase Authentication Providers to sync without a login page.',
    };
  }

  return {
    user: {
      id: anonData.user.id,
      email: anonData.user.email ?? null,
      isLocal: false,
    },
  };
}

export function subscribeAuthState(
  callback: (user: AuthUser | null) => void
): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const supabase = getSupabase();
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    const user = session?.user;
    callback(
      user ? { id: user.id, email: user.email ?? null, isLocal: false } : null
    );
  });
  return () => {
    data.subscription.unsubscribe();
  };
}

// Tasks
export async function fetchTasks(): Promise<Task[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapTaskRow(row as Record<string, unknown>));
}

export async function insertTask(task: Task): Promise<Task> {
  const title = clampString(task.title, 240);
  if (!title) throw new Error('Task title is required.');

  const supabase = getSupabase();
  const payload = {
    id: task.id,
    user_id: task.user_id,
    title,
    description: clampNullableString(task.description, 2000),
    priority: task.priority,
    category: clampNullableString(task.category, 64),
    due_at: clampNullableString(task.due_at, 64),
    remind_at: clampNullableString(task.remind_at, 64),
    reminded_at: clampNullableString(task.reminded_at, 64),
    completed: Boolean(task.completed),
    completed_at: clampNullableString(task.completed_at, 64),
  };

  const { data, error } = await supabase
    .from('tasks')
    .insert(payload)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapTaskRow(data as Record<string, unknown>);
}

export async function patchTask(
  id: string,
  patch: TaskPatch,
  _currentTask?: Task
): Promise<Task> {
  const sanitizedPatch: Record<string, unknown> = {};

  if (patch.title !== undefined) {
    const title = clampString(patch.title, 240);
    if (!title) throw new Error('Task title is required.');
    sanitizedPatch.title = title;
  }
  if (patch.description !== undefined) {
    sanitizedPatch.description = clampNullableString(patch.description, 2000);
  }
  if (patch.priority !== undefined) {
    sanitizedPatch.priority = patch.priority;
  }
  if (patch.category !== undefined) {
    sanitizedPatch.category = clampNullableString(patch.category, 64);
  }
  if (patch.due_at !== undefined) {
    sanitizedPatch.due_at = clampNullableString(patch.due_at, 64);
  }
  if (patch.remind_at !== undefined) {
    sanitizedPatch.remind_at = clampNullableString(patch.remind_at, 64);
  }
  if (patch.reminded_at !== undefined) {
    sanitizedPatch.reminded_at = clampNullableString(patch.reminded_at, 64);
  }
  if (patch.completed !== undefined) {
    sanitizedPatch.completed = Boolean(patch.completed);
  }
  if (patch.completed_at !== undefined) {
    sanitizedPatch.completed_at = clampNullableString(patch.completed_at, 64);
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('tasks')
    .update(sanitizedPatch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapTaskRow(data as Record<string, unknown>);
}

export async function removeTask(id: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('tasks').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Notes
export async function fetchNotes(): Promise<Note[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('notes')
    .select('*')
    .eq('user_id', uid)
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapNoteRow(row as Record<string, unknown>));
}

export async function insertNote(note: Note): Promise<Note> {
  const supabase = getSupabase();
  const payload = {
    id: note.id,
    user_id: note.user_id,
    task_id: clampNullableString(note.task_id, 128),
    title: note.title.slice(0, 200),
    body: note.body.slice(0, 10000),
    tape_color: note.tape_color,
  };

  const { data, error } = await supabase
    .from('notes')
    .insert(payload)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapNoteRow(data as Record<string, unknown>);
}

export async function patchNote(
  id: string,
  patch: NotePatch,
  _currentNote?: Note
): Promise<Note> {
  const sanitizedPatch: Record<string, unknown> = {};

  if (patch.title !== undefined) {
    sanitizedPatch.title = patch.title.slice(0, 200);
  }
  if (patch.body !== undefined) {
    sanitizedPatch.body = patch.body.slice(0, 10000);
  }
  if (patch.task_id !== undefined) {
    sanitizedPatch.task_id = clampNullableString(patch.task_id, 128);
  }
  if (patch.tape_color !== undefined) {
    sanitizedPatch.tape_color = patch.tape_color;
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('notes')
    .update(sanitizedPatch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapNoteRow(data as Record<string, unknown>);
}

export async function removeNote(id: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('notes').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Habits
export async function fetchHabits(): Promise<Habit[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('habits')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => mapHabitRow(row as Record<string, unknown>));
}

export async function insertHabit(habit: Habit): Promise<Habit> {
  const title = clampString(habit.title, 120);
  if (!title) throw new Error('Habit title is required.');

  const supabase = getSupabase();
  const payload = {
    id: habit.id,
    user_id: habit.user_id,
    title,
    category: clampNullableString(habit.category, 64),
    target_per_week: Math.min(7, Math.max(1, Math.round(habit.target_per_week))),
    completed_dates: sanitizeCompletedDates(habit.completed_dates),
  };

  const { data, error } = await supabase
    .from('habits')
    .insert(payload)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapHabitRow(data as Record<string, unknown>);
}

export async function patchHabit(
  id: string,
  patch: HabitPatch,
  _currentHabit?: Habit
): Promise<Habit> {
  const sanitizedPatch: Record<string, unknown> = {};

  if (patch.title !== undefined) {
    const title = clampString(patch.title, 120);
    if (!title) throw new Error('Habit title is required.');
    sanitizedPatch.title = title;
  }
  if (patch.category !== undefined) {
    sanitizedPatch.category = clampNullableString(patch.category, 64);
  }
  if (patch.target_per_week !== undefined) {
    sanitizedPatch.target_per_week = Math.min(
      7,
      Math.max(1, Math.round(patch.target_per_week))
    );
  }
  if (patch.completed_dates !== undefined) {
    sanitizedPatch.completed_dates = sanitizeCompletedDates(patch.completed_dates);
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('habits')
    .update(sanitizedPatch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapHabitRow(data as Record<string, unknown>);
}

export async function removeHabit(id: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('habits').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Focus Sessions
export async function fetchFocusSessions(): Promise<FocusSession[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('focus_sessions')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) =>
    mapFocusSessionRow(row as Record<string, unknown>)
  );
}

export async function insertFocusSession(
  session: FocusSession
): Promise<FocusSession> {
  const label = clampString(session.label, 120) || 'Focus';
  const minutes = Math.min(240, Math.max(1, Math.round(session.minutes)));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(session.date)
    ? session.date
    : new Date().toISOString().slice(0, 10);

  const supabase = getSupabase();
  const payload = {
    id: session.id,
    user_id: session.user_id,
    task_id: clampNullableString(session.task_id, 128),
    label,
    minutes,
    date,
  };

  const { data, error } = await supabase
    .from('focus_sessions')
    .insert(payload)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapFocusSessionRow(data as Record<string, unknown>);
}

export async function removeFocusSession(id: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('focus_sessions').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Notifications
export async function fetchNotifications(): Promise<AppNotification[]> {
  const uid = await getCurrentUserId();
  if (!uid) return [];
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) =>
    mapNotificationRow(row as Record<string, unknown>)
  );
}

export async function insertNotification(
  notification: AppNotification
): Promise<AppNotification> {
  const supabase = getSupabase();
  const payload = {
    id: notification.id,
    user_id: notification.user_id,
    task_id: clampNullableString(notification.task_id, 128),
    type: notification.type,
    message: clampString(notification.message, 400),
    read: Boolean(notification.read),
  };

  const { data, error } = await supabase
    .from('notifications')
    .insert(payload)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapNotificationRow(data as Record<string, unknown>);
}

export async function markNotificationReadRemote(
  id: string,
  _current?: AppNotification
): Promise<AppNotification> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapNotificationRow(data as Record<string, unknown>);
}

export async function markAllNotificationsReadRemote(
  userId: string,
  unreadIds: string[]
): Promise<void> {
  if (unreadIds.length === 0) return;
  const supabase = getSupabase();
  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', userId)
    .in('id', unreadIds);
  if (error) throw new Error(error.message);
}

// Realtime Supabase postgres_changes subscriptions
export function subscribeBoardRealtime(
  userId: string,
  handlers: {
    onTask: (change: RealtimeChange<Task>) => void;
    onNote: (change: RealtimeChange<Note>) => void;
    onHabit: (change: RealtimeChange<Habit>) => void;
    onFocusSession: (change: RealtimeChange<FocusSession>) => void;
    onNotification: (change: RealtimeChange<AppNotification>) => void;
  }
): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const supabase = getSupabase();

  const handlePayload = <T>(
    payload: {
      eventType: 'INSERT' | 'UPDATE' | 'DELETE';
      new: Record<string, unknown>;
      old: Record<string, unknown>;
    },
    mapper: (row: Record<string, unknown>) => T,
    cb: (change: RealtimeChange<T>) => void
  ) => {
    if (payload.eventType === 'DELETE') {
      const oldId = payload.old?.id ? String(payload.old.id) : null;
      cb({ eventType: 'DELETE', newRecord: null, oldId });
      return;
    }
    if (payload.new && Object.keys(payload.new).length > 0) {
      cb({
        eventType: payload.eventType,
        newRecord: mapper(payload.new),
        oldId: null,
      });
    }
  };

  const channel = supabase
    .channel(`kanso-board-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'tasks',
        filter: `user_id=eq.${userId}`,
      },
      (payload) =>
        handlePayload(
          payload as unknown as {
            eventType: 'INSERT' | 'UPDATE' | 'DELETE';
            new: Record<string, unknown>;
            old: Record<string, unknown>;
          },
          mapTaskRow,
          handlers.onTask
        )
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notes',
        filter: `user_id=eq.${userId}`,
      },
      (payload) =>
        handlePayload(
          payload as unknown as {
            eventType: 'INSERT' | 'UPDATE' | 'DELETE';
            new: Record<string, unknown>;
            old: Record<string, unknown>;
          },
          mapNoteRow,
          handlers.onNote
        )
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'habits',
        filter: `user_id=eq.${userId}`,
      },
      (payload) =>
        handlePayload(
          payload as unknown as {
            eventType: 'INSERT' | 'UPDATE' | 'DELETE';
            new: Record<string, unknown>;
            old: Record<string, unknown>;
          },
          mapHabitRow,
          handlers.onHabit
        )
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'focus_sessions',
        filter: `user_id=eq.${userId}`,
      },
      (payload) =>
        handlePayload(
          payload as unknown as {
            eventType: 'INSERT' | 'UPDATE' | 'DELETE';
            new: Record<string, unknown>;
            old: Record<string, unknown>;
          },
          mapFocusSessionRow,
          handlers.onFocusSession
        )
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      (payload) =>
        handlePayload(
          payload as unknown as {
            eventType: 'INSERT' | 'UPDATE' | 'DELETE';
            new: Record<string, unknown>;
            old: Record<string, unknown>;
          },
          mapNotificationRow,
          handlers.onNotification
        )
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
