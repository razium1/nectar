import { TIER_LABELS, type DailyBeeResult, type DailyWordStatus } from '../../../shared/types';

const DAILY_HISTORY_KEY = 'buzzduel_daily_history_v1';

export interface DailyBeeHistory {
  resultsByDate: Record<string, DailyBeeResult>;
  currentStreak: number;
  bestStreak: number;
  lastCompletedDate: string | null;
}

const DEFAULT_HISTORY: DailyBeeHistory = {
  resultsByDate: {},
  currentStreak: 0,
  bestStreak: 0,
  lastCompletedDate: null,
};

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  const py = dt.getUTCFullYear();
  const pm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const pd = String(dt.getUTCDate()).padStart(2, '0');
  return `${py}-${pm}-${pd}`;
}

export function loadDailyHistory(): DailyBeeHistory {
  try {
    const raw = localStorage.getItem(DAILY_HISTORY_KEY);
    if (raw) {
      return { ...DEFAULT_HISTORY, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_HISTORY };
}

export function saveDailyResult(
  result: DailyBeeResult,
  isArchive = false,
): DailyBeeHistory {
  const history = loadDailyHistory();
  if (history.resultsByDate[result.dateKey]) {
    return history;
  }

  let nextStreak = history.currentStreak;
  let lastCompletedDate = history.lastCompletedDate;

  if (!isArchive) {
    const prevKey = getPreviousDateKey(result.dateKey);
    nextStreak = history.lastCompletedDate === prevKey ? history.currentStreak + 1 : 1;
    lastCompletedDate = result.dateKey;
  }

  const updated: DailyBeeHistory = {
    resultsByDate: {
      ...history.resultsByDate,
      [result.dateKey]: result,
    },
    currentStreak: nextStreak,
    bestStreak: Math.max(history.bestStreak, nextStreak),
    lastCompletedDate,
  };

  try {
    localStorage.setItem(DAILY_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function statusToEmoji(status: DailyWordStatus): string {
  if (status === 'perfect') return '🟩';
  if (status === 'assisted') return '🟨';
  return '🟥';
}

export function formatShareText(result: DailyBeeResult, streak: number): string {
  const tiles = result.attempts.map((a) => statusToEmoji(a.status)).join('');
  const seconds = Math.max(1, Math.round(result.totalTimeMs / 1000));
  const tierLines = result.attempts
    .map((a) => `${statusToEmoji(a.status)} T${a.tier} ${TIER_LABELS[a.tier].name}`)
    .join('\n');

  const crown = result.score === 5 ? ' 👑' : '';

  return [
    `🐝 NECTAR — Daily Bee #${result.puzzleNumber}${crown}`,
    `${tiles}  ${result.score}/5 • ⏱️ ${seconds}s • 🔥 ${streak}d streak`,
    '',
    tierLines,
    '',
    'Can you beat my Daily Bee?',
  ].join('\n');
}

export function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
