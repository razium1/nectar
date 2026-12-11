import type { Server, Socket } from 'socket.io';
import {
  PIXEL_AVATARS,
  type ActiveTurn,
  type BotDifficulty,
  type EloDelta,
  type Player,
  type PlayerProfile,
  type PublicRoomSummary,
  type ReactionEvent,
  type RoomSettings,
  type RoomState,
  type TurnResult,
  type WordEntry,
} from '../../shared/types.js';
import { pickWord } from './words.js';
import { buildBotTurnPlan, pickBotPersona } from './botAI.js';
import { ratingStore } from './ratings.js';

interface InternalRoom {
  code: string;
  phase: RoomState['phase'];
  settings: RoomSettings;
  players: Player[];
  activeTurn: ActiveTurn | null;
  currentWord: WordEntry | null;
  lastResult: TurnResult | null;
  winnerId: string | null;
  round: number;
  turnCount: number;
  lastTurnSeatIndex: number;
  turnsInCurrentRound: number;
  countdownEndsAt: number | null;
  quickMatch: boolean;
  isRated: boolean;
  eloDeltas: EloDelta[] | null;
  usedWords: Set<string>;
  timers: Set<NodeJS.Timeout>;
}

interface QueueEntry {
  socket: Socket;
  profile: PlayerProfile;
  elo: number;
  rated: boolean;
  joinedAt: number;
}

const DEFAULT_SETTINGS: RoomSettings = {
  maxPlayers: 8,
  startingHearts: 3,
  baseTimerSeconds: 15,
  startTier: 1,
  difficultyMode: 'dynamic',
  allowReactions: true,
  isPrivate: true,
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existing: Map<string, InternalRoom>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

const VALID_AVATARS = new Set(PIXEL_AVATARS.map((a) => a.id));
const MAX_ACTIVE_ROOMS = 200;

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Speller';
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Speller';
}

function sanitizeAvatar(raw: unknown): string {
  if (typeof raw === 'string' && VALID_AVATARS.has(raw)) return raw;
  return 'worker';
}

