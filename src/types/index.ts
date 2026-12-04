export type Priority = 'low' | 'med' | 'high';

export type TaskFilter = 'all' | 'today' | 'upcoming' | 'overdue' | 'done';

export type TaskSort = 'due' | 'priority';

export type BoardView = 'board' | 'calendar' | 'tracker';

export type TapeColor = 'linen' | 'stone' | 'slate' | 'charcoal' | 'ink';

export type NoteSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export type NotificationType = 'reminder' | 'overdue' | 'info' | 'sync';

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  priority: Priority;
  category: string | null;
  due_at: string | null;
  remind_at: string | null;
  reminded_at: string | null;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskInput {
  title: string;
  description?: string | null;
  priority?: Priority;
  category?: string | null;
  due_at?: string | null;
  remind_at?: string | null;
}

export interface TaskPatch {
  title?: string;
  description?: string | null;
  priority?: Priority;
  category?: string | null;
  due_at?: string | null;
  remind_at?: string | null;
  reminded_at?: string | null;
  completed?: boolean;
  completed_at?: string | null;
}

export interface Note {
  id: string;
  user_id: string;
  task_id: string | null;
  title: string;
  body: string;
  tape_color: TapeColor;
  created_at: string;
  updated_at: string;
}

export interface NoteInput {
  title?: string;
  body?: string;
  task_id?: string | null;
  tape_color?: TapeColor;
}

export interface NotePatch {
  title?: string;
  body?: string;
  task_id?: string | null;
  tape_color?: TapeColor;
}

export interface Habit {
  id: string;
  user_id: string;
  title: string;
  category: string | null;
  target_per_week: number;
  completed_dates: string[];
  created_at: string;
  updated_at: string;
}

export interface HabitInput {
  title: string;
  category?: string | null;
  target_per_week?: number;
}

export interface HabitPatch {
  title?: string;
  category?: string | null;
  target_per_week?: number;
  completed_dates?: string[];
}

export interface FocusSession {
  id: string;
  user_id: string;
  task_id: string | null;
  label: string;
  minutes: number;
  date: string;
  created_at: string;
}

export interface FocusSessionInput {
  task_id?: string | null;
  label: string;
  minutes: number;
  date?: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  task_id: string | null;
  type: NotificationType;
  message: string;
  read: boolean;
  created_at: string;
}

export interface AuthUser {
  id: string;
  email: string | null;
  isLocal?: boolean;
}

export type ToastKind = 'info' | 'success' | 'error' | 'reminder' | 'undo';

export interface ToastItem {
  id: string;
  kind: ToastKind;
  message: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs: number;
}

export type QueuedMutation =
  | {
      id: string;
      entity: 'task';
      action: 'insert';
      record: Task;
    }
  | {
      id: string;
      entity: 'task';
      action: 'update';
      recordId: string;
      patch: TaskPatch;
    }
  | {
      id: string;
      entity: 'task';
      action: 'delete';
      recordId: string;
    }
  | {
      id: string;
      entity: 'note';
      action: 'insert';
      record: Note;
    }
  | {
      id: string;
      entity: 'note';
      action: 'update';
      recordId: string;
      patch: NotePatch;
    }
  | {
      id: string;
      entity: 'note';
      action: 'delete';
      recordId: string;
    }
  | {
      id: string;
      entity: 'habit';
      action: 'insert';
      record: Habit;
    }
  | {
      id: string;
      entity: 'habit';
      action: 'update';
      recordId: string;
      patch: HabitPatch;
    }
  | {
      id: string;
      entity: 'habit';
      action: 'delete';
      recordId: string;
    }
  | {
      id: string;
      entity: 'focusSession';
      action: 'insert';
      record: FocusSession;
    }
  | {
      id: string;
      entity: 'focusSession';
      action: 'delete';
      recordId: string;
    }
  | {
      id: string;
      entity: 'notification';
      action: 'insert';
      record: AppNotification;
    }
  | {
      id: string;
      entity: 'notification';
      action: 'markRead';
      recordId: string;
    };

export interface RealtimeChange<T> {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  newRecord: T | null;
  oldId: string | null;
}
