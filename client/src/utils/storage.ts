import { PIXEL_AVATARS, type PlayerProfile } from '../../../shared/types';

const PROFILE_KEY = 'nectar_profile_v2';
const STATS_KEY = 'nectar_stats_v2';
const GUEST_ID_KEY = 'nectar_guest_id_v1';

export interface LocalStats {
  matchesPlayed: number;
  wins: number;
  bestStreak: number;
  totalWordsSpelled: number;
  unlimitedBestWords: number;
}

const DEFAULT_STATS: LocalStats = {
  matchesPlayed: 0,
  wins: 0,
  bestStreak: 0,
  totalWordsSpelled: 0,
  unlimitedBestWords: 0,
};

export function getOrCreateGuestId(): string {
  try {
    const existing = localStorage.getItem(GUEST_ID_KEY);
    if (existing) return existing;
    const created = `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(GUEST_ID_KEY, created);
    return created;
  } catch {
    return `g_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function loadProfile(): PlayerProfile {
  const guestId = getOrCreateGuestId();
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      if (parsed.name && parsed.avatar) {
        const validAvatar = PIXEL_AVATARS.some((a) => a.id === parsed.avatar)
          ? parsed.avatar
          : 'worker';
        return {
          guestId,
          name: parsed.name.slice(0, 18),
          avatar: validAvatar,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  const starters = ['worker', 'bumble', 'monarch'];
  return {
    guestId,
    name: `Speller${Math.floor(100 + Math.random() * 900)}`,
    avatar: starters[Math.floor(Math.random() * starters.length)],
  };
}

export function saveProfile(profile: PlayerProfile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore
  }
}

export function loadStats(): LocalStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      return { ...DEFAULT_STATS, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore
  }
  return { ...DEFAULT_STATS };
}

export function recordMatchResult(
  won: boolean,
  bestStreak: number,
  wordsSpelled: number,
): LocalStats {
  const current = loadStats();
  const updated: LocalStats = {
    ...current,
    matchesPlayed: current.matchesPlayed + 1,
    wins: current.wins + (won ? 1 : 0),
    bestStreak: Math.max(current.bestStreak, bestStreak),
    totalWordsSpelled: current.totalWordsSpelled + wordsSpelled,
  };
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function recordUnlimitedBest(wordsSpelled: number): LocalStats {
  const current = loadStats();
  const updated: LocalStats = {
    ...current,
    unlimitedBestWords: Math.max(current.unlimitedBestWords, wordsSpelled),
    totalWordsSpelled: current.totalWordsSpelled + wordsSpelled,
  };
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}
