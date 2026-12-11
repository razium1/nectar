import type {
  DailyBeePuzzle,
  DailyWordItem,
  PublicLeaderboardEntry,
  RatedPlayerRecord,
  UnlimitedLeaderboardEntry,
  WordEntry,
} from '../../../shared/types';
import { WORD_BANK, pickWord } from '../../../server/src/words';

const BASE = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '');
const EPOCH_UTC_MS = Date.UTC(2026, 10, 28); // Matches server dailyBee.ts

export function apiUrl(path: string): string {
  return `${BASE}${path}`;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildLocalDailyPuzzle(date: Date): DailyBeePuzzle {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const dateKey = `${y}-${m}-${d}`;
  const startOfDayUtc = Date.UTC(y, date.getUTCMonth(), date.getUTCDate());
  const nextResetAt = startOfDayUtc + 24 * 60 * 60 * 1000;
  const puzzleNumber = Math.max(
    1,
    Math.floor((startOfDayUtc - EPOCH_UTC_MS) / (24 * 60 * 60 * 1000)) + 1,
  );
  const rand = mulberry32(hashString(`nectar-daily:${dateKey}`));
  const tiers: Array<1 | 2 | 3 | 4 | 5> = [1, 2, 3, 4, 5];

  const words: DailyWordItem[] = tiers.map((tier, index) => {
    const pool = WORD_BANK.filter((w) => w.tier === tier);
    const chosen = pool[Math.floor(rand() * pool.length)];
    return {
      index,
      tier,
      word: chosen.word,
      letterCount: chosen.word.length,
      partOfSpeech: chosen.partOfSpeech,
      definition: chosen.definition,
      sentence: chosen.sentence,
    };
  });

  return { dateKey, puzzleNumber, nextResetAt, words };
}

export async function fetchDailyPuzzle(dateKey?: string): Promise<DailyBeePuzzle> {
  try {
    const url = dateKey ? apiUrl(`/api/daily/${dateKey}`) : apiUrl('/api/daily');
    const res = await fetch(url);
    if (res.ok) {
      const data = (await res.json()) as DailyBeePuzzle;
      if (data && Array.isArray(data.words) && data.words.length === 5) {
        return data;
      }
    }
  } catch {
    // Fallback to deterministic local puzzle (great for static Netlify hosting!)
  }

  if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return buildLocalDailyPuzzle(new Date(Date.UTC(y, m - 1, d)));
  }
  return buildLocalDailyPuzzle(new Date());
}

export async function fetchArchiveDays(): Promise<Array<{ dateKey: string; puzzleNumber: number }>> {
  try {
    const res = await fetch(apiUrl('/api/daily/archive'));
    if (res.ok) {
      const data = (await res.json()) as { days: Array<{ dateKey: string; puzzleNumber: number }> };
      if (Array.isArray(data.days)) return data.days;
    }
  } catch {
    // Local fallback
  }
  const list: Array<{ dateKey: string; puzzleNumber: number }> = [];
  const now = new Date();
  for (let offset = 0; offset < 14; offset++) {
    const dt = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset),
    );
    const p = buildLocalDailyPuzzle(dt);
    list.push({ dateKey: p.dateKey, puzzleNumber: p.puzzleNumber });
  }
  return list;
}

export async function fetchUnlimitedWord(
  tier: 1 | 2 | 3 | 4 | 5,
  usedWords: Set<string>,
): Promise<WordEntry & { letterCount: number }> {
  try {
    const exclude = Array.from(usedWords).slice(-35).join(',');
    const res = await fetch(
      apiUrl(`/api/words/random?tier=${tier}&exclude=${encodeURIComponent(exclude)}`),
    );
    if (res.ok) {
      return (await res.json()) as WordEntry & { letterCount: number };
    }
  } catch {
    // Local fallback
  }
  const entry = pickWord(tier, usedWords);
  return { ...entry, letterCount: entry.word.length };
}

export async function fetchLeaderboard(myGuestId?: string): Promise<PublicLeaderboardEntry[]> {
  try {
    const qs = myGuestId ? `?me=${encodeURIComponent(myGuestId)}` : '';
    const res = await fetch(apiUrl(`/api/leaderboard${qs}`));
    if (res.ok) {
      const data = (await res.json()) as { leaderboard: PublicLeaderboardEntry[] };
      return data.leaderboard ?? [];
    }
  } catch {
    // Ignore when offline
  }
  return [];
}

export async function fetchPlayerRecord(guestId: string): Promise<RatedPlayerRecord | null> {
  try {
    const res = await fetch(apiUrl(`/api/player/${encodeURIComponent(guestId)}`));
    if (res.ok) {
      const data = (await res.json()) as { record: RatedPlayerRecord };
      return data.record ?? null;
    }
  } catch {
    // Ignore
  }
  return null;
}

export async function fetchUnlimitedLeaderboard(
  myGuestId?: string,
): Promise<UnlimitedLeaderboardEntry[]> {
  try {
    const qs = myGuestId ? `?me=${encodeURIComponent(myGuestId)}` : '';
    const res = await fetch(apiUrl(`/api/leaderboard/unlimited${qs}`));
    if (res.ok) {
      const data = (await res.json()) as { leaderboard: UnlimitedLeaderboardEntry[] };
      return data.leaderboard ?? [];
    }
  } catch {
    // Ignore when offline
  }
  return [];
}

export async function submitUnlimitedScore(payload: {
  guestId: string;
  name: string;
  avatar: string;
  words: number;
  bestStreak: number;
  tierReached: number;
}): Promise<void> {
  if (payload.words <= 0) return;
  try {
    await fetch(apiUrl('/api/unlimited/score'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore when offline
  }
}
