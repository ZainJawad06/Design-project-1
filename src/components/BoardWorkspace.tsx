import { useMemo, useState, type FormEvent } from 'react';
import { format, isFuture, isPast, isToday } from 'date-fns';
import {
  Activity,
  ArrowUpDown,
  Calendar as CalendarIcon,
  Database,
  LayoutGrid,
  Plus,
  RefreshCw,
  Search,
  StickyNote,
  WifiOff,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { isEnvSupabaseConfigured, isSupabaseConfigured } from '../lib/supabase';
import { useStore } from '../store/useStore';
import type { BoardView, Priority, TaskFilter, TaskInput, TaskSort } from '../types';
import { CalendarView } from './CalendarView';
import { CatCompanion } from './CatCompanion';
import { ConnectSupabaseModal } from './ConnectSupabaseScreen';
import { NoteCard } from './NoteCard';
import { NotificationBell } from './NotificationBell';
import { TaskCard } from './TaskCard';
import { TaskFormModal } from './TaskFormModal';
import { TrackerView } from './TrackerView';
import { WeightGauge } from './WeightGauge';
import {
  CatJumpIcon,
  CatRestIcon,
  CatRunnerIcon,
  PaletteStrip,
} from './ui/BauhausIllustrations';

const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  med: 1,
  low: 2,
};

const FILTER_TABS: { id: TaskFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'done', label: 'Done' },
];

