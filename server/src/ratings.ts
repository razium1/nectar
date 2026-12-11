import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  PublicLeaderboardEntry,
  RatedPlayerRecord,
  UnlimitedLeaderboardEntry,
} from '../../shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const RATINGS_FILE = path.join(DATA_DIR, 'ratings.json');
const UNLIMITED_FILE = path.join(DATA_DIR, 'unlimited.json');

interface UnlimitedRecord {
  guestId: string;
  name: string;
  avatar: string;
  bestWords: number;
  bestStreak: number;
  tierReached: number;
  updatedAt: number;
}

const STARTING_ELO = 1000;
const K_FACTOR = 32;

class RatingStore {
  private records = new Map<string, RatedPlayerRecord>();
  private unlimited = new Map<string, UnlimitedRecord>();

  constructor() {
    this.load();
  }

  private load() {
    try {
      if (fs.existsSync(RATINGS_FILE)) {
        const raw = fs.readFileSync(RATINGS_FILE, 'utf-8');
        const list = JSON.parse(raw) as RatedPlayerRecord[];
        for (const rec of list) {
          if (rec && rec.guestId) {
            this.records.set(rec.guestId, rec);
          }
        }
      }
      if (fs.existsSync(UNLIMITED_FILE)) {
        const raw = fs.readFileSync(UNLIMITED_FILE, 'utf-8');
        const list = JSON.parse(raw) as UnlimitedRecord[];
        for (const rec of list) {
          if (rec && rec.guestId) {
            this.unlimited.set(rec.guestId, rec);
          }
        }
      }
    } catch {
      // Start fresh if file unreadable
    }
  }

  private save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(
        RATINGS_FILE,
        JSON.stringify(Array.from(this.records.values()), null, 2),
        'utf-8',
      );
      fs.writeFileSync(
        UNLIMITED_FILE,
        JSON.stringify(Array.from(this.unlimited.values()), null, 2),
        'utf-8',
      );
    } catch {
      // Ignore disk write errors in read-only environments
    }
  }

  public getOrCreate(guestId: string, name: string, avatar: string): RatedPlayerRecord {
    const existing = this.records.get(guestId);
    if (existing) {
      existing.name = name;
      existing.avatar = avatar;
      return existing;
    }
    const created: RatedPlayerRecord = {
      guestId,
      name,
      avatar,
      elo: STARTING_ELO,
      wins: 0,
      losses: 0,
      updatedAt: Date.now(),
    };
    this.records.set(guestId, created);
    return created;
  }

  public getByGuestId(guestId: string): RatedPlayerRecord | null {
    return this.records.get(guestId) ?? null;
  }

  public recordRatedMatch(
    winner: { guestId: string; name: string; avatar: string },
    loser: { guestId: string; name: string; avatar: string },
  ) {
    const wRec = this.getOrCreate(winner.guestId, winner.name, winner.avatar);
    const lRec = this.getOrCreate(loser.guestId, loser.name, loser.avatar);

    const wBefore = wRec.elo;
    const lBefore = lRec.elo;

    const expectedWin = 1 / (1 + Math.pow(10, (lBefore - wBefore) / 400));
    const expectedLoss = 1 - expectedWin;

    const wDelta = Math.max(4, Math.round(K_FACTOR * (1 - expectedWin)));
    const lDelta = -Math.max(4, Math.round(K_FACTOR * expectedLoss));

    wRec.elo = Math.max(100, wBefore + wDelta);
    wRec.wins += 1;
    wRec.updatedAt = Date.now();

    lRec.elo = Math.max(100, lBefore + lDelta);
    lRec.losses += 1;
    lRec.updatedAt = Date.now();

    this.save();

    return {
      winner: { before: wBefore, after: wRec.elo, delta: wRec.elo - wBefore },
      loser: { before: lBefore, after: lRec.elo, delta: lRec.elo - lBefore },
    };
  }

  public getLeaderboard(limit = 25, requesterGuestId?: string): PublicLeaderboardEntry[] {
    return Array.from(this.records.values())
      .filter((r) => r.wins + r.losses > 0)
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins)
      .slice(0, limit)
      .map((r, idx) => ({
        rank: idx + 1,
        isMe: requesterGuestId ? r.guestId === requesterGuestId : undefined,
        name: r.name,
        avatar: r.avatar,
        elo: r.elo,
        wins: r.wins,
        losses: r.losses,
      }));
  }

  public recordUnlimitedRun(payload: {
    guestId: string;
    name: string;
    avatar: string;
    words: number;
    bestStreak: number;
    tierReached: number;
  }) {
    if (payload.words <= 0) return;
    const existing = this.unlimited.get(payload.guestId);
    if (!existing) {
      this.unlimited.set(payload.guestId, {
        guestId: payload.guestId,
        name: payload.name,
        avatar: payload.avatar,
        bestWords: payload.words,
        bestStreak: payload.bestStreak,
        tierReached: payload.tierReached,
        updatedAt: Date.now(),
      });
      this.save();
      return;
    }
    existing.name = payload.name;
    existing.avatar = payload.avatar;
    if (
      payload.words > existing.bestWords ||
      (payload.words === existing.bestWords && payload.bestStreak > existing.bestStreak)
    ) {
      existing.bestWords = payload.words;
      existing.bestStreak = payload.bestStreak;
      existing.tierReached = payload.tierReached;
      existing.updatedAt = Date.now();
    }
    this.save();
  }

  public getUnlimitedLeaderboard(
    limit = 25,
    requesterGuestId?: string,
  ): UnlimitedLeaderboardEntry[] {
    return Array.from(this.unlimited.values())
      .filter((r) => r.bestWords > 0)
      .sort((a, b) => b.bestWords - a.bestWords || b.bestStreak - a.bestStreak)
      .slice(0, limit)
      .map((r, idx) => ({
        rank: idx + 1,
        isMe: requesterGuestId ? r.guestId === requesterGuestId : undefined,
        name: r.name,
        avatar: r.avatar,
        bestWords: r.bestWords,
        bestStreak: r.bestStreak,
        tierReached: r.tierReached,
      }));
  }
}

export const ratingStore = new RatingStore();
