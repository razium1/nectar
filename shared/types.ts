export type BotDifficulty = 'casual' | 'sharp' | 'pro';

export type RoomPhase = 'lobby' | 'countdown' | 'playing' | 'turn_result' | 'finished';

export interface Player {
  id: string;
  guestId?: string;
  name: string;
  avatar: string;
  elo?: number;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  isHost: boolean;
  hearts: number;
  maxHearts: number;
  streak: number;
  bestStreak: number;
  wordsSpelled: number;
  eliminated: boolean;
  connected: boolean;
  seatIndex: number;
}

export type DifficultyMode = 'dynamic' | 'static';

export interface RoomSettings {
  maxPlayers: number;
  startingHearts: number;
  baseTimerSeconds: number;
  startTier: number;
  difficultyMode: DifficultyMode;
  allowReactions: boolean;
  isPrivate: boolean;
}

export interface WordEntry {
  word: string;
  tier: 1 | 2 | 3 | 4 | 5;
  partOfSpeech: string;
  definition: string;
  sentence: string;
}

export interface ActiveTurn {
  turnId: string;
  playerId: string;
  round: number;
  tier: 1 | 2 | 3 | 4 | 5;
  letterCount: number;
  spokenWord: string;
  partOfSpeech: string;
  definition: string;
  sentence: string;
  startedAt: number;
  endsAt: number;
  durationMs: number;
  liveInput: string;
}

export interface TurnResult {
  turnId: string;
  playerId: string;
  playerName: string;
  correct: boolean;
  reason: 'correct' | 'wrong' | 'timeout';
  submitted: string;
  correctWord: string;
  heartsRemaining: number;
  eliminated: boolean;
  streak: number;
}

export interface ReactionEvent {
  id: string;
  playerId: string;
  playerName: string;
  emoji: string;
  timestamp: number;
}

export interface EloDelta {
  playerId: string;
  before: number;
  after: number;
  delta: number;
}

export interface RoomState {
  code: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: Player[];
  activeTurn: ActiveTurn | null;
  lastResult: TurnResult | null;
  winnerId: string | null;
  round: number;
  turnCount: number;
  countdownEndsAt: number | null;
  quickMatch: boolean;
  isRated: boolean;
  eloDeltas: EloDelta[] | null;
}

export interface PlayerProfile {
  guestId: string;
  name: string;
  avatar: string;
}

export interface RatedPlayerRecord {
  guestId: string;
  name: string;
  avatar: string;
  elo: number;
  wins: number;
  losses: number;
  updatedAt: number;
}

export interface PublicLeaderboardEntry {
  rank: number;
  isMe?: boolean;
  name: string;
  avatar: string;
  elo: number;
  wins: number;
  losses: number;
}

export interface UnlimitedLeaderboardEntry {
  rank: number;
  isMe?: boolean;
  name: string;
  avatar: string;
  bestWords: number;
  bestStreak: number;
  tierReached: number;
}

export interface AvatarDef {
  id: string;
  label: string;
  unlockType: 'free' | 'streak' | 'wins' | 'elo';
  unlockValue: number;
  unlockHint: string;
}

export const PIXEL_AVATARS: AvatarDef[] = [
  { id: 'worker', label: 'WORKER', unlockType: 'free', unlockValue: 0, unlockHint: 'Starter' },
  { id: 'bumble', label: 'BUMBLE', unlockType: 'free', unlockValue: 0, unlockHint: 'Starter' },
  { id: 'monarch', label: 'MONARCH', unlockType: 'free', unlockValue: 0, unlockHint: 'Starter' },
  { id: 'orchid', label: 'ORCHID', unlockType: 'streak', unlockValue: 3, unlockHint: '3-day' },
  { id: 'carpenter', label: 'CARPENTER', unlockType: 'streak', unlockValue: 7, unlockHint: '7-day' },
  { id: 'firefly', label: 'FIREFLY', unlockType: 'streak', unlockValue: 14, unlockHint: '14-day' },
  { id: 'hornet', label: 'HORNET', unlockType: 'wins', unlockValue: 5, unlockHint: '5 wins' },
  { id: 'goldwing', label: 'GOLDWING', unlockType: 'elo', unlockValue: 1150, unlockHint: '1150 ELO' },
  { id: 'royal', label: 'ROYAL', unlockType: 'streak', unlockValue: 30, unlockHint: '30-day' },
  { id: 'queen', label: 'QUEEN', unlockType: 'elo', unlockValue: 1300, unlockHint: '1300 ELO' },
];

export const AVATARS = PIXEL_AVATARS.map((a) => a.id);

export const REACTION_EMOJIS = ['👏', '🔥', '😱', '💀', '🐝', '👀', '🎉', '😤'] as const;

export const TIER_LABELS: Record<1 | 2 | 3 | 4 | 5, { name: string; color: string }> = {
  1: { name: 'Warmup', color: '#22c55e' },
  2: { name: 'Club Bee', color: '#38bdf8' },
  3: { name: 'Regional', color: '#f59e0b' },
  4: { name: 'National', color: '#f43f5e' },
  5: { name: 'Championship', color: '#c084fc' },
};

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: RoomPhase;
  startingHearts: number;
  startTier: number;
  difficultyMode: DifficultyMode;
}

export interface DailyWordItem {
  index: number;
  tier: 1 | 2 | 3 | 4 | 5;
  word: string;
  letterCount: number;
  partOfSpeech: string;
  definition: string;
  sentence: string;
}

export interface DailyBeePuzzle {
  dateKey: string;
  puzzleNumber: number;
  nextResetAt: number;
  words: DailyWordItem[];
}

export type DailyWordStatus = 'perfect' | 'assisted' | 'missed';

export interface DailyWordAttempt {
  tier: 1 | 2 | 3 | 4 | 5;
  word: string;
  submitted: string;
  status: DailyWordStatus;
  usedHint: boolean;
  timeMs: number;
}

export interface DailyBeeResult {
  dateKey: string;
  puzzleNumber: number;
  attempts: DailyWordAttempt[];
  score: number;
  totalTimeMs: number;
  completedAt: number;
}

