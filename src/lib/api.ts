import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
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
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val) {
    const fn = (val as { toDate: () => Date }).toDate;
    return fn().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function sanitizeCompletedDates(dates: unknown): string[] {
  if (!Array.isArray(dates)) return [];
  const valid = dates
    .filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .slice(-366);
  return Array.from(new Set(valid)).sort();
}

function mapTaskDoc(snap: QueryDocumentSnapshot<DocumentData>): Task {
  const data = snap.data({ serverTimestamps: 'estimate' });
  return {
    id: snap.id,
    user_id: String(data.user_id ?? ''),
    title: String(data.title ?? ''),
    description: typeof data.description === 'string' ? data.description : null,
    priority: (data.priority as Priority) ?? 'med',
    category: typeof data.category === 'string' ? data.category : null,
    due_at: typeof data.due_at === 'string' ? data.due_at : null,
    remind_at: typeof data.remind_at === 'string' ? data.remind_at : null,
    reminded_at: typeof data.reminded_at === 'string' ? data.reminded_at : null,
    completed: Boolean(data.completed),
    completed_at: typeof data.completed_at === 'string' ? data.completed_at : null,
    created_at: toIsoString(data.created_at),
    updated_at: toIsoString(data.updated_at),
  };
}

function mapNoteDoc(snap: QueryDocumentSnapshot<DocumentData>): Note {
  const data = snap.data({ serverTimestamps: 'estimate' });
  return {
    id: snap.id,
    user_id: String(data.user_id ?? ''),
    task_id: typeof data.task_id === 'string' ? data.task_id : null,
    title: String(data.title ?? ''),
    body: String(data.body ?? ''),
    tape_color: (data.tape_color as TapeColor) ?? 'stone',
    created_at: toIsoString(data.created_at),
    updated_at: toIsoString(data.updated_at),
  };
}

function mapHabitDoc(snap: QueryDocumentSnapshot<DocumentData>): Habit {
  const data = snap.data({ serverTimestamps: 'estimate' });
  const rawTarget = Number(data.target_per_week ?? 5);
  const target = Number.isFinite(rawTarget)
    ? Math.min(7, Math.max(1, Math.round(rawTarget)))
    : 5;
  return {
    id: snap.id,
    user_id: String(data.user_id ?? ''),
    title: String(data.title ?? ''),
    category: typeof data.category === 'string' ? data.category : null,
    target_per_week: target,
    completed_dates: sanitizeCompletedDates(data.completed_dates),
    created_at: toIsoString(data.created_at),
    updated_at: toIsoString(data.updated_at),
  };
}

function mapFocusSessionDoc(
  snap: QueryDocumentSnapshot<DocumentData>
): FocusSession {
  const data = snap.data({ serverTimestamps: 'estimate' });
  const rawMinutes = Number(data.minutes ?? 25);
  const minutes = Number.isFinite(rawMinutes)
    ? Math.min(240, Math.max(1, Math.round(rawMinutes)))
    : 25;
  return {
    id: snap.id,
    user_id: String(data.user_id ?? ''),
    task_id: typeof data.task_id === 'string' ? data.task_id : null,
    label: String(data.label ?? 'Focus'),
    minutes,
    date: typeof data.date === 'string' ? data.date : new Date().toISOString().slice(0, 10),
    created_at: toIsoString(data.created_at),
  };
}

function mapNotificationDoc(
  snap: QueryDocumentSnapshot<DocumentData>
): AppNotification {
  const data = snap.data({ serverTimestamps: 'estimate' });
  return {
    id: snap.id,
    user_id: String(data.user_id ?? ''),
    task_id: typeof data.task_id === 'string' ? data.task_id : null,
    type: (data.type as NotificationType) ?? 'info',
    message: String(data.message ?? ''),
    read: Boolean(data.read),
    created_at: toIsoString(data.created_at),
  };
}

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message: unknown }).message).toLowerCase();
    return (
      msg.includes('client is offline') ||
      msg.includes('unavailable') ||
      msg.includes('networkerror') ||
      msg.includes('failed to fetch')
    );
  }
  return false;
}

export async function getSessionUser(): Promise<AuthUser | null> {
  await auth.authStateReady();
  const user = auth.currentUser;
  return user ? { id: user.uid, email: user.email ?? null } : null;
}

export function subscribeAuthState(
  callback: (user: AuthUser | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    callback(user ? { id: user.uid, email: user.email ?? null } : null);
  });
}

