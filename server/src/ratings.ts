import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { PublicLeaderboardEntry, RatedPlayerRecord } from '../../shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const RATINGS_FILE = path.join(DATA_DIR, 'ratings.json');

const STARTING_ELO = 1000;
const K_FACTOR = 32;

class RatingStore {
  private records = new Map<string, RatedPlayerRecord>();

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
    } catch {
      // Start fresh if file unreadable
    }
  }

  private save() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const list = Array.from(this.records.values());
      fs.writeFileSync(RATINGS_FILE, JSON.stringify(list, null, 2), 'utf-8');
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
}

export const ratingStore = new RatingStore();
