export type Priority = 'low' | 'med' | 'high';

export type TaskFilter = 'all' | 'today' | 'upcoming' | 'overdue' | 'done';

export type TaskSort = 'due' | 'priority';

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