function sanitizeGuestId(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(raw)) {
    return raw;
  }
  return fallback;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export class GameManager {
  private io: Server;
  private rooms = new Map<string, InternalRoom>();
  private socketToRoom = new Map<string, string>();
  private quickMatchQueue: QueueEntry[] = [];
  private reactionCooldowns = new Map<string, number>();

  constructor(io: Server) {
    this.io = io;
  }

  public getStats() {
    return {
      activeRooms: this.rooms.size,
      playersOnline: this.io.engine.clientsCount,
      queueSize: this.quickMatchQueue.length,
    };
  }

  public getPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.quickMatch) continue;
      const host = room.players.find((p) => p.isHost) ?? room.players[0];
      list.push({
        code: room.code,
        hostName: host?.name ?? 'Host',
        playerCount: room.players.length,
        maxPlayers: room.settings.maxPlayers,
        phase: room.phase,
        startingHearts: room.settings.startingHearts,
        startTier: room.settings.startTier,
        difficultyMode: room.settings.difficultyMode,
      });
    }
    // Show open lobbies first, then in-progress rooms
    return list.sort((a, b) => {
      const aOpen = a.phase === 'lobby' && a.playerCount < a.maxPlayers ? 0 : 1;
      const bOpen = b.phase === 'lobby' && b.playerCount < b.maxPlayers ? 0 : 1;
      return aOpen - bOpen;
    });
  }

  public broadcastRoomDirectory() {
    this.io.emit('rooms:list', {
      rooms: this.getPublicRooms(),
      playersOnline: this.io.engine.clientsCount,
    });
  }

  private clearRoomTimers(room: InternalRoom) {
    for (const timer of room.timers) {
      clearTimeout(timer);
    }
    room.timers.clear();
  }

  private schedule(room: InternalRoom, fn: () => void, ms: number): NodeJS.Timeout {
    const t = setTimeout(() => {
      room.timers.delete(t);
      fn();
    }, ms);
    room.timers.add(t);
    return t;
  }

  private serializeRoom(room: InternalRoom): RoomState {
    return {
      code: room.code,
      phase: room.phase,
      settings: { ...room.settings },
      // Strip private guestId from public broadcasts to prevent ELO impersonation
      players: room.players.map(({ guestId: _hidden, ...p }) => ({ ...p })),
      activeTurn: room.activeTurn ? { ...room.activeTurn } : null,
      lastResult: room.lastResult ? { ...room.lastResult } : null,
      winnerId: room.winnerId,
      round: room.round,
      turnCount: room.turnCount,
      countdownEndsAt: room.countdownEndsAt,
      quickMatch: room.quickMatch,
      isRated: room.isRated,
      eloDeltas: room.eloDeltas ? room.eloDeltas.map((d) => ({ ...d })) : null,
    };
  }

  private broadcastRoom(room: InternalRoom) {
    this.io.to(room.code).emit('room:state', this.serializeRoom(room));
    this.broadcastRoomDirectory();
  }

  private nextAvailableSeat(room: InternalRoom): number {
    const used = new Set(room.players.map((p) => p.seatIndex));
    for (let i = 0; i < 8; i++) {
      if (!used.has(i)) return i;
    }
    return room.players.length;
  }

  private removeFromQueue(socketId: string) {
    const idx = this.quickMatchQueue.findIndex((q) => q.socket.id === socketId);
    if (idx !== -1) {
      this.quickMatchQueue.splice(idx, 1);
    }
  }

  public joinQuickMatch(socket: Socket, profile: PlayerProfile, rated = false) {
    this.leaveCurrentRoom(socket);
    this.removeFromQueue(socket.id);

    const guestId = sanitizeGuestId(profile?.guestId, socket.id);
    const sanitizedProfile: PlayerProfile = {
      guestId,
      name: sanitizeName(profile?.name),
      avatar: sanitizeAvatar(profile?.avatar),
    };

    const myRecord = ratingStore.getOrCreate(
      guestId,
      sanitizedProfile.name,
      sanitizedProfile.avatar,
    );

    // Prune disconnected sockets in queue
    this.quickMatchQueue = this.quickMatchQueue.filter((q) => q.socket.connected);

    // Match within the same mode (rated vs unrated), preferring closest ELO for rated.
    // Prevent self-matching (same guestId) in Rated 1v1 to block ELO win-trading!
    const candidates = this.quickMatchQueue.filter(
      (q) => q.rated === rated && (!rated || q.profile.guestId !== guestId),
    );
    if (candidates.length > 0) {
      candidates.sort(
        (a, b) => Math.abs(a.elo - myRecord.elo) - Math.abs(b.elo - myRecord.elo),
      );
      const opponent = candidates[0];
      this.removeFromQueue(opponent.socket.id);

      const code = generateRoomCode(this.rooms);
      const settings: RoomSettings = {
        ...DEFAULT_SETTINGS,
        maxPlayers: 2,
        isPrivate: false,
      };

      const p1: Player = {
        id: opponent.socket.id,
        guestId: opponent.profile.guestId,
        name: opponent.profile.name,
        avatar: opponent.profile.avatar,
        elo: opponent.elo,
        isBot: false,
        isHost: true,
        hearts: settings.startingHearts,
        maxHearts: settings.startingHearts,
        streak: 0,
        bestStreak: 0,
        wordsSpelled: 0,
        eliminated: false,
        connected: true,
        seatIndex: 0,
      };

      const p2: Player = {
        id: socket.id,
        guestId: sanitizedProfile.guestId,
        name: sanitizedProfile.name,
        avatar: sanitizedProfile.avatar,
        elo: myRecord.elo,
        isBot: false,
        isHost: false,
        hearts: settings.startingHearts,
        maxHearts: settings.startingHearts,
        streak: 0,
        bestStreak: 0,
        wordsSpelled: 0,
        eliminated: false,
        connected: true,
        seatIndex: 1,
      };

      const room: InternalRoom = {
        code,
        phase: 'lobby',
        settings,
        players: [p1, p2],
        activeTurn: null,
        currentWord: null,
        lastResult: null,
        winnerId: null,
        round: 1,
        turnCount: 0,
        lastTurnSeatIndex: -1,
        turnsInCurrentRound: 0,
        countdownEndsAt: null,
        quickMatch: true,
        isRated: rated,
        eloDeltas: null,
        usedWords: new Set(),
        timers: new Set(),
      };

      this.rooms.set(code, room);
      this.socketToRoom.set(opponent.socket.id, code);
      this.socketToRoom.set(socket.id, code);

      opponent.socket.join(code);
      socket.join(code);

      opponent.socket.emit('queue:matched', { code, rated });
      socket.emit('queue:matched', { code, rated });

      this.beginMatchCountdown(room);
      return;
    }

    this.quickMatchQueue.push({
      socket,
      profile: sanitizedProfile,
      elo: myRecord.elo,
      rated,
      joinedAt: Date.now(),
    });
    socket.emit('queue:waiting', { position: this.quickMatchQueue.length, rated });
  }

  public leaveQuickMatch(socket: Socket) {
    this.removeFromQueue(socket.id);
    socket.emit('queue:left');
  }

  public startSoloVsBot(socket: Socket, profile: PlayerProfile, difficulty: BotDifficulty = 'sharp') {
    this.leaveCurrentRoom(socket);
    this.removeFromQueue(socket.id);

    const code = generateRoomCode(this.rooms);
    const settings: RoomSettings = {
      ...DEFAULT_SETTINGS,
      maxPlayers: 2,
      isPrivate: true,
    };

    const human: Player = {
      id: socket.id,
      name: sanitizeName(profile.name),
      avatar: profile.avatar || '🐝',
      isBot: false,
      isHost: true,
      hearts: settings.startingHearts,
      maxHearts: settings.startingHearts,
      streak: 0,
      bestStreak: 0,
      wordsSpelled: 0,
      eliminated: false,
      connected: true,
      seatIndex: 0,
    };

    const botPersona = pickBotPersona(new Set([human.name]));
    const bot: Player = {
      id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: botPersona.name,
      avatar: botPersona.avatar,
      isBot: true,
      botDifficulty: difficulty,
      isHost: false,
      hearts: settings.startingHearts,
      maxHearts: settings.startingHearts,
      streak: 0,
      bestStreak: 0,
      wordsSpelled: 0,
      eliminated: false,
      connected: true,
      seatIndex: 1,
    };

    const room: InternalRoom = {
      code,
      phase: 'lobby',
      settings,
      players: [human, bot],
      activeTurn: null,
      currentWord: null,
      lastResult: null,
      winnerId: null,
      round: 1,
      turnCount: 0,
      lastTurnSeatIndex: -1,
      turnsInCurrentRound: 0,
      countdownEndsAt: null,
      quickMatch: false,
      isRated: false,
      eloDeltas: null,
      usedWords: new Set(),
      timers: new Set(),
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socket.id, code);
    socket.join(code);

    this.beginMatchCountdown(room);
  }

  public createRoom(
    socket: Socket,
    profile: PlayerProfile,
    partialSettings?: Partial<RoomSettings>,
  ): { ok: boolean; code?: string; error?: string } {
    this.leaveCurrentRoom(socket);
    this.removeFromQueue(socket.id);

    if (this.rooms.size >= MAX_ACTIVE_ROOMS) {
      return { ok: false, error: 'Server is at room capacity. Try joining an open room!' };
    }

    const code = generateRoomCode(this.rooms);
    const settings: RoomSettings = {
      ...DEFAULT_SETTINGS,
      ...partialSettings,
      maxPlayers: clampInt(partialSettings?.maxPlayers, 2, 8, DEFAULT_SETTINGS.maxPlayers),
      startingHearts: clampInt(partialSettings?.startingHearts, 1, 5, DEFAULT_SETTINGS.startingHearts),
      baseTimerSeconds: clampInt(partialSettings?.baseTimerSeconds, 10, 25, DEFAULT_SETTINGS.baseTimerSeconds),
      startTier: clampInt(partialSettings?.startTier, 1, 5, DEFAULT_SETTINGS.startTier),
      difficultyMode:
        partialSettings?.difficultyMode === 'static' ? 'static' : 'dynamic',
    };

    const host: Player = {
      id: socket.id,
      guestId: sanitizeGuestId(profile?.guestId, socket.id),
      name: sanitizeName(profile?.name),
      avatar: sanitizeAvatar(profile?.avatar),
      isBot: false,
      isHost: true,
      hearts: settings.startingHearts,
      maxHearts: settings.startingHearts,
      streak: 0,
      bestStreak: 0,
      wordsSpelled: 0,
      eliminated: false,
      connected: true,
      seatIndex: 0,
    };

    const room: InternalRoom = {
      code,
      phase: 'lobby',
      settings,
      players: [host],
      activeTurn: null,
      currentWord: null,
      lastResult: null,
      winnerId: null,
      round: 1,
      turnCount: 0,
      lastTurnSeatIndex: -1,
      turnsInCurrentRound: 0,
      countdownEndsAt: null,
      quickMatch: false,
      isRated: false,
      eloDeltas: null,
      usedWords: new Set(),
      timers: new Set(),
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socket.id, code);
    socket.join(code);
    this.broadcastRoom(room);

    return { ok: true, code };
  }

  public joinRoom(
    socket: Socket,
    rawCode: string,
    profile: PlayerProfile,
  ): { ok: boolean; code?: string; error?: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Room not found. Double-check the 5-letter code.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'That match is already in progress.' };
    }
    if (room.players.length >= room.settings.maxPlayers) {
      return { ok: false, error: 'That room is full.' };
    }

    this.leaveCurrentRoom(socket);
    this.removeFromQueue(socket.id);

    const player: Player = {
      id: socket.id,
      name: sanitizeName(profile.name),
      avatar: profile.avatar || '🦊',
      isBot: false,
      isHost: false,
      hearts: room.settings.startingHearts,
      maxHearts: room.settings.startingHearts,
      streak: 0,
      bestStreak: 0,
      wordsSpelled: 0,
      eliminated: false,
      connected: true,
      seatIndex: this.nextAvailableSeat(room),
    };

    room.players.push(player);
    this.socketToRoom.set(socket.id, code);
    socket.join(code);
    this.broadcastRoom(room);

    return { ok: true, code };
  }

  public updateSettings(socket: Socket, partial: Partial<RoomSettings>) {
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.phase !== 'lobby') return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player?.isHost) return;

    room.settings = {
      ...room.settings,
      ...partial,
      maxPlayers: Math.min(8, Math.max(2, partial.maxPlayers ?? room.settings.maxPlayers)),
      startingHearts: Math.min(5, Math.max(1, partial.startingHearts ?? room.settings.startingHearts)),
      baseTimerSeconds: Math.min(25, Math.max(10, partial.baseTimerSeconds ?? room.settings.baseTimerSeconds)),
      startTier: Math.min(5, Math.max(1, partial.startTier ?? room.settings.startTier)),
    };

    for (const p of room.players) {
      p.hearts = room.settings.startingHearts;
      p.maxHearts = room.settings.startingHearts;
    }

    this.broadcastRoom(room);
  }

  public addBot(socket: Socket, difficulty: BotDifficulty = 'sharp') {
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.phase !== 'lobby') return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player?.isHost) return;
    if (room.players.length >= room.settings.maxPlayers) return;

    const existingNames = new Set(room.players.map((p) => p.name));
    const persona = pickBotPersona(existingNames);

    const bot: Player = {
      id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: persona.name,
      avatar: persona.avatar,
      isBot: true,
      botDifficulty: difficulty,
      isHost: false,
      hearts: room.settings.startingHearts,
      maxHearts: room.settings.startingHearts,
      streak: 0,
      bestStreak: 0,
      wordsSpelled: 0,
      eliminated: false,
      connected: true,
      seatIndex: this.nextAvailableSeat(room),
    };

    room.players.push(bot);
    this.broadcastRoom(room);
  }

  public removeBot(socket: Socket, botId: string) {
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.phase !== 'lobby') return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player?.isHost) return;

    room.players = room.players.filter((p) => !(p.id === botId && p.isBot));
    this.broadcastRoom(room);
  }

  public startGame(socket: Socket): { ok: boolean; error?: string } {
    const room = this.getRoomForSocket(socket.id);
    if (!room) return { ok: false, error: 'Not in a room.' };
    if (room.phase !== 'lobby') return { ok: false, error: 'Game already started.' };

    const player = room.players.find((p) => p.id === socket.id);
    if (!player?.isHost) return { ok: false, error: 'Only the host can start.' };
    if (room.players.length < 2) {
      return { ok: false, error: 'Add at least one opponent or AI bot to start!' };
    }

    this.beginMatchCountdown(room);
    return { ok: true };
  }

  public rematch(socket: Socket) {
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.phase !== 'finished') return;

    // Allow host (or anyone in quickMatch) to trigger rematch
    const player = room.players.find((p) => p.id === socket.id);
    if (!player) return;
    if (!room.quickMatch && !player.isHost) return;

    // Remove disconnected humans
    room.players = room.players.filter((p) => p.isBot || p.connected);
    if (room.players.length < 2) {
      room.phase = 'lobby';
      room.winnerId = null;
      room.lastResult = null;
      this.broadcastRoom(room);
      return;
    }

    this.beginMatchCountdown(room);
  }

  public returnToLobby(socket: Socket) {
    const room = this.getRoomForSocket(socket.id);
    if (!room) return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player?.isHost) return;

    this.clearRoomTimers(room);
    room.phase = 'lobby';
    room.activeTurn = null;
    room.currentWord = null;
    room.lastResult = null;
    room.winnerId = null;
    room.countdownEndsAt = null;
    room.players = room.players.filter((p) => p.isBot || p.connected);
    for (const p of room.players) {
      p.hearts = room.settings.startingHearts;
      p.maxHearts = room.settings.startingHearts;
      p.streak = 0;
      p.eliminated = false;
    }
    this.broadcastRoom(room);
  }

  private beginMatchCountdown(room: InternalRoom) {
    this.clearRoomTimers(room);
    room.usedWords.clear();
    room.round = 1;
    room.turnCount = 0;
    room.lastTurnSeatIndex = -1;
    room.turnsInCurrentRound = 0;
    room.winnerId = null;
    room.lastResult = null;
    room.activeTurn = null;
    room.currentWord = null;
    room.eloDeltas = null;

    for (const p of room.players) {
      p.hearts = room.settings.startingHearts;
      p.maxHearts = room.settings.startingHearts;
      p.streak = 0;
      p.bestStreak = 0;
      p.wordsSpelled = 0;
      p.eliminated = false;
    }

    room.phase = 'countdown';
    room.countdownEndsAt = Date.now() + 3000;
    this.broadcastRoom(room);

    this.schedule(room, () => {
      if (!this.rooms.has(room.code)) return;
      room.countdownEndsAt = null;
      this.startNextTurn(room);
    }, 3000);
  }

  private computeCurrentTier(room: InternalRoom): 1 | 2 | 3 | 4 | 5 {
    if (room.settings.difficultyMode === 'static') {
      return Math.min(5, Math.max(1, room.settings.startTier)) as 1 | 2 | 3 | 4 | 5;
    }
    // Dynamic: escalate +1 tier every 2 full rounds
    const escalation = Math.floor((room.round - 1) / 2);
    const tier = Math.min(5, Math.max(1, room.settings.startTier + escalation));
    return tier as 1 | 2 | 3 | 4 | 5;
  }

  private computeTurnDurationMs(room: InternalRoom, tier: number): number {
    // Tighten timer slightly on higher tiers (down to min 9s)
    const reduction = Math.max(0, tier - 1);
    const seconds = Math.max(9, room.settings.baseTimerSeconds - reduction);
    return seconds * 1000;
  }

  private pickNextPlayer(room: InternalRoom): Player | null {
    const alive = room.players
      .filter((p) => !p.eliminated)
      .sort((a, b) => a.seatIndex - b.seatIndex);

    if (alive.length === 0) return null;

    if (room.lastTurnSeatIndex === -1) {
      // Randomize starting seat on turn 1
      const first = alive[Math.floor(Math.random() * alive.length)];
      return first;
    }

    const next = alive.find((p) => p.seatIndex > room.lastTurnSeatIndex);
    return next ?? alive[0];
  }

  private startNextTurn(room: InternalRoom) {
    this.clearRoomTimers(room);

    const alive = room.players.filter((p) => !p.eliminated);
    if (alive.length <= 1) {
      this.finishMatch(room, alive[0]?.id ?? null);
      return;
    }

    const activePlayer = this.pickNextPlayer(room);
    if (!activePlayer) {
      this.finishMatch(room, null);
      return;
    }

    if (room.turnsInCurrentRound >= alive.length) {
      room.round += 1;
      room.turnsInCurrentRound = 0;
    }

    room.turnCount += 1;
    room.turnsInCurrentRound += 1;
    room.lastTurnSeatIndex = activePlayer.seatIndex;

    const tier = this.computeCurrentTier(room);
    const wordEntry = pickWord(tier, room.usedWords);
    room.usedWords.add(wordEntry.word.toLowerCase());
    room.currentWord = wordEntry;

    const durationMs = this.computeTurnDurationMs(room, tier);
    const now = Date.now();
    const turnId = `t-${room.turnCount}-${now}`;

    room.activeTurn = {
      turnId,
      playerId: activePlayer.id,
      round: room.round,
      tier,
      letterCount: wordEntry.word.length,
      spokenWord: wordEntry.word,
      partOfSpeech: wordEntry.partOfSpeech,
      definition: wordEntry.definition,
      sentence: wordEntry.sentence,
      startedAt: now,
      endsAt: now + durationMs,
      durationMs,
      liveInput: '',
    };

    room.phase = 'playing';
    room.lastResult = null;
    this.broadcastRoom(room);

    // Authoritative turn timeout
    this.schedule(room, () => {
      if (room.phase === 'playing' && room.activeTurn?.turnId === turnId) {
        this.resolveTurn(room, activePlayer.id, room.activeTurn.liveInput, true);
      }
    }, durationMs + 150);

    // If active player is a bot, schedule realistic live keystrokes
    if (activePlayer.isBot) {
      const plan = buildBotTurnPlan(
        wordEntry.word,
        tier,
        activePlayer.botDifficulty ?? 'sharp',
        durationMs,
      );

      for (const step of plan.steps) {
        this.schedule(room, () => {
          if (room.phase !== 'playing' || room.activeTurn?.turnId !== turnId) return;
          room.activeTurn.liveInput = step.text;
          this.io.to(room.code).emit('turn:typing', {
            turnId,
            playerId: activePlayer.id,
            input: step.text,
          });
        }, step.delayMs);
      }

      this.schedule(room, () => {
        if (room.phase !== 'playing' || room.activeTurn?.turnId !== turnId) return;
        this.resolveTurn(room, activePlayer.id, plan.finalSubmission, false);
      }, plan.submitDelayMs);
    } else if (!activePlayer.connected) {
      // Disconnected human: auto-timeout quickly so the lobby isn't stuck waiting 15s
      this.schedule(room, () => {
        if (room.phase === 'playing' && room.activeTurn?.turnId === turnId) {
          this.resolveTurn(room, activePlayer.id, '', true);
        }
      }, 2500);
    }
  }

  public handleTyping(socket: Socket, rawInput: string) {
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.phase !== 'playing' || !room.activeTurn) return;
    if (room.activeTurn.playerId !== socket.id) return;

    // Keep letters only, max 32 chars
    const cleaned = rawInput.replace(/[^a-zA-Z]/g, '').slice(0, 32);
    room.activeTurn.liveInput = cleaned;

    socket.to(room.code).emit('turn:typing', {
      turnId: room.activeTurn.turnId,
      playerId: socket.id,
      input: cleaned,
    });
  }

  public handleSubmit(socket: Socket, rawSubmission: string) {
    const room = this.getRoomForSocket(socket.id);
    if (!room || room.phase !== 'playing' || !room.activeTurn) return;
    if (room.activeTurn.playerId !== socket.id) return;

    const cleaned = rawSubmission.replace(/[^a-zA-Z]/g, '').slice(0, 32);
    this.resolveTurn(room, socket.id, cleaned, false);
  }

  private resolveTurn(
    room: InternalRoom,
    playerId: string,
    submitted: string,
    timedOut: boolean,
  ) {
    if (room.phase !== 'playing' || !room.activeTurn || !room.currentWord) return;
    this.clearRoomTimers(room);

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return;

    const target = room.currentWord.word;
    const normalizedSub = submitted.trim().toLowerCase();
    const isCorrect = normalizedSub.length > 0 && normalizedSub === target.toLowerCase();

    if (isCorrect) {
      player.streak += 1;
      player.wordsSpelled += 1;
      if (player.streak > player.bestStreak) {
        player.bestStreak = player.streak;
      }
    } else {
      player.streak = 0;
      player.hearts = Math.max(0, player.hearts - 1);
      if (player.hearts === 0) {
        player.eliminated = true;
      }
    }

    const result: TurnResult = {
      turnId: room.activeTurn.turnId,
      playerId: player.id,
      playerName: player.name,
      correct: isCorrect,
      reason: isCorrect ? 'correct' : timedOut ? 'timeout' : 'wrong',
      submitted,
      correctWord: target,
      heartsRemaining: player.hearts,
      eliminated: player.eliminated,
      streak: player.streak,
    };

    room.phase = 'turn_result';
    room.lastResult = result;
    room.activeTurn = null;
    this.broadcastRoom(room);

    const pauseMs = isCorrect ? 1800 : 2500;
    this.schedule(room, () => {
      if (!this.rooms.has(room.code)) return;
      const alive = room.players.filter((p) => !p.eliminated);
      if (alive.length <= 1) {
        this.finishMatch(room, alive[0]?.id ?? null);
      } else {
        this.startNextTurn(room);
      }
    }, pauseMs);
  }

  private finishMatch(room: InternalRoom, winnerId: string | null) {
    this.clearRoomTimers(room);
    room.phase = 'finished';
    room.winnerId = winnerId;
    room.activeTurn = null;

    // Update ELO if this was a Rated 1v1 human match
    if (room.isRated && winnerId && room.players.length === 2) {
      const winner = room.players.find((p) => p.id === winnerId);
      const loser = room.players.find((p) => p.id !== winnerId);
      if (winner && loser && !winner.isBot && !loser.isBot) {
        const res = ratingStore.recordRatedMatch(
          { guestId: winner.guestId || winner.id, name: winner.name, avatar: winner.avatar },
          { guestId: loser.guestId || loser.id, name: loser.name, avatar: loser.avatar },
        );
        winner.elo = res.winner.after;
        loser.elo = res.loser.after;
        room.eloDeltas = [
          { playerId: winner.id, ...res.winner },
          { playerId: loser.id, ...res.loser },
        ];
      }
    }

    this.broadcastRoom(room);
  }

  public sendReaction(socket: Socket, emoji: string) {
    const room = this.getRoomForSocket(socket.id);
    if (!room || !room.settings.allowReactions) return;
    const player = room.players.find((p) => p.id === socket.id);
    if (!player) return;

    const now = Date.now();
    const last = this.reactionCooldowns.get(socket.id) ?? 0;
    if (now - last < 450) return;
    this.reactionCooldowns.set(socket.id, now);

    const event: ReactionEvent = {
      id: `${socket.id}-${now}`,
      playerId: player.id,
      playerName: player.name,
      emoji: emoji.slice(0, 4),
      timestamp: now,
    };

    this.io.to(room.code).emit('room:reaction', event);
  }

  public leaveCurrentRoom(socket: Socket) {
    const code = this.socketToRoom.get(socket.id);
    if (!code) return;
    this.socketToRoom.delete(socket.id);
    socket.leave(code);

    const room = this.rooms.get(code);
    if (!room) return;

    const leaving = room.players.find((p) => p.id === socket.id);
    if (!leaving) return;

    if (room.phase === 'lobby' || room.phase === 'finished') {
      room.players = room.players.filter((p) => p.id !== socket.id);
    } else {
      leaving.connected = false;
      leaving.eliminated = true;
      leaving.hearts = 0;

      // If it was their turn, resolve immediately
      if (room.phase === 'playing' && room.activeTurn?.playerId === socket.id) {
        this.resolveTurn(room, socket.id, '', true);
      } else {
        const alive = room.players.filter((p) => !p.eliminated);
        if (alive.length <= 1) {
          this.finishMatch(room, alive[0]?.id ?? null);
        }
      }
    }

    // Check if any connected humans remain
    const remainingHumans = room.players.filter((p) => !p.isBot && p.connected);
    if (remainingHumans.length === 0) {
      this.clearRoomTimers(room);
      this.rooms.delete(code);
      this.broadcastRoomDirectory();
      return;
    }

    // Transfer host if host left
    if (leaving.isHost) {
      leaving.isHost = false;
      remainingHumans[0].isHost = true;
    }

    this.broadcastRoom(room);
  }

  public handleDisconnect(socket: Socket) {
    this.removeFromQueue(socket.id);
    this.reactionCooldowns.delete(socket.id);
    this.leaveCurrentRoom(socket);
  }

  private getRoomForSocket(socketId: string): InternalRoom | undefined {
    const code = this.socketToRoom.get(socketId);
    if (!code) return undefined;
    return this.rooms.get(code);
  }
}