export async function signInWithGoogle(): Promise<AuthUser> {
  const credential = await signInWithPopup(auth, googleAuthProvider);
  const user = credential.user;
  return { id: user.uid, email: user.email ?? null };
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

// Tasks
export async function fetchTasks(): Promise<Task[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'tasks';
  try {
    const q = query(collection(db, path), where('user_id', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapTaskDoc)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function insertTask(task: Task): Promise<Task> {
  const path = `tasks/${task.id}`;
  const title = clampString(task.title, 240);
  if (!title) {
    throw new Error('Task title is required.');
  }
  const payload = {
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
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'tasks', task.id), payload);
    const nowIso = new Date().toISOString();
    return {
      ...task,
      title: payload.title,
      description: payload.description,
      category: payload.category,
      due_at: payload.due_at,
      remind_at: payload.remind_at,
      reminded_at: payload.reminded_at,
      completed_at: payload.completed_at,
      updated_at: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function patchTask(
  id: string,
  patch: TaskPatch,
  currentTask?: Task
): Promise<Task> {
  const path = `tasks/${id}`;
  const sanitizedPatch: Record<string, unknown> = {
    updated_at: serverTimestamp(),
  };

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

  try {
    await updateDoc(doc(db, 'tasks', id), sanitizedPatch);
    const nowIso = new Date().toISOString();
    return {
      ...(currentTask as Task),
      ...patch,
      updated_at: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeTask(id: string): Promise<void> {
  const path = `tasks/${id}`;
  try {
    await deleteDoc(doc(db, 'tasks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Notes
export async function fetchNotes(): Promise<Note[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'notes';
  try {
    const q = query(collection(db, path), where('user_id', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapNoteDoc)
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function insertNote(note: Note): Promise<Note> {
  const path = `notes/${note.id}`;
  const payload = {
    user_id: note.user_id,
    task_id: clampNullableString(note.task_id, 128),
    title: note.title.slice(0, 200),
    body: note.body.slice(0, 10000),
    tape_color: note.tape_color,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'notes', note.id), payload);
    return {
      ...note,
      title: payload.title,
      body: payload.body,
      task_id: payload.task_id,
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function patchNote(
  id: string,
  patch: NotePatch,
  currentNote?: Note
): Promise<Note> {
  const path = `notes/${id}`;
  const sanitizedPatch: Record<string, unknown> = {
    updated_at: serverTimestamp(),
  };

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

  try {
    await updateDoc(doc(db, 'notes', id), sanitizedPatch);
    return {
      ...(currentNote as Note),
      ...patch,
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeNote(id: string): Promise<void> {
  const path = `notes/${id}`;
  try {
    await deleteDoc(doc(db, 'notes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Habits
export async function fetchHabits(): Promise<Habit[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'habits';
  try {
    const q = query(collection(db, path), where('user_id', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapHabitDoc)
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function insertHabit(habit: Habit): Promise<Habit> {
  const path = `habits/${habit.id}`;
  const title = clampString(habit.title, 120);
  if (!title) {
    throw new Error('Habit title is required.');
  }
  const target = Math.min(7, Math.max(1, Math.round(habit.target_per_week)));
  const completedDates = sanitizeCompletedDates(habit.completed_dates);
  const payload = {
    user_id: habit.user_id,
    title,
    category: clampNullableString(habit.category, 64),
    target_per_week: target,
    completed_dates: completedDates,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'habits', habit.id), payload);
    return {
      ...habit,
      title: payload.title,
      category: payload.category,
      target_per_week: payload.target_per_week,
      completed_dates: payload.completed_dates,
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function patchHabit(
  id: string,
  patch: HabitPatch,
  currentHabit?: Habit
): Promise<Habit> {
  const path = `habits/${id}`;
  const sanitizedPatch: Record<string, unknown> = {
    updated_at: serverTimestamp(),
  };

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

  try {
    await updateDoc(doc(db, 'habits', id), sanitizedPatch);
    return {
      ...(currentHabit as Habit),
      ...patch,
      updated_at: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeHabit(id: string): Promise<void> {
  const path = `habits/${id}`;
  try {
    await deleteDoc(doc(db, 'habits', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Focus Sessions
export async function fetchFocusSessions(): Promise<FocusSession[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'focus_sessions';
  try {
    const q = query(collection(db, path), where('user_id', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapFocusSessionDoc)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function insertFocusSession(
  session: FocusSession
): Promise<FocusSession> {
  const path = `focus_sessions/${session.id}`;
  const label = clampString(session.label, 120) || 'Focus';
  const minutes = Math.min(240, Math.max(1, Math.round(session.minutes)));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(session.date)
    ? session.date
    : new Date().toISOString().slice(0, 10);

  const payload = {
    user_id: session.user_id,
    task_id: clampNullableString(session.task_id, 128),
    label,
    minutes,
    date,
    created_at: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'focus_sessions', session.id), payload);
    return {
      ...session,
      label: payload.label,
      minutes: payload.minutes,
      date: payload.date,
      task_id: payload.task_id,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFocusSession(id: string): Promise<void> {
  const path = `focus_sessions/${id}`;
  try {
    await deleteDoc(doc(db, 'focus_sessions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Notifications
export async function fetchNotifications(): Promise<AppNotification[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'notifications';
  try {
    const q = query(collection(db, path), where('user_id', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapNotificationDoc)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .slice(0, 50);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function insertNotification(
  notification: AppNotification
): Promise<AppNotification> {
  const path = `notifications/${notification.id}`;
  const message = clampString(notification.message, 400);
  const payload = {
    user_id: notification.user_id,
    task_id: clampNullableString(notification.task_id, 128),
    type: notification.type,
    message,
    read: Boolean(notification.read),
    created_at: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'notifications', notification.id), payload);
    return {
      ...notification,
      message,
      task_id: payload.task_id,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationReadRemote(
  id: string,
  current?: AppNotification
): Promise<AppNotification> {
  const path = `notifications/${id}`;
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
    return {
      ...(current as AppNotification),
      read: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsReadRemote(
  userId: string,
  unreadIds: string[]
): Promise<void> {
  if (unreadIds.length === 0) return;
  const path = `notifications`;
  try {
    const batch = writeBatch(db);
    for (const id of unreadIds) {
      batch.update(doc(db, 'notifications', id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${path} (user=${userId})`
    );
  }
}

// Realtime Firestore onSnapshot subscriptions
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
  const unsubTasks = onSnapshot(
    query(collection(db, 'tasks'), where('user_id', '==', userId)),
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'removed') {
          handlers.onTask({
            eventType: 'DELETE',
            newRecord: null,
            oldId: change.doc.id,
          });
        } else {
          handlers.onTask({
            eventType: change.type === 'added' ? 'INSERT' : 'UPDATE',
            newRecord: mapTaskDoc(change.doc),
            oldId: null,
          });
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'tasks');
    }
  );

  const unsubNotes = onSnapshot(
    query(collection(db, 'notes'), where('user_id', '==', userId)),
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'removed') {
          handlers.onNote({
            eventType: 'DELETE',
            newRecord: null,
            oldId: change.doc.id,
          });
        } else {
          handlers.onNote({
            eventType: change.type === 'added' ? 'INSERT' : 'UPDATE',
            newRecord: mapNoteDoc(change.doc),
            oldId: null,
          });
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notes');
    }
  );

  const unsubHabits = onSnapshot(
    query(collection(db, 'habits'), where('user_id', '==', userId)),
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'removed') {
          handlers.onHabit({
            eventType: 'DELETE',
            newRecord: null,
            oldId: change.doc.id,
          });
        } else {
          handlers.onHabit({
            eventType: change.type === 'added' ? 'INSERT' : 'UPDATE',
            newRecord: mapHabitDoc(change.doc),
            oldId: null,
          });
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'habits');
    }
  );

  const unsubFocus = onSnapshot(
    query(collection(db, 'focus_sessions'), where('user_id', '==', userId)),
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'removed') {
          handlers.onFocusSession({
            eventType: 'DELETE',
            newRecord: null,
            oldId: change.doc.id,
          });
        } else {
          handlers.onFocusSession({
            eventType: change.type === 'added' ? 'INSERT' : 'UPDATE',
            newRecord: mapFocusSessionDoc(change.doc),
            oldId: null,
          });
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'focus_sessions');
    }
  );

  const unsubNotifications = onSnapshot(
    query(collection(db, 'notifications'), where('user_id', '==', userId)),
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'removed') {
          handlers.onNotification({
            eventType: 'DELETE',
            newRecord: null,
            oldId: change.doc.id,
          });
        } else {
          handlers.onNotification({
            eventType: change.type === 'added' ? 'INSERT' : 'UPDATE',
            newRecord: mapNotificationDoc(change.doc),
            oldId: null,
          });
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
  );

  return () => {
    unsubTasks();
    unsubNotes();
    unsubHabits();
    unsubFocus();
    unsubNotifications();
  };
}
