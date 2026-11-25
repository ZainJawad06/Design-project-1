import { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus, Check } from 'lucide-react';
import { useStore } from '../store/useStore';
import type { Task } from '../types';
import { TaskCard } from './TaskCard';
import { CatRestIcon } from './ui/BauhausIllustrations';

interface CalendarViewProps {
  onCreateTaskOnDate: (dateKey: string) => void;
}

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function toLocalDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return format(d, 'yyyy-MM-dd');
}

export function CalendarView({ onCreateTaskOnDate }: CalendarViewProps) {
  const tasksMap = useStore((s) => s.tasks);
  const habitsMap = useStore((s) => s.habits);
  const focusSessionsMap = useStore((s) => s.focusSessions);
  const toggleTaskComplete = useStore((s) => s.toggleTaskComplete);
  const updateTask = useStore((s) => s.updateTask);
  const scheduleDeleteTask = useStore((s) => s.scheduleDeleteTask);
  const toggleHabitDate = useStore((s) => s.toggleHabitDate);

  const [currentMonth, setCurrentMonth] = useState<Date>(() => startOfMonth(new Date()));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() =>
    format(new Date(), 'yyyy-MM-dd')
  );

  const allTasks = useMemo(() => Object.values(tasksMap), [tasksMap]);
  const allHabits = useMemo(() => Object.values(habitsMap), [habitsMap]);
  const allFocusSessions = useMemo(
    () => Object.values(focusSessionsMap),
    [focusSessionsMap]
  );

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  const tasksByDay = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const t of allTasks) {
      const key = t.due_at
        ? toLocalDateKey(t.due_at)
        : t.remind_at
        ? toLocalDateKey(t.remind_at)
        : '';
      if (!key) continue;
      if (!map[key]) map[key] = [];
      map[key].push(t);
    }
    return map;
  }, [allTasks]);

  const focusMinutesByDay = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of allFocusSessions) {
      map[s.date] = (map[s.date] ?? 0) + s.minutes;
    }
    return map;
  }, [allFocusSessions]);

  const selectedDayTasks = useMemo(
    () =>
      (tasksByDay[selectedDateKey] ?? []).sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const aTime = a.due_at ? new Date(a.due_at).getTime() : 0;
        const bTime = b.due_at ? new Date(b.due_at).getTime() : 0;
        return aTime - bTime;
      }),
    [tasksByDay, selectedDateKey]
  );

  const unscheduledTasksCount = useMemo(
    () => allTasks.filter((t) => !t.due_at && !t.remind_at && !t.completed).length,
    [allTasks]
  );

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }, [selectedDateKey]);

  const selectedFocusMins = focusMinutesByDay[selectedDateKey] ?? 0;

  return (
    <div className="bg-bauhaus-grid mt-4 grid gap-6 border border-[#BEB8AD] p-3.5 sm:p-6 lg:grid-cols-12">
      {/* Month Grid */}
      <section aria-labelledby="calendar-heading" className="lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#BEB8AD] pb-3">
          <div>
            <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
              SCHEDULE GRID
            </p>
            <h2
              id="calendar-heading"
              className="font-display text-xl font-bold text-[#111111]"
            >
              {format(currentMonth, 'MMMM yyyy')}
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
              aria-label="Previous month"
              className="border border-[#BEB8AD] bg-[#F6F4EE] p-1.5 text-[#111111] transition-colors hover:border-[#111111] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCurrentMonth(startOfMonth(now));
                setSelectedDateKey(format(now, 'yyyy-MM-dd'));
              }}
              className="border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#111111] transition-colors hover:border-[#111111] cursor-pointer whitespace-nowrap shrink-0"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
              aria-label="Next month"
              className="border border-[#BEB8AD] bg-[#F6F4EE] p-1.5 text-[#111111] transition-colors hover:border-[#111111] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Weekday header */}
        <div className="mt-4 grid grid-cols-7 border-t border-l border-[#BEB8AD] bg-[#E6E1D7]">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="border-r border-b border-[#BEB8AD] py-1.5 text-center font-mono-label text-[10px] tracking-[0.14em] text-[#333333]"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Calendar cells */}
        <div className="grid grid-cols-7 border-l border-[#BEB8AD]">
          {calendarDays.map((day) => {
            const key = format(day, 'yyyy-MM-dd');
            const inMonth = isSameMonth(day, currentMonth);
            const today = isToday(day);
            const selected = key === selectedDateKey;
            const dayTasks = tasksByDay[key] ?? [];
            const openTasks = dayTasks.filter((t) => !t.completed);
            const doneTasks = dayTasks.filter((t) => t.completed);
            const habitsDoneCount = allHabits.filter((h) =>
              h.completed_dates.includes(key)
            ).length;
            const focusMins = focusMinutesByDay[key] ?? 0;

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDateKey(key)}
                aria-label={`${format(day, 'MMMM d, yyyy')}, ${dayTasks.length} tasks`}
                aria-pressed={selected}
                className={`flex min-h-[76px] flex-col justify-between border-r border-b border-[#BEB8AD] p-1.5 text-left transition-colors cursor-pointer sm:min-h-[88px] sm:p-2 ${
                  selected
                    ? 'bg-[#111111] text-[#F6F4EE]'
                    : inMonth
                    ? 'bg-[#F6F4EE] text-[#111111] hover:bg-[#E6E1D7]'
                    : 'bg-[#E6E1D7]/45 text-[#777777] hover:bg-[#E6E1D7]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span
                    className={`font-dm-mono text-xs tabular-nums ${
                      today && !selected
                        ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#111111] text-[#F6F4EE]'
                        : ''
                    }`}
                  >
                    {format(day, 'd')}
                  </span>

                  {focusMins > 0 ? (
                    <span
                      className={`font-dm-mono text-[9px] tabular-nums ${
                        selected ? 'text-[#BEB8AD]' : 'text-[#777777]'
                      }`}
                    >
                      {focusMins}m
                    </span>
                  ) : null}
                </div>

                {/* Task & Habit indicators */}
                <div className="mt-1 space-y-0.5">
                  {openTasks.slice(0, 2).map((t) => (
                    <div
                      key={t.id}
                      className={`truncate px-1 py-0.5 text-[10px] leading-tight ${
                        selected
                          ? 'bg-[#333333] text-[#F6F4EE]'
                          : 'bg-[#E6E1D7] text-[#111111]'
                      }`}
                    >
                      {t.title}
                    </div>
                  ))}
                  {openTasks.length > 2 ? (
                    <p
                      className={`font-dm-mono text-[9px] tabular-nums ${
                        selected ? 'text-[#BEB8AD]' : 'text-[#777777]'
                      }`}
                    >
                      +{openTasks.length - 2} more
                    </p>
                  ) : null}

                  <div className="flex items-center gap-1 pt-0.5">
                    {doneTasks.length > 0 ? (
                      <span
                        className={`font-dm-mono text-[9px] tabular-nums ${
                          selected ? 'text-[#BEB8AD]' : 'text-[#777777]'
                        }`}
                      >
                        ✓{doneTasks.length}
                      </span>
                    ) : null}
                    {habitsDoneCount > 0 ? (
                      <span
                        className={`font-dm-mono text-[9px] tabular-nums ${
                          selected ? 'text-[#E6E1D7]' : 'text-[#333333]'
                        }`}
                      >
                        ●{habitsDoneCount}
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#777777]">
          <span>Click any day to inspect tasks, habits, and focus logs.</span>
          <span className="font-dm-mono tabular-nums">
            {unscheduledTasksCount} unscheduled open tasks
          </span>
        </div>
      </section>

      {/* Selected Day Agenda & Quick Check-ins */}
      <section aria-labelledby="agenda-heading" className="flex flex-col lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BEB8AD] pb-3">
          <div>
            <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
              DAY AGENDA
            </p>
            <h3
              id="agenda-heading"
              className="font-display text-xl font-bold text-[#111111]"
            >
              {format(selectedDateObj, 'EEE, MMM d')}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => onCreateTaskOnDate(selectedDateKey)}
            className="inline-flex items-center gap-1.5 border border-[#111111] bg-[#111111] px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#F6F4EE] transition-colors hover:bg-[#333333] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add on Day</span>
          </button>
        </div>

        {/* Day metrics summary */}
        <div className="mt-3 grid grid-cols-3 border border-[#BEB8AD] bg-[#F6F4EE] text-center">
          <div className="p-2.5">
            <p className="font-mono-label text-[10px] tracking-[0.14em] text-[#777777] uppercase">
              TASKS
            </p>
            <p className="mt-0.5 font-pixel text-lg text-[#111111] tabular-nums">
              {selectedDayTasks.length}
            </p>
          </div>
          <div className="border-x border-[#E6E1D7] p-2.5">
            <p className="font-mono-label text-[10px] tracking-[0.14em] text-[#777777] uppercase">
              HABITS
            </p>
            <p className="mt-0.5 font-pixel text-lg text-[#111111] tabular-nums">
              {allHabits.filter((h) => h.completed_dates.includes(selectedDateKey)).length}/
              {allHabits.length}
            </p>
          </div>
          <div className="p-2.5">
            <p className="font-mono-label text-[10px] tracking-[0.14em] text-[#777777] uppercase">
              FOCUS
            </p>
            <p className="mt-0.5 font-pixel text-lg text-[#111111] tabular-nums">
              {selectedFocusMins}m
            </p>
          </div>
        </div>

        {/* Tasks on Selected Day */}
        <div className="mt-4 space-y-2.5">
          {selectedDayTasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center border border-dashed border-[#BEB8AD] bg-[#F6F4EE]/90 px-4 py-8 text-center">
              <CatRestIcon className="h-10 w-12" />
              <p className="mt-2 text-sm font-medium text-[#111111]">
                Nothing scheduled for {format(selectedDateObj, 'MMM d')}
              </p>
              <p className="mt-1 text-xs text-[#777777]">
                Click “Add on Day” to assign a task to this date.
              </p>
            </div>
          ) : (
            selectedDayTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onToggleComplete={(id) => void toggleTaskComplete(id)}
                onUpdate={updateTask}
                onDelete={scheduleDeleteTask}
              />
            ))
          )}
        </div>

        {/* Day Habit Check-ins */}
        {allHabits.length > 0 ? (
          <div className="mt-5 border-t border-[#BEB8AD] pt-4">
            <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
              HABIT CHECK-INS · {format(selectedDateObj, 'MMM d')}
            </p>
            <div className="mt-2.5 space-y-1.5">
              {allHabits.map((habit) => {
                const checked = habit.completed_dates.includes(selectedDateKey);
                return (
                  <button
                    key={habit.id}
                    type="button"
                    onClick={() => void toggleHabitDate(habit.id, selectedDateKey)}
                    className={`flex w-full items-center justify-between border px-3 py-2 text-left transition-colors cursor-pointer ${
                      checked
                        ? 'border-[#111111] bg-[#E6E1D7] text-[#111111]'
                        : 'border-[#BEB8AD] bg-[#F6F4EE] text-[#333333] hover:border-[#111111]'
                    }`}
                  >
                    <span className="text-xs font-medium">{habit.title}</span>
                    <span
                      className={`flex h-4 w-4 items-center justify-center border ${
                        checked
                          ? 'border-[#111111] bg-[#111111] text-[#F6F4EE]'
                          : 'border-[#333333] bg-[#F6F4EE] text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
