import React, { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Copy,
  Crown,
  Heart,
  Lock,
  Play,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  TIER_LABELS,
  type BotDifficulty,
  type RoomSettings,
  type RoomState,
} from '../../../shared/types';
import { PixelAvatar } from './PixelSprites';

interface LobbyViewProps {
  room: RoomState;
  myId: string;
  error: string | null;
  onUpdateSettings: (partial: Partial<RoomSettings>) => void;
  onAddBot: (difficulty: BotDifficulty) => void;
  onRemoveBot: (botId: string) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  room,
  myId,
  error,
  onUpdateSettings,
  onAddBot,
  onRemoveBot,
  onStartGame,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const [botDiff, setBotDiff] = useState<BotDifficulty>('sharp');

  const me = room.players.find((p) => p.id === myId);
  const isHost = Boolean(me?.isHost);
  const canStart = isHost && room.players.length >= 2;

  const copyInviteLink = async () => {
    const url = `${window.location.origin}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="lobby-shell">
      <header className="lobby-topbar">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave}>
          <ArrowLeft size={16} /> Leave
        </button>

        <div className="room-code-banner">
          <span className="room-code-label">ROOM CODE</span>
          <strong className="room-code-value">{room.code}</strong>
          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={copyInviteLink}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied Link!' : 'Copy Invite'}
          </button>
        </div>

        <div className="lobby-count-pill">
          <Users size={15} /> {room.players.length} / {room.settings.maxPlayers}
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="lobby-grid">
        {/* Players Roster */}
        <section className="arcade-card lobby-players">
          <div className="card-header">
            <h2>Spellers on Stage</h2>
            {isHost && room.players.length < room.settings.maxPlayers && (
              <div className="add-bot-bar">
                <select
                  aria-label="Bot difficulty"
                  value={botDiff}
                  onChange={(e) => setBotDiff(e.target.value as BotDifficulty)}
                  className="arcade-select"
                >
                  <option value="casual">Casual Bot</option>
                  <option value="sharp">Sharp Bot</option>
                  <option value="pro">Pro Bot</option>
                </select>
                <button
                  type="button"
                  className="btn btn-cyan btn-sm"
                  onClick={() => onAddBot(botDiff)}
                >
                  <Bot size={15} /> + Bot
                </button>
              </div>
            )}
          </div>

          <div className="roster-list">
            {room.players.map((p) => (
              <div
                key={p.id}
                className={`roster-item ${p.id === myId ? 'is-me' : ''}`}
              >
                <div className="roster-avatar">
                  <PixelAvatar avatarId={p.avatar} size={32} />
                </div>
                <div className="roster-info">
                  <div className="roster-name">
                    <span>{p.name}</span>
                    {p.id === myId && <span className="tag tag-me">YOU</span>}
                    {p.isHost && (
                      <span className="tag tag-host">
                        <Crown size={11} /> HOST
                      </span>
                    )}
                    {p.isBot && (
                      <span className="tag tag-bot">
                        <Bot size={11} /> {p.botDifficulty?.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="roster-hearts">
                    {Array.from({ length: room.settings.startingHearts }).map((_, i) => (
                      <Heart key={i} size={13} fill="#fb7185" color="#fb7185" />
                    ))}
                  </div>
                </div>
                {isHost && p.isBot && (
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="Remove bot"
                    onClick={() => onRemoveBot(p.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}

            {room.players.length < 2 && (
              <div className="empty-seat-hint">
                Share code <strong>{room.code}</strong> with friends or add an AI bot to start!
              </div>
            )}
          </div>
        </section>

        {/* Match Settings */}
        <section className="arcade-card lobby-settings">
          <div className="card-header">
            <h2>
              <Sliders size={18} /> Stage Rules
            </h2>
            {!isHost && <span className="muted-note">Host controls rules</span>}
          </div>

          <div className="setting-row">
            <div className="setting-label">
              <Heart size={16} color="#fb7185" />
              <div>
                <strong>Lives (Hearts)</strong>
                <span>{room.settings.startingHearts === 1 ? 'Sudden Death!' : 'Misses before elimination'}</span>
              </div>
            </div>
            <div className="pill-group">
              {[1, 2, 3, 4, 5].map((h) => (
                <button
                  key={h}
                  type="button"
                  disabled={!isHost}
                  className={`pill-btn ${room.settings.startingHearts === h ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ startingHearts: h })}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-label">
              <Clock size={16} color="#38bdf8" />
              <div>
                <strong>Turn Timer</strong>
                <span>Tightens slightly in later tiers</span>
              </div>
            </div>
            <div className="pill-group">
              {[12, 15, 18, 22].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={!isHost}
                  className={`pill-btn ${room.settings.baseTimerSeconds === sec ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ baseTimerSeconds: sec })}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-label">
              <Sparkles
                size={16}
                color={TIER_LABELS[room.settings.startTier as 1 | 2 | 3 | 4 | 5].color}
              />
              <div>
                <strong>
                  {room.settings.difficultyMode === 'static'
                    ? 'Locked Difficulty'
                    : 'Starting Difficulty'}
                </strong>
                <span
                  style={{
                    color: TIER_LABELS[room.settings.startTier as 1 | 2 | 3 | 4 | 5].color,
                  }}
                >
                  Tier {room.settings.startTier} •{' '}
                  {TIER_LABELS[room.settings.startTier as 1 | 2 | 3 | 4 | 5].name}
                </span>
              </div>
            </div>
            <div className="pill-group">
              {([1, 2, 3, 4, 5] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  disabled={!isHost}
                  className={`pill-btn ${room.settings.startTier === tier ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ startTier: tier })}
                  title={TIER_LABELS[tier].name}
                >
                  T{tier}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-label">
              {room.settings.difficultyMode === 'dynamic' ? (
                <TrendingUp size={16} color="#4ade80" />
              ) : (
                <Lock size={16} color="#fbbf24" />
              )}
              <div>
                <strong>Difficulty Scaling</strong>
                <span>
                  {room.settings.difficultyMode === 'dynamic'
                    ? `Dynamic: escalates +1 tier every 2 rounds (T${room.settings.startTier} → T5)`
                    : `Static: stays at Tier ${room.settings.startTier} (${TIER_LABELS[room.settings.startTier as 1 | 2 | 3 | 4 | 5].name}) all game`}
                </span>
              </div>
            </div>
            <div className="pill-group">
              <button
                type="button"
                disabled={!isHost}
                className={`pill-btn ${room.settings.difficultyMode === 'dynamic' ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ difficultyMode: 'dynamic' })}
              >
                DYNAMIC
              </button>
              <button
                type="button"
                disabled={!isHost}
                className={`pill-btn ${room.settings.difficultyMode === 'static' ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ difficultyMode: 'static' })}
              >
                STATIC
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-label">
              <Users size={16} color="#c084fc" />
              <div>
                <strong>Max Players</strong>
                <span>1v1 duel up to 8-player party</span>
              </div>
            </div>
            <div className="pill-group">
              {[2, 4, 6, 8].map((cap) => (
                <button
                  key={cap}
                  type="button"
                  disabled={!isHost || cap < room.players.length}
                  className={`pill-btn ${room.settings.maxPlayers === cap ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ maxPlayers: cap })}
                >
                  {cap}
                </button>
              ))}
            </div>
          </div>

          <div className="lobby-start-footer">
            {isHost ? (
              <button
                type="button"
                className="btn btn-gold btn-lg btn-block"
                disabled={!canStart}
                onClick={onStartGame}
              >
                <Play size={20} fill="currentColor" />
                {canStart ? 'START SPELLING BEE' : 'NEED AT LEAST 2 SPELLERS'}
              </button>
            ) : (
              <div className="waiting-host-banner">
                Waiting for the host to start the match...
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
