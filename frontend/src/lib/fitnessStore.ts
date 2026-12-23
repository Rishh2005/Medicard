export interface DailyFitnessLog {
  date: string; // YYYY-MM-DD
  steps: number;
  waterGlasses: number;
  sleepHours: number;
  activeMinutes: number;
  medicineTaken: boolean;
  checkedIn: boolean;
}

export interface FitnessSnapshot {
  today: DailyFitnessLog;
  history: DailyFitnessLog[]; // last 7 days sorted oldest -> newest
  currentStreak: number;
  bestStreak: number;
  goalScorePct: number;
}

function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getShortDayLabel(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  return dt.toLocaleDateString("en-US", { weekday: "short" });
}

function storageKey(userKey: string): string {
  return `medicard:fitness:${userKey || "guest"}`;
}

function emptyDay(date: string): DailyFitnessLog {
  return {
    date,
    steps: 0,
    waterGlasses: 0,
    sleepHours: 0,
    activeMinutes: 0,
    medicineTaken: false,
    checkedIn: false,
  };
}

function loadRawMap(userKey: string): Record<string, DailyFitnessLog> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey(userKey));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DailyFitnessLog>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveRawMap(userKey: string, map: Record<string, DailyFitnessLog>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(userKey), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeGoalScore(day: DailyFitnessLog): number {
  let pts = 0;
  pts += Math.min(30, Math.round((day.steps / 6000) * 30));
  pts += Math.min(25, Math.round((day.waterGlasses / 8) * 25));
  pts += Math.min(20, Math.round((day.sleepHours / 7) * 20));
  pts += Math.min(15, Math.round((day.activeMinutes / 30) * 15));
  if (day.medicineTaken) pts += 10;
  return Math.min(100, pts);
}

export function getFitnessSnapshot(userKey: string): FitnessSnapshot {
  const map = loadRawMap(userKey);
  const now = new Date();
  const todayKey = formatDateKey(now);
  const today = map[todayKey] || emptyDay(todayKey);

  const history: DailyFitnessLog[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - i);
    const key = formatDateKey(dt);
    history.push(map[key] || emptyDay(key));
  }

  // Compute current consecutive check-in streak ending today or yesterday
  let currentStreak = 0;
  for (let i = 0; i < 365; i += 1) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - i);
    const key = formatDateKey(dt);
    const entry = map[key];
    if (entry && entry.checkedIn) {
      currentStreak += 1;
    } else if (i === 0) {
      // Allow today not checked in yet without breaking yesterday's active streak
      continue;
    } else {
      break;
    }
  }

  // Compute best historical streak
  const keys = Object.keys(map)
    .filter((k) => map[k]?.checkedIn)
    .sort();
  let bestStreak = 0;
  let running = 0;
  let prevTime = 0;
  for (const key of keys) {
    const [y, m, d] = key.split("-").map(Number);
    const time = new Date(y, m - 1, d).getTime();
    if (prevTime && Math.round((time - prevTime) / 86_400_000) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > bestStreak) bestStreak = running;
    prevTime = time;
  }

  return {
    today,
    history,
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    goalScorePct: computeGoalScore(today),
  };
}

export function updateTodayFitness(
  userKey: string,
  patch: Partial<Omit<DailyFitnessLog, "date">>
): FitnessSnapshot {
  const map = loadRawMap(userKey);
  const todayKey = formatDateKey(new Date());
  const prev = map[todayKey] || emptyDay(todayKey);
  const next: DailyFitnessLog = {
    ...prev,
    ...patch,
    date: todayKey,
    checkedIn:
      patch.checkedIn ??
      (prev.checkedIn ||
        Boolean(
          (patch.steps ?? prev.steps) > 0 ||
            (patch.waterGlasses ?? prev.waterGlasses) > 0 ||
            (patch.activeMinutes ?? prev.activeMinutes) > 0 ||
            (patch.medicineTaken ?? prev.medicineTaken)
        )),
  };
  map[todayKey] = next;
  saveRawMap(userKey, map);
  return getFitnessSnapshot(userKey);
}
