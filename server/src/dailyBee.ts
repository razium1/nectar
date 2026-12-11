import type { DailyBeePuzzle, DailyWordItem } from '../../shared/types.js';
import { WORD_BANK } from './words.js';

// Launch epoch for Daily Bee #1 (14-day retroactive archive so Archive is immediately playable!)
const EPOCH_UTC_MS = Date.UTC(2026, 10, 28); // 2026-11-28 -> 2026-12-11 is Daily Bee #14

/**
 * Deterministic string hash -> 32-bit unsigned seed (FNV-1a).
 */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG so every player gets the exact same 5 words on a given date.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getUtcDateKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyBeePuzzle(date = new Date()): DailyBeePuzzle {
  const dateKey = getUtcDateKey(date);
  const startOfDayUtc = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
  const nextResetAt = startOfDayUtc + 24 * 60 * 60 * 1000;
  const daysSinceEpoch = Math.floor((startOfDayUtc - EPOCH_UTC_MS) / (24 * 60 * 60 * 1000));
  const puzzleNumber = Math.max(1, daysSinceEpoch + 1);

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

  return {
    dateKey,
    puzzleNumber,
    nextResetAt,
    words,
  };
}

export function getDailyBeeByDateKey(dateKey: string): DailyBeePuzzle | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const todayKey = getUtcDateKey(new Date());
  if (dateKey > todayKey) return null; // Never leak future puzzles
  return getDailyBeePuzzle(dt);
}

export function getDailyArchiveList(days = 14): Array<{ dateKey: string; puzzleNumber: number }> {
  const list: Array<{ dateKey: string; puzzleNumber: number }> = [];
  const now = new Date();
  for (let offset = 0; offset < days; offset++) {
    const dt = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset),
    );
    const p = getDailyBeePuzzle(dt);
    list.push({ dateKey: p.dateKey, puzzleNumber: p.puzzleNumber });
  }
  return list;
}
