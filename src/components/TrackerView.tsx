import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { format, subDays } from 'date-fns';
import { Check, Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useStore } from '../store/useStore';
import { TornChip } from './ui/TornChip';
import { CatJumpIcon, CatRunnerIcon } from './ui/BauhausIllustrations';

function computeStreak(completedDates: string[]): number {
  const set = new Set(completedDates);
  let streak = 0;
  const todayKey = format(new Date(), 'yyyy-MM-dd');
  // Allow streak to start from today if checked, or yesterday if today isn't checked yet
  let offset = set.has(todayKey) ? 0 : 1;
  while (true) {
    const key = format(subDays(new Date(), offset), 'yyyy-MM-dd');
    if (set.has(key)) {
      streak += 1;
      offset += 1;
    } else {
      break;
    }
  }
  return streak;
}

const TIMER_PRESETS = [
  { label: '25m Focus', minutes: 25 },
  { label: '15m Sprint', minutes: 15 },
  { label: '50m Deep', minutes: 50 },
  { label: '5m Break', minutes: 5 },
];

export function TrackerView() {
  const tasksMap = useStore((s) => s.tasks);
  const habitsMap = useStore((s) => s.habits);
  const focusSessionsMap = useStore((s) => s.focusSessions);

  const createHabit = useStore((s) => s.createHabit);
  const toggleHabitDate = useStore((s) => s.toggleHabitDate);
  const deleteHabit = useStore((s) => s.deleteHabit);
  const logFocusSession = useStore((s) => s.logFocusSession);
  const deleteFocusSession = useStore((s) => s.deleteFocusSession);
  const createNotification = useStore((s) => s.createNotification);

  const allTasks = useMemo(() => Object.values(tasksMap), [tasksMap]);
  const allHabits = useMemo(
    () =>
      Object.values(habitsMap).sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      ),
    [habitsMap]
  );
  const allFocusSessions = useMemo(
    () =>
      Object.values(focusSessionsMap).sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [focusSessionsMap]
  );

  // Habit creation form
  const [habitTitle, setHabitTitle] = useState('');
  const [habitCategory, setHabitCategory] = useState('');
  const [habitTarget, setHabitTarget] = useState(5);
  const [habitError, setHabitError] = useState<string | null>(null);

  // Focus Timer state
  const [presetMinutes, setPresetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [focusLabel, setFocusLabel] = useState('Deep Work');
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const completedRef = useRef(false);

  const last7Days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = subDays(new Date(), 6 - i);
        return {
          key: format(d, 'yyyy-MM-dd'),
          shortDay: format(d, 'EEEEE'),
          dayNum: format(d, 'd'),
          isToday: i === 6,
        };
      }),
    []
  );

  const last14Days = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = subDays(new Date(), 13 - i);
        return {
          key: format(d, 'yyyy-MM-dd'),
          label: format(d, 'MMM d'),
        };
      }),
    []
  );

  // Timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Auto-log when countdown hits 0
  useEffect(() => {
    if (secondsLeft === 0 && timerRunning && !completedRef.current) {
      completedRef.current = true;
      setTimerRunning(false);
      const selectedTask = linkedTaskId ? tasksMap[linkedTaskId] : null;
      const resolvedLabel =
        focusLabel.trim() || selectedTask?.title || 'Focus Session';
      void logFocusSession({
        label: resolvedLabel,
        minutes: presetMinutes,
        task_id: linkedTaskId || null,
        date: format(new Date(), 'yyyy-MM-dd'),
      });
      void createNotification(
        'info',
        `Focus complete (${presetMinutes}m): ${resolvedLabel}`,
        linkedTaskId || null
      );
    }
  }, [
    secondsLeft,
    timerRunning,
    linkedTaskId,
    tasksMap,
    focusLabel,
    presetMinutes,
    logFocusSession,
    createNotification,
  ]);

  const handleSelectPreset = (mins: number) => {
    setTimerRunning(false);
    completedRef.current = false;
    setPresetMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const handleToggleTimer = () => {
    if (secondsLeft === 0) {
      completedRef.current = false;
      setSecondsLeft(presetMinutes * 60);
    }
    setTimerRunning((r) => !r);
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    completedRef.current = false;
    setSecondsLeft(presetMinutes * 60);
  };

  const handleLogManualSession = async () => {
    const elapsedSeconds = presetMinutes * 60 - secondsLeft;
    const minsToLog =
      elapsedSeconds >= 60 ? Math.round(elapsedSeconds / 60) : presetMinutes;
    const selectedTask = linkedTaskId ? tasksMap[linkedTaskId] : null;
    const resolvedLabel =
      focusLabel.trim() || selectedTask?.title || 'Focus Session';
    await logFocusSession({
      label: resolvedLabel,
      minutes: Math.min(240, Math.max(1, minsToLog)),
      task_id: linkedTaskId || null,
      date: format(new Date(), 'yyyy-MM-dd'),
    });
    handleResetTimer();
  };

  const handleAddHabit = async (e: FormEvent) => {
    e.preventDefault();
    setHabitError(null);
    if (!habitTitle.trim()) {
      setHabitError('Enter a habit name.');
      return;
    }
    const created = await createHabit({
      title: habitTitle.trim(),
      category: habitCategory.trim() || null,
      target_per_week: habitTarget,
    });
    if (created) {
      setHabitTitle('');
      setHabitCategory('');
      setHabitTarget(5);
    }
  };

  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const todayFocusMinutes = useMemo(
    () =>
      allFocusSessions
        .filter((s) => s.date === todayKey)
        .reduce((sum, s) => sum + s.minutes, 0),
    [allFocusSessions, todayKey]
  );

  const weekFocusMinutes = useMemo(() => {
    const weekKeys = new Set(last7Days.map((d) => d.key));
    return allFocusSessions
      .filter((s) => weekKeys.has(s.date))
      .reduce((sum, s) => sum + s.minutes, 0);
  }, [allFocusSessions, last7Days]);

  const weeklyHabitProgress = useMemo(() => {
    if (allHabits.length === 0) return { done: 0, target: 0, pct: 0 };
    const weekKeys = new Set(last7Days.map((d) => d.key));
    let done = 0;
    let target = 0;
    for (const h of allHabits) {
      target += h.target_per_week;
      const hits = h.completed_dates.filter((d) => weekKeys.has(d)).length;
      done += Math.min(h.target_per_week, hits);
    }
    const pct = target === 0 ? 0 : Math.round((done / target) * 100);
    return { done, target, pct };
  }, [allHabits, last7Days]);

  const tasksCompletedLast7Days = useMemo(() => {
    const weekKeys = new Set(last7Days.map((d) => d.key));
    return allTasks.filter((t) => {
      if (!t.completed || !t.completed_at) return false;
      const k = format(new Date(t.completed_at), 'yyyy-MM-dd');
      return weekKeys.has(k);
    }).length;
  }, [allTasks, last7Days]);

  const bestStreak = useMemo(
    () =>
      allHabits.reduce(
        (max, h) => Math.max(max, computeStreak(h.completed_dates)),
        0
      ),
    [allHabits]
  );

  // 14-day combined activity score per day
  const heatmapData = useMemo(() => {
    return last14Days.map((day) => {
      const tasksDone = allTasks.filter(
        (t) =>
          t.completed &&
          t.completed_at &&
          format(new Date(t.completed_at), 'yyyy-MM-dd') === day.key
      ).length;
      const habitsDone = allHabits.filter((h) =>
        h.completed_dates.includes(day.key)
      ).length;
      const focusSessions = allFocusSessions.filter(
        (s) => s.date === day.key
      ).length;
      const score = tasksDone + habitsDone + focusSessions;
      return {
        ...day,
        tasksDone,
        habitsDone,
        focusSessions,
        score,
      };
    });
  }, [last14Days, allTasks, allHabits, allFocusSessions]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const timerProgressPct = Math.round(
    ((presetMinutes * 60 - secondsLeft) / (presetMinutes * 60)) * 100
  );

  return (
    <div className="bg-bauhaus-grid mt-4 space-y-6 border border-[#BEB8AD] p-3.5 sm:p-6">
      {/* Top 4-KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="border border-[#BEB8AD] bg-[#F6F4EE] p-3.5">
          <p className="font-mono-label text-[10px] tracking-[0.18em] text-[#777777] uppercase">
            WEEKLY HABITS
          </p>
          <p className="mt-1 font-pixel text-2xl text-[#111111] tabular-nums">
            {weeklyHabitProgress.pct}%
          </p>
          <p className="mt-0.5 font-dm-mono text-[11px] text-[#777777] tabular-nums">
            {weeklyHabitProgress.done}/{weeklyHabitProgress.target} check-ins
          </p>
        </div>

        <div className="border border-[#BEB8AD] bg-[#F6F4EE] p-3.5">
          <p className="font-mono-label text-[10px] tracking-[0.18em] text-[#777777] uppercase">
            BEST STREAK
          </p>
          <p className="mt-1 font-pixel text-2xl text-[#111111] tabular-nums">
            {bestStreak}d
          </p>
          <p className="mt-0.5 font-dm-mono text-[11px] text-[#777777] tabular-nums">
            {allHabits.length} active routines
          </p>
        </div>

        <div className="border border-[#BEB8AD] bg-[#F6F4EE] p-3.5">
          <p className="font-mono-label text-[10px] tracking-[0.18em] text-[#777777] uppercase">
            TODAY FOCUS
          </p>
          <p className="mt-1 font-pixel text-2xl text-[#111111] tabular-nums">
            {todayFocusMinutes}m
          </p>
          <p className="mt-0.5 font-dm-mono text-[11px] text-[#777777] tabular-nums">
            {weekFocusMinutes}m this week
          </p>
        </div>

        <div className="border border-[#BEB8AD] bg-[#F6F4EE] p-3.5">
          <p className="font-mono-label text-[10px] tracking-[0.18em] text-[#777777] uppercase">
            TASKS DONE (7D)
          </p>
          <p className="mt-1 font-pixel text-2xl text-[#111111] tabular-nums">
            {tasksCompletedLast7Days}
          </p>
          <p className="mt-0.5 font-dm-mono text-[11px] text-[#777777] tabular-nums">
            {allTasks.filter((t) => !t.completed).length} remaining
          </p>
        </div>
      </div>

      {/* Main Split: Habit Tracker (Left) + Focus Timer & Log (Right) */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* HABIT TRACKER */}
        <section aria-labelledby="habit-tracker-heading" className="lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#BEB8AD] pb-3">
            <div>
              <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
                DAILY ROUTINES
              </p>
              <h2
                id="habit-tracker-heading"
                className="font-display text-xl font-bold text-[#111111]"
              >
                Habit Tracker
              </h2>
            </div>
            <span className="font-dm-mono text-xs text-[#777777] tabular-nums">
              7-day rolling matrix
            </span>
          </div>

          {/* Add habit form */}
          <form
            onSubmit={handleAddHabit}
            className="mt-4 grid gap-2 border border-[#BEB8AD] bg-[#F6F4EE] p-3 sm:grid-cols-12"
            noValidate
          >
            <input
              type="text"
              value={habitTitle}
              onChange={(e) => {
                setHabitTitle(e.target.value);
                if (habitError) setHabitError(null);
              }}
              aria-label="New habit title"
              placeholder="New daily habit (e.g. Read 20 pages)"
              className="border border-[#BEB8AD] bg-[#F6F4EE] px-2.5 py-1.5 text-sm text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none sm:col-span-5"
            />
            <input
              type="text"
              value={habitCategory}
              onChange={(e) => setHabitCategory(e.target.value)}
              aria-label="Habit category"
              placeholder="Tag (optional)"
              className="border border-[#BEB8AD] bg-[#F6F4EE] px-2.5 py-1.5 text-xs text-[#111111] placeholder:text-[#777777] focus:border-[#111111] focus:outline-none sm:col-span-3"
            />
            <select
              value={habitTarget}
              onChange={(e) => setHabitTarget(Number(e.target.value))}
              aria-label="Weekly target days"
              className="border border-[#BEB8AD] bg-[#F6F4EE] px-2 py-1.5 font-dm-mono text-xs text-[#111111] focus:border-[#111111] focus:outline-none sm:col-span-2"
            >
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n}d / wk
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 border border-[#111111] bg-[#111111] px-3 py-1.5 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#F6F4EE] transition-colors hover:bg-[#333333] cursor-pointer sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
            {habitError ? (
              <p role="alert" className="text-xs text-[#111111] sm:col-span-12">
                {habitError}
              </p>
            ) : null}
          </form>

          {/* Habit rows */}
          <div className="mt-4 space-y-2.5">
            {allHabits.length === 0 ? (
              <div className="flex flex-col items-center justify-center border border-dashed border-[#BEB8AD] bg-[#F6F4EE]/90 px-4 py-10 text-center">
                <CatRunnerIcon className="h-10 w-12" />
                <p className="mt-2 text-sm font-medium text-[#111111]">
                  No habits tracked yet
                </p>
                <p className="mt-1 text-xs text-[#777777]">
                  Add a daily routine above to track streaks and weekly goals.
                </p>
              </div>
            ) : (
              allHabits.map((habit) => {
                const streak = computeStreak(habit.completed_dates);
                const weekHits = last7Days.filter((d) =>
                  habit.completed_dates.includes(d.key)
                ).length;
                const pct = Math.min(
                  100,
                  Math.round((weekHits / habit.target_per_week) * 100)
                );

                return (
                  <div
                    key={habit.id}
                    className="border border-[#BEB8AD] bg-[#F6F4EE] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-[#111111]">
                          {habit.title}
                        </span>
                        {habit.category ? <TornChip label={habit.category} /> : null}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-dm-mono text-[11px] text-[#333333] tabular-nums">
                          {streak}d streak · {weekHits}/{habit.target_per_week}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteHabit(habit.id)}
                          aria-label={`Delete habit ${habit.title}`}
                          className="p-1 text-[#777777] hover:text-[#111111] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 7-day toggle squares */}
                    <div className="mt-3 grid grid-cols-7 gap-1.5">
                      {last7Days.map((day) => {
                        const checked = habit.completed_dates.includes(day.key);
                        return (
                          <button
                            key={day.key}
                            type="button"
                            onClick={() => void toggleHabitDate(habit.id, day.key)}
                            aria-label={`${habit.title} on ${day.key}`}
                            aria-pressed={checked}
                            className={`flex flex-col items-center justify-center border py-1.5 transition-colors cursor-pointer ${
                              checked
                                ? 'border-[#111111] bg-[#111111] text-[#F6F4EE]'
                                : day.isToday
                                ? 'border-[#111111] bg-[#E6E1D7]/70 text-[#111111] hover:bg-[#E6E1D7]'
                                : 'border-[#BEB8AD] bg-[#F6F4EE] text-[#777777] hover:border-[#333333]'
                            }`}
                          >
                            <span className="font-mono-label text-[9px] uppercase">
                              {day.shortDay}
                            </span>
                            <span className="mt-0.5 font-dm-mono text-[10px] tabular-nums">
                              {checked ? <Check className="h-3 w-3" /> : day.dayNum}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Pill progress gauge */}
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full border border-[#111111] bg-[#F6F4EE]">
                      <div
                        className="h-full bg-[#111111] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* FOCUS TIMER & SESSION LOG */}
        <section aria-labelledby="focus-tracker-heading" className="lg:col-span-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#BEB8AD] pb-3">
            <div>
              <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
                POMODORO &amp; LOG
              </p>
              <h2
                id="focus-tracker-heading"
                className="font-display text-xl font-bold text-[#111111]"
              >
                Focus Tracker
              </h2>
            </div>
            <span className="font-dm-mono text-xs text-[#777777] tabular-nums">
              {allFocusSessions.length} sessions
            </span>
          </div>

          <div className="mt-4 border border-[#111111] bg-[#F6F4EE] p-4">
            {/* Presets */}
            <div className="flex flex-wrap gap-1.5">
              {TIMER_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => handleSelectPreset(p.minutes)}
                  className={`border px-2.5 py-1 font-dm-mono text-[11px] transition-colors cursor-pointer ${
                    presetMinutes === p.minutes
                      ? 'border-[#111111] bg-[#111111] text-[#F6F4EE]'
                      : 'border-[#BEB8AD] bg-[#F6F4EE] text-[#333333] hover:border-[#111111]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Clock readout */}
            <div className="my-5 flex flex-col items-center justify-center border-y border-[#E6E1D7] py-5">
              <span className="font-pixel text-5xl tracking-wider text-[#111111] tabular-nums">
                {mm}:{ss}
              </span>
              <div className="mt-3 h-2.5 w-48 overflow-hidden rounded-full border border-[#111111] bg-[#F6F4EE]">
                <div
                  className="h-full bg-[#111111] transition-all duration-300"
                  style={{ width: `${timerProgressPct}%` }}
                />
              </div>
            </div>

            {/* Session label & optional task link */}
            <div className="space-y-2">
              <input
                type="text"
                value={focusLabel}
                onChange={(e) => setFocusLabel(e.target.value)}
                aria-label="Focus session label"
                placeholder="What are you focusing on?"
                className="w-full border border-[#BEB8AD] bg-[#F6F4EE] px-2.5 py-1.5 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
              />
              <select
                value={linkedTaskId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setLinkedTaskId(nextId);
                  if (nextId && tasksMap[nextId]) {
                    setFocusLabel(tasksMap[nextId].title);
                  }
                }}
                aria-label="Link focus session to task"
                className="w-full border border-[#BEB8AD] bg-[#F6F4EE] px-2.5 py-1.5 font-dm-mono text-[11px] text-[#333333] focus:border-[#111111] focus:outline-none"
              >
                <option value="">No linked task</option>
                {allTasks
                  .filter((t) => !t.completed)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      Task: {t.title}
                    </option>
                  ))}
              </select>
            </div>

            {/* Controls */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleTimer}
                className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#111111] bg-[#111111] px-4 py-2 font-mono-label text-[11px] uppercase tracking-[0.14em] text-[#F6F4EE] hover:bg-[#333333] cursor-pointer"
              >
                {timerRunning ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Start</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResetTimer}
                aria-label="Reset timer"
                className="border border-[#BEB8AD] bg-[#F6F4EE] p-2 text-[#333333] hover:border-[#111111] hover:text-[#111111] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => void handleLogManualSession()}
                className="border border-[#111111] bg-[#E6E1D7] px-3 py-2 font-mono-label text-[11px] uppercase tracking-[0.12em] text-[#111111] hover:bg-[#BEB8AD] cursor-pointer whitespace-nowrap shrink-0"
              >
                Log Now
              </button>
            </div>
          </div>

          {/* Recent Focus Logs */}
          <div className="mt-4 space-y-2">
            <p className="font-mono-label text-[10px] tracking-[0.18em] text-[#777777] uppercase">
              RECENT FOCUS LOGS
            </p>
            {allFocusSessions.length === 0 ? (
              <div className="flex items-center gap-3 border border-dashed border-[#BEB8AD] bg-[#F6F4EE] p-3">
                <CatJumpIcon className="h-8 w-10 shrink-0" />
                <p className="text-xs text-[#777777]">
                  Start a focus block or click “Log Now” to record your deep work minutes.
                </p>
              </div>
            ) : (
              allFocusSessions.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 border border-[#BEB8AD] bg-[#F6F4EE] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#111111]">
                      {s.label}
                    </p>
                    <p className="font-dm-mono text-[10px] text-[#777777] tabular-nums">
                      {s.date} · {s.minutes} min
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteFocusSession(s.id)}
                    aria-label={`Delete focus session ${s.label}`}
                    className="p-1 text-[#777777] hover:text-[#111111] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* 14-Day Activity Matrix */}
      <section aria-labelledby="activity-heatmap-heading" className="border-t border-[#BEB8AD] pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="font-mono-label text-[10px] tracking-[0.2em] text-[#777777] uppercase">
              CONSISTENCY LEDGER
            </p>
            <h3
              id="activity-heatmap-heading"
              className="font-display text-lg font-bold text-[#111111]"
            >
              14-Day Activity Pulse
            </h3>
          </div>
          <span className="font-dm-mono text-[10px] text-[#777777]">
            Tasks + Habits + Focus blocks
          </span>
        </div>

        <div className="mt-3 grid grid-cols-7 gap-2 sm:grid-cols-14">
          {heatmapData.map((d) => {
            const bgClass =
              d.score === 0
                ? 'bg-[#F6F4EE] text-[#777777]'
                : d.score <= 2
                ? 'bg-[#E6E1D7] text-[#111111]'
                : d.score <= 4
                ? 'bg-[#BEB8AD] text-[#111111]'
                : 'bg-[#111111] text-[#F6F4EE]';
            return (
              <div
                key={d.key}
                title={`${d.label}: ${d.tasksDone} tasks, ${d.habitsDone} habits, ${d.focusSessions} focus`}
                className={`flex flex-col items-center justify-center border border-[#BEB8AD] py-2 text-center ${bgClass}`}
              >
                <span className="font-pixel text-sm tabular-nums">{d.score}</span>
                <span className="font-dm-mono text-[9px] tabular-nums opacity-80">
                  {d.label.split(' ')[1]}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