export function BoardWorkspace() {
  const user = useStore((s) => s.user);
  const tasksMap = useStore((s) => s.tasks);
  const notesMap = useStore((s) => s.notes);
  const habitsMap = useStore((s) => s.habits);
  const focusSessionsMap = useStore((s) => s.focusSessions);
  const loading = useStore((s) => s.loading);
  const syncing = useStore((s) => s.syncing);
  const isOnline = useStore((s) => s.isOnline);
  const pendingMutations = useStore((s) => s.pendingMutations);

  const createTask = useStore((s) => s.createTask);
  const updateTask = useStore((s) => s.updateTask);
  const toggleTaskComplete = useStore((s) => s.toggleTaskComplete);
  const scheduleDeleteTask = useStore((s) => s.scheduleDeleteTask);
  const createNote = useStore((s) => s.createNote);
  const flushMutationQueue = useStore((s) => s.flushMutationQueue);

  const [view, setView] = useState<BoardView>('board');
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [sort, setSort] = useState<TaskSort>('due');
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [modalDefaultDueDate, setModalDefaultDueDate] = useState<string | null>(null);
  const [supabaseModalOpen, setSupabaseModalOpen] = useState(false);
  const [supabaseConnected, setSupabaseConnected] = useState(() =>
    isSupabaseConfigured()
  );

  const allTasks = useMemo(() => Object.values(tasksMap), [tasksMap]);
  const allNotes = useMemo(
    () =>
      Object.values(notesMap).sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [notesMap]
  );
  const allHabits = useMemo(() => Object.values(habitsMap), [habitsMap]);
  const allFocusSessions = useMemo(
    () => Object.values(focusSessionsMap),
    [focusSessionsMap]
  );

  const completedCount = useMemo(
    () => allTasks.filter((t) => t.completed).length,
    [allTasks]
  );

  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const todayFocusMinutes = useMemo(
    () =>
      allFocusSessions
        .filter((s) => s.date === todayKey)
        .reduce((sum, s) => sum + s.minutes, 0),
    [allFocusSessions, todayKey]
  );
  const todayHabitsChecked = useMemo(
    () => allHabits.filter((h) => h.completed_dates.includes(todayKey)).length,
    [allHabits, todayKey]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const t of allTasks) {
      if (t.category && t.category.trim()) {
        set.add(t.category.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allTasks]);

  const filterCounts = useMemo(() => {
    const counts: Record<TaskFilter, number> = {
      all: allTasks.length,
      today: 0,
      upcoming: 0,
      overdue: 0,
      done: 0,
    };
    for (const t of allTasks) {
      if (t.completed) {
        counts.done += 1;
        continue;
      }
      if (t.due_at) {
        const d = new Date(t.due_at);
        if (isToday(d)) counts.today += 1;
        if (isPast(d)) counts.overdue += 1;
        else if (isFuture(d)) counts.upcoming += 1;
      }
    }
    return counts;
  }, [allTasks]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();

    return allTasks
      .filter((t) => {
        if (q && !t.title.toLowerCase().includes(q)) return false;
        if (activeCategory && t.category !== activeCategory) return false;

        if (filter === 'done') return t.completed;
        if (filter === 'today') {
          return !t.completed && Boolean(t.due_at && isToday(new Date(t.due_at)));
        }
        if (filter === 'overdue') {
          return !t.completed && Boolean(t.due_at && isPast(new Date(t.due_at)));
        }
        if (filter === 'upcoming') {
          return !t.completed && Boolean(t.due_at && isFuture(new Date(t.due_at)));
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (sort === 'priority') {
          const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
          if (diff !== 0) return diff;
        }
        const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.MAX_SAFE_INTEGER;
        if (aDue !== bDue) return aDue - bDue;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [allTasks, search, activeCategory, filter, sort]);

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    setQuickError(null);
    if (!quickTitle.trim()) {
      setQuickError('Enter a task title.');
      return;
    }
    const title = quickTitle.trim();
    setQuickTitle('');
    await createTask({
      title,
      priority: 'med',
      category: activeCategory,
    });
  };

  const handleCreateFromModal = async (input: TaskInput) => {
    await createTask(input);
  };

  const handleOpenNewTask = (dateKey: string | null = null) => {
    setModalDefaultDueDate(dateKey);
    setTaskModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#F6F4EE] text-[#111111] px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        {/* Concept-board header matching the reference top section */}
        <header className="flex flex-col gap-6 border-b border-[#BEB8AD] pb-6 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              かんそ・ボード
            </h1>
            <p className="mt-1 font-mono-label text-xs tracking-[0.28em] text-[#333333] uppercase">
              CONCEPT DESIGN · TASKS, CALENDAR &amp; TRACKER
            </p>
            <p className="mt-3 text-xs text-[#777777]">
              <span>
                {user?.isLocal
                  ? 'Saved locally in browser'
                  : 'Synced to Supabase'}
              </span>
              <span aria-hidden="true"> · </span>
              <span>Reminders trigger while this tab is open.</span>
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              {!isOnline || pendingMutations.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void flushMutationQueue()}
                  className="inline-flex items-center gap-1.5 border border-[#111111] bg-[#E6E1D7] px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#111111] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {!isOnline ? (
                    <WifiOff className="h-3.5 w-3.5" />
                  ) : (
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  )}
                  <span>
                    {!isOnline
                      ? 'offline, will sync'
                      : `sync pending (${pendingMutations.length})`}
                  </span>
                </button>
              ) : null}

              <NotificationBell />

              {!isEnvSupabaseConfigured() ? (
                <button
                  type="button"
                  onClick={() => setSupabaseModalOpen(true)}
                  className="inline-flex items-center gap-1.5 border border-[#333333] bg-[#F6F4EE] px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#111111] transition-colors hover:bg-[#E6E1D7] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Database className="h-3.5 w-3.5" />
                  <span>
                    {supabaseConnected ? 'Supabase' : 'Connect Supabase'}
                  </span>
                </button>
              ) : null}
            </div>
          </div>
        </header>

        {/* Centerpiece device-frame concept board */}
        <motion.main
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative mt-10 rounded-[26px] border-2 border-[#111111] bg-[#F6F4EE] p-3 sm:p-6 device-frame-shadow"
        >
          <CatCompanion />
          {/* Inner HUD bar inside the frame */}
          <div className="flex flex-col gap-4 border border-[#BEB8AD] bg-[#F6F4EE] p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="w-full lg:max-w-xs">
              <WeightGauge completed={completedCount} total={allTasks.length} />
            </div>

            {/* Workspace Mode Switcher: Board / Calendar / Tracker */}
            <div
              role="tablist"
              aria-label="Workspace view"
              className="flex flex-wrap items-center gap-1.5 border border-[#BEB8AD] bg-[#E6E1D7] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === 'board'}
                onClick={() => setView('board')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  view === 'board'
                    ? 'bg-[#111111] text-[#F6F4EE]'
                    : 'text-[#333333] hover:text-[#111111]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Board</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={view === 'calendar'}
                onClick={() => setView('calendar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  view === 'calendar'
                    ? 'bg-[#111111] text-[#F6F4EE]'
                    : 'text-[#333333] hover:text-[#111111]'
                }`}
              >
                <CalendarIcon className="h-3.5 w-3.5" />
                <span>Calendar</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={view === 'tracker'}
                onClick={() => setView('tracker')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  view === 'tracker'
                    ? 'bg-[#111111] text-[#F6F4EE]'
                    : 'text-[#333333] hover:text-[#111111]'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Tracker</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <button
                type="button"
                onClick={() => handleOpenNewTask(null)}
                className="inline-flex items-center gap-1.5 border border-[#111111] bg-[#111111] px-4 py-2 font-mono-label text-[11px] uppercase tracking-[0.14em] text-[#F6F4EE] transition-colors hover:bg-[#333333] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Task</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setView('board');
                  void createNote();
                }}
                className="inline-flex items-center gap-1.5 border border-[#111111] bg-[#F6F4EE] px-4 py-2 font-mono-label text-[11px] uppercase tracking-[0.14em] text-[#111111] transition-colors hover:bg-[#E6E1D7] cursor-pointer whitespace-nowrap shrink-0"
              >
                <StickyNote className="h-3.5 w-3.5" />
                <span>New Note</span>
              </button>
            </div>
          </div>

          {view === 'calendar' ? (
            <CalendarView onCreateTaskOnDate={(dateKey) => handleOpenNewTask(dateKey)} />
          ) : view === 'tracker' ? (
            <TrackerView />
          ) : (
            /* BOARD VIEW: Tasks + Polaroid Notes */
            <div className="bg-bauhaus-grid mt-4 grid gap-6 border border-[#BEB8AD] p-3.5 sm:p-6 lg:grid-cols-12">
              {/* TASKS COLUMN */}
              <section aria-labelledby="tasks-heading" className="flex flex-col lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#BEB8AD] pb-3">
                  <div>
                    <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
                      TASK QUEUE
                    </p>
                    <h2 id="tasks-heading" className="font-display text-xl font-bold text-[#111111]">
                      Tasks
                    </h2>
                  </div>
                  <span className="font-dm-mono text-xs text-[#777777] tabular-nums">
                    {filteredTasks.length} shown
                  </span>
                </div>

                {/* Notched task filter tabs */}
                <div
                  role="tablist"
                  aria-label="Filter tasks"
                  className="mt-4 flex flex-wrap items-end gap-1.5 border-b border-[#BEB8AD]"
                >
                  {FILTER_TABS.map((tab) => {
                    const active = filter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setFilter(tab.id)}
                        className={`notched-tab px-3.5 py-2 font-mono-label text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#111111] text-[#F6F4EE]'
                            : 'bg-[#E6E1D7] text-[#333333] hover:bg-[#BEB8AD]'
                        }`}
                      >
                        {tab.label}{' '}
                        <span className="font-dm-mono text-[10px] opacity-80 tabular-nums">
                          {filterCounts[tab.id]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Search & Sort toolbar */}
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#777777]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      aria-label="Search tasks by title"
                      placeholder="Search tasks by title..."
                      className="w-full border border-[#BEB8AD] bg-[#F6F4EE] py-1.5 pr-3 pl-8 text-xs text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setSort((s) => (s === 'due' ? 'priority' : 'due'))}
                    className="inline-flex items-center justify-center gap-1.5 border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#333333] transition-colors hover:border-[#111111] hover:text-[#111111] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    <span>Sort: {sort === 'due' ? 'Due Date' : 'Priority'}</span>
                  </button>
                </div>

                {activeCategory ? (
                  <div className="mt-2.5 flex items-center gap-2 text-xs text-[#333333]">
                    <span className="font-mono-label text-[10px] uppercase tracking-[0.16em] text-[#777777]">
                      CATEGORY FILTER:
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveCategory(null)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#111111] bg-[#111111] px-2.5 py-0.5 font-dm-mono text-[11px] text-[#F6F4EE] cursor-pointer"
                    >
                      <span>{activeCategory}</span>
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : null}

                {/* Inline quick task entry */}
                <form onSubmit={handleQuickAdd} className="mt-3 flex gap-2" noValidate>
                  <input
                    type="text"
                    value={quickTitle}
                    onChange={(e) => {
                      setQuickTitle(e.target.value);
                      if (quickError) setQuickError(null);
                    }}
                    aria-label="Quick add task title"
                    placeholder="Quick add a task..."
                    className="min-w-0 flex-1 border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2 text-sm text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="border border-[#111111] bg-[#E6E1D7] px-3.5 py-2 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#111111] transition-colors hover:bg-[#111111] hover:text-[#F6F4EE] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </form>
                {quickError ? (
                  <p role="alert" className="mt-1 text-xs text-[#111111]">
                    {quickError}
                  </p>
                ) : null}

                {/* Task list */}
                <div className="mt-4 space-y-2.5">
                  {loading && allTasks.length === 0 ? (
                    <div className="space-y-2.5" aria-busy="true" aria-label="Loading tasks">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className="h-14 border border-[#E6E1D7] bg-[#F6F4EE]/80"
                        />
                      ))}
                    </div>
                  ) : filteredTasks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center border border-dashed border-[#BEB8AD] bg-[#F6F4EE]/90 px-4 py-10 text-center">
                      <CatRestIcon className="h-12 w-14" />
                      <p className="mt-2 text-sm font-medium text-[#111111]">
                        No tasks in this view
                      </p>
                      <p className="mt-1 text-xs text-[#777777]">
                        {search || activeCategory
                          ? 'Try clearing your search or category filter.'
                          : 'Add a task above or open the full task editor.'}
                      </p>
                    </div>
                  ) : (
                    filteredTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onToggleComplete={(id) => void toggleTaskComplete(id)}
                        onUpdate={updateTask}
                        onDelete={scheduleDeleteTask}
                        onFilterCategory={(cat) =>
                          setActiveCategory((prev) => (prev === cat ? null : cat))
                        }
                      />
                    ))
                  )}
                </div>
              </section>

              {/* NOTES COLUMN (Polaroids with Tape + Lined Paper) */}
              <section aria-labelledby="notes-heading" className="flex flex-col lg:col-span-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#BEB8AD] pb-3">
                  <div>
                    <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
                      AUTOSAVED SCRATCHPAD
                    </p>
                    <h2 id="notes-heading" className="font-display text-xl font-bold text-[#111111]">
                      Polaroid Notes
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void createNote()}
                    className="font-mono-label text-[11px] uppercase tracking-[0.14em] text-[#111111] underline underline-offset-4 hover:text-[#333333] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + Pin Note
                  </button>
                </div>

                <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
                  {loading && allNotes.length === 0 ? (
                    <div className="h-44 border border-[#E6E1D7] bg-[#F6F4EE]/80" />
                  ) : allNotes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center border border-dashed border-[#BEB8AD] bg-[#F6F4EE]/90 px-4 py-10 text-center">
                      <CatJumpIcon className="h-12 w-14" />
                      <p className="mt-2 text-sm font-medium text-[#111111]">
                        Pin your first Polaroid note
                      </p>
                      <p className="mt-1 text-xs text-[#777777]">
                        Drafts autosave 800ms after typing stops and retry if offline.
                      </p>
                      <button
                        type="button"
                        onClick={() => void createNote()}
                        className="mt-4 border border-[#111111] bg-[#111111] px-4 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.14em] text-[#F6F4EE] hover:bg-[#333333] cursor-pointer"
                      >
                        Create Note
                      </button>
                    </div>
                  ) : (
                    allNotes.map((note) => (
                      <NoteCard key={note.id} note={note} tasks={allTasks} />
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </motion.main>

        {/* Bottom reference concept strip matching SYSTEM / KEYWORDS / COLOR PALETTE */}
        <footer className="mt-8 grid gap-8 border-t border-[#BEB8AD] pt-6 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-mono-label text-[11px] tracking-[0.2em] text-[#777777] uppercase">
              SYSTEM
            </p>
            <div className="mt-4 grid grid-cols-3 border-t border-[#E6E1D7] pt-4 text-center">
              <div className="flex flex-col items-center gap-1.5">
                <CatRunnerIcon className="h-9 w-11" />
                <span className="font-dm-mono text-xs text-[#111111] tabular-nums">
                  {allTasks.length - completedCount} open
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5 border-x border-[#E6E1D7]">
                <CatJumpIcon className="h-9 w-11" />
                <span className="font-dm-mono text-xs text-[#111111] tabular-nums">
                  {todayHabitsChecked}/{allHabits.length} habits
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <CatRestIcon className="h-9 w-11" />
                <span className="font-dm-mono text-xs text-[#111111] tabular-nums">
                  {todayFocusMinutes}m focus
                </span>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 md:border-l md:border-[#E6E1D7] md:pl-8">
            <p className="font-mono-label text-[11px] tracking-[0.2em] text-[#777777] uppercase">
              CATEGORIES
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveCategory(null);
                  setView('board');
                }}
                className={`rounded-full border px-3 py-0.5 text-[11px] transition-colors cursor-pointer ${
                  activeCategory === null
                    ? 'border-[#111111] bg-[#111111] text-[#F6F4EE]'
                    : 'border-[#BEB8AD] text-[#333333] hover:border-[#111111]'
                }`}
              >
                All
              </button>
              {categories.length === 0 ? (
                <span className="text-xs text-[#777777]">
                  Add a category chip to any task to filter here.
                </span>
              ) : (
                categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setActiveCategory((prev) => (prev === cat ? null : cat));
                      setView('board');
                    }}
                    className={`rounded-full border px-3 py-0.5 text-[11px] transition-colors cursor-pointer ${
                      activeCategory === cat
                        ? 'border-[#111111] bg-[#111111] text-[#F6F4EE]'
                        : 'border-[#BEB8AD] text-[#333333] hover:border-[#111111]'
                    }`}
                  >
                    {cat}
                  </button>
                ))
              )}
            </div>

            <div className="mt-6">
              <p className="mb-3 font-mono-label text-[11px] tracking-[0.2em] text-[#777777] uppercase">
                COLOR PALETTE
              </p>
              <PaletteStrip />
            </div>
          </div>
        </footer>
      </div>

      <TaskFormModal
        open={taskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setModalDefaultDueDate(null);
        }}
        onSubmit={handleCreateFromModal}
        initialCategories={categories}
        defaultDueDate={modalDefaultDueDate}
      />

      <ConnectSupabaseModal
        open={supabaseModalOpen}
        onClose={() => setSupabaseModalOpen(false)}
        onConnected={() => setSupabaseConnected(isSupabaseConfigured())}
      />
    </div>
  );
}
