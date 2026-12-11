import React, { useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Flame,
  HelpCircle,
  Infinity as InfinityIcon,
  Lock,
  Trophy,
  X,
} from 'lucide-react';
import {
  PIXEL_AVATARS,
  type BotDifficulty,
  type DailyBeePuzzle,
  type PlayerProfile,
  type PublicRoomSummary,
} from '../../../shared/types';
import { statusToEmoji, type DailyBeeHistory } from '../utils/daily';
import type { LocalStats } from '../utils/storage';
import {
  PixelBee,
  PixelGardenLandingScene,
  PixelMoonlitGardenBackdrop,
} from './PixelArt';
import { isAvatarUnlocked, PixelAvatar } from './PixelSprites';
import { AudioPopover } from './AudioPopover';
import { ProfileModal } from './ProfileModal';

interface HomeViewProps {
  profile: PlayerProfile;
  onChangeProfile: (p: PlayerProfile) => void;
  stats: LocalStats;
  myElo: number;
  connected: boolean;
  playersOnline: number;
  publicRooms: PublicRoomSummary[];
  inQueue: boolean;
  queueRated: boolean;
  error: string | null;
  dailyPuzzle: DailyBeePuzzle | null;
  dailyHistory: DailyBeeHistory;
  onOpenDailyBee: () => void;
  onOpenArchive: () => void;
  onOpenUnlimited: () => void;
  onOpenLeaderboard: () => void;
  onQuickMatch: (rated: boolean) => void;
  onCancelQueue: () => void;
  onSoloBot: (difficulty: BotDifficulty) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
}

type HomeTab = 'daily' | 'swarm';
type SwarmMode = '1v1' | 'bot' | 'party';

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  onChangeProfile,
  stats,
  myElo,
  connected,
  playersOnline,
  publicRooms,
  inQueue,
  queueRated,
  error,
  dailyPuzzle,
  dailyHistory,
  onOpenDailyBee,
  onOpenArchive,
  onOpenUnlimited,
  onOpenLeaderboard,
  onQuickMatch,
  onCancelQueue,
  onSoloBot,
  onCreateRoom,
  onJoinRoom,
}) => {
  const [view, setView] = useState<HomeTab>('daily');
  const [swarmMode, setSwarmMode] = useState<SwarmMode>('1v1');
  const [botDiff, setBotDiff] = useState<BotDifficulty>('sharp');
  const [joinCode, setJoinCode] = useState('');
  const [showHowTo, setShowHowTo] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const todayDailyResult = dailyPuzzle
    ? dailyHistory.resultsByDate[dailyPuzzle.dateKey] ?? null
    : null;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinCode.trim().length >= 4) {
      onJoinRoom(joinCode.trim().toUpperCase());
    }
  };

  // ==================== VIEW 1: THE DAILY BEE LANDING ====================
  if (view === 'daily') {
    return (
      <div className="landing-screen">
        <PixelGardenLandingScene />
        <div className="scanline-overlay" aria-hidden="true" />

        {/* Top Corner Minimal Pixel Controls */}
        <div className="corner-controls left">
          <button
            type="button"
            className="pixel-icon-btn profile-pill-btn"
            onClick={() => setShowProfile(true)}
            title="Edit Speller Profile & Bee Avatar"
          >
            <PixelAvatar avatarId={profile.avatar} size={20} />
            <span className="profile-pill-name">{profile.name || 'Speller'}</span>
          </button>
        </div>

        <div className="corner-controls right">
          <AudioPopover compact />
          <button
            type="button"
            className="pixel-icon-btn"
            onClick={() => setShowHowTo(true)}
            title="How to Play"
            aria-label="How to Play"
          >
            <HelpCircle size={16} />
          </button>
        </div>

        {/* Upper Sky Title Block */}
        <header className="landing-header">
          <h1 className="pixel-logo" data-text="NECTAR">
            NECTAR
          </h1>
          <div className="pixel-subtitle">THE DAILY BEE</div>
          <p className="pixel-tagline">
            5 spoken words · Warmup to Championship · share your grid
          </p>
        </header>

        {/* Lower Depth Action Stack */}
        <main className="landing-cta-stack">
          {error && <div className="error-banner">{error}</div>}

          {/* Primary Daily Bee Action Box */}
          <button
            type="button"
            className="daily-begin-btn"
            disabled={!dailyPuzzle}
            onClick={onOpenDailyBee}
          >
            {todayDailyResult ? (
              <span>
                ★ VIEW DAILY RESULT ·{' '}
                {todayDailyResult.attempts.map((a) => statusToEmoji(a.status)).join('')}{' '}
                ({todayDailyResult.score}/5) ★
              </span>
            ) : (
              <span>▼ BEGIN DAILY BEE ▼</span>
            )}
          </button>

          {/* Secondary Mode Cards: Hive Party + Unlimited */}
          <div className="landing-mode-row">
            <button
              type="button"
              className="swarm-portal-btn"
              onClick={() => setView('swarm')}
            >
              <span className="portal-tag">LIVE · MULTIPLAYER</span>
              <div className="portal-main">
                <span className="portal-title">🐝 HIVE PARTY</span>
                <span className="portal-live">
                  <span className={`live-dot ${connected ? 'on' : ''}`} />
                  {connected ? `${Math.max(1, playersOnline)} online` : 'connecting...'}
                </span>
              </div>
            </button>

            <button
              type="button"
              className="unlimited-portal-btn"
              onClick={onOpenUnlimited}
            >
              <span className="portal-tag cyan">SOLO · ENDLESS</span>
              <div className="portal-main">
                <span className="portal-title">
                  <InfinityIcon size={16} /> UNLIMITED
                </span>
                <span className="portal-live">
                  {stats.unlimitedBestWords > 0
                    ? `Best ${stats.unlimitedBestWords}`
                    : '3 hearts · climb tiers'}
                </span>
              </div>
            </button>
          </div>

          {/* Bottom Meta Strip */}
          <div className="landing-meta-bar">
            <span className="meta-stat">
              BEE #{dailyPuzzle?.puzzleNumber ?? 1} · STREAK {dailyHistory.currentStreak}
            </span>
            <div className="meta-actions">
              <button
                type="button"
                className="meta-chip"
                onClick={onOpenArchive}
              >
                <CalendarDays size={12} /> ARCHIVE ↺
              </button>
              <button
                type="button"
                className="meta-chip"
                onClick={onOpenLeaderboard}
              >
                <Trophy size={12} /> LEADERBOARD
              </button>
              <button
                type="button"
                className="meta-chip"
                onClick={() => setShowHowTo(true)}
              >
                ? RULES
              </button>
            </div>
          </div>
        </main>

        {/* Profile Modal */}
        {showProfile && (
          <ProfileModal
            profile={profile}
            onChangeProfile={onChangeProfile}
            dailyBestStreak={dailyHistory.bestStreak}
            wins={stats.wins}
            elo={myElo}
            onClose={() => setShowProfile(false)}
          />
        )}

        {/* How to Play Modal */}
        {showHowTo && (
          <div className="pixel-modal-backdrop" onClick={() => setShowHowTo(false)}>
            <div className="pixel-modal" onClick={(e) => e.stopPropagation()}>
              <div className="panel-divider-header">
                <span>HOW TO PLAY</span>
                <button
                  type="button"
                  className="pixel-close-btn"
                  onClick={() => setShowHowTo(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <ul className="howto-list">
                <li>
                  <strong>THE DAILY BEE:</strong> 5 spoken words every day, climbing from{' '}
                  <em>Tier 1 Warmup</em> to <em>Tier 5 Championship</em>. Nail a word with no
                  lifelines for 🟩, use Slow/Sentence hints for 🟨, and share your grid!
                </li>
                <li>
                  <strong>HIVE PARTY (1v1 &amp; 2–8 Players):</strong> The spotlight jumps from
                  player to player around the moonlit garden. Hear the word, type it live while
                  everyone watches every keystroke, and protect your 3 hearts!
                </li>
                <li>
                  <strong>FAIR PLAY:</strong> Copy/paste and browser spellcheck are disabled.
                  Press <kbd>Tab</kbd> anytime to replay the announcer!
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW 2: HIVE PARTY (MULTIPLAYER HUB) ====================
  return (
    <div className="swarm-screen">
      <PixelMoonlitGardenBackdrop />
      <div className="scanline-overlay" aria-hidden="true" />

      {/* Top Bar */}
      <div className="corner-controls left">
        <button
          type="button"
          className="pixel-icon-btn"
          onClick={() => {
            if (inQueue) onCancelQueue();
            setView('daily');
          }}
        >
          <ArrowLeft size={14} /> DAILY BEE
        </button>
      </div>

      <div className="corner-controls right">
        <button
          type="button"
          className="pixel-stat-badge clickable"
          title="View Rated Leaderboard"
          onClick={onOpenLeaderboard}
        >
          <Trophy size={13} /> {myElo} ELO
        </button>
        <span className="pixel-stat-badge" title="Daily Streak">
          <Flame size={13} /> {dailyHistory.bestStreak}d
        </span>
        <AudioPopover compact />
      </div>

      {/* Centered Header */}
      <header className="swarm-header">
        <h1 className="pixel-logo small" data-text="NECTAR">
          NECTAR
        </h1>
        <div className="pixel-subtitle">HIVE PARTY</div>
        <p className="pixel-tagline">
          pass the mic · live keystrokes · last bee standing
        </p>
      </header>

      {error && (
        <div className="swarm-error-wrap">
          <div className="error-banner">{error}</div>
        </div>
      )}

      {/* 3-Column Atmospheric Layout */}
      <main className="swarm-columns">
        {/* LEFT COLUMN: WHO'S SPELLING + PLAY NOW */}
        <div className="swarm-col-left">
          <section className="pixel-panel">
            <div className="panel-divider-header">
              <span>WHO&apos;S SPELLING</span>
              <span className="panel-sub-accent">{myElo} ELO</span>
            </div>

            <label className="pixel-field-label" htmlFor="swarm-name">
              YOUR NAME
            </label>
            <input
              id="swarm-name"
              type="text"
              maxLength={18}
              value={profile.name}
              onChange={(e) => onChangeProfile({ ...profile, name: e.target.value })}
              placeholder="Enter nickname..."
              className="pixel-input"
            />

            <div className="pixel-avatar-grid five-col" role="radiogroup" aria-label="Choose avatar">
              {PIXEL_AVATARS.map((def) => {
                const unlocked = isAvatarUnlocked(def, {
                  bestDailyStreak: dailyHistory.bestStreak,
                  wins: stats.wins,
                  elo: myElo,
                });
                return (
                  <button
                    key={def.id}
                    type="button"
                    disabled={!unlocked}
                    title={unlocked ? def.label : `Unlock at ${def.unlockHint}`}
                    className={`pixel-avatar-cell sprite ${
                      profile.avatar === def.id ? 'selected' : ''
                    } ${!unlocked ? 'locked' : ''}`}
                    onClick={() => unlocked && onChangeProfile({ ...profile, avatar: def.id })}
                  >
                    <PixelAvatar avatarId={def.id} size={28} locked={!unlocked} />
                    <span className="sprite-name">{def.label}</span>
                    {!unlocked && (
                      <span className="sprite-lock">
                        <Lock size={8} /> {def.unlockHint}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="pixel-panel">
            <div className="panel-divider-header">
              <span>PLAY NOW</span>
              <span className="panel-sub-accent">
                {swarmMode === '1v1'
                  ? 'ONE ON ONE'
                  : swarmMode === 'bot'
                    ? 'SOLO PRACTICE'
                    : '2–8 PLAYERS'}
              </span>
            </div>

            <div className="pixel-tabs" role="tablist">
              <button
                type="button"
                className={`pixel-tab ${swarmMode === '1v1' ? 'active' : ''}`}
                onClick={() => setSwarmMode('1v1')}
              >
                1V1
              </button>
              <button
                type="button"
                className={`pixel-tab ${swarmMode === 'bot' ? 'active' : ''}`}
                onClick={() => setSwarmMode('bot')}
              >
                VS BOT
              </button>
              <button
                type="button"
                className={`pixel-tab ${swarmMode === 'party' ? 'active' : ''}`}
                onClick={() => setSwarmMode('party')}
              >
                PARTY
              </button>
            </div>

            {swarmMode === '1v1' && (
              <div className="swarm-mode-body">
                {inQueue ? (
                  <div className="pixel-queue-box">
                    <div className="queue-spinner" />
                    <div>
                      <strong>
                        {queueRated
                          ? 'SEARCHING RATED 1V1...'
                          : 'SEARCHING QUICK PLAY...'}
                      </strong>
                      <span>
                        {queueRated
                          ? `Matching near ${myElo} ELO (humans only)`
                          : 'Unrated 1v1 queue'}
                      </span>
                    </div>
                    <div className="pixel-queue-btns">
                      {!queueRated && (
                        <button
                          type="button"
                          className="pixel-btn cyan sm"
                          onClick={() => onSoloBot('sharp')}
                        >
                          DUEL BOT
                        </button>
                      )}
                      <button
                        type="button"
                        className="pixel-btn ghost sm"
                        onClick={onCancelQueue}
                      >
                        CANCEL
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="dual-btn-row equal">
                    <div className="queue-col">
                      <button
                        type="button"
                        className="pixel-btn gold block"
                        disabled={!connected}
                        onClick={() => onQuickMatch(true)}
                      >
                        ▸ RATED ◂
                      </button>
                      <span className="pixel-micro-note">near your rating · it moves</span>
                    </div>
                    <div className="queue-col">
                      <button
                        type="button"
                        className="pixel-btn cyan block"
                        disabled={!connected}
                        onClick={() => onQuickMatch(false)}
                      >
                        QUICK PLAY
                      </button>
                      <span className="pixel-micro-note">unrated · just for fun</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {swarmMode === 'bot' && (
              <div className="swarm-mode-body">
                <div className="pixel-tabs compact">
                  {(['casual', 'sharp', 'pro'] as BotDifficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`pixel-tab ${botDiff === d ? 'active' : ''}`}
                      onClick={() => setBotDiff(d)}
                    >
                      {d.toUpperCase()}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="pixel-btn cyan block"
                  disabled={!connected}
                  onClick={() => onSoloBot(botDiff)}
                >
                  ▸ START {botDiff.toUpperCase()} BOT DUEL ◂
                </button>
                <p className="pixel-micro-note">
                  realistic live-typing bot · instant start
                </p>
              </div>
            )}

            {swarmMode === 'party' && (
              <div className="swarm-mode-body">
                <button
                  type="button"
                  className="pixel-btn gold block"
                  disabled={!connected}
                  onClick={onCreateRoom}
                >
                  ▼ HOST A ROOM ▼
                </button>
                <form onSubmit={handleJoinSubmit} className="pixel-join-row">
                  <input
                    type="text"
                    maxLength={5}
                    placeholder="ROOM CODE"
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                    className="pixel-input mono-code"
                  />
                  <button
                    type="submit"
                    className="pixel-btn cyan"
                    disabled={!connected || joinCode.trim().length < 4}
                  >
                    JOIN ▸
                  </button>
                </form>
              </div>
            )}
          </section>
        </div>

        {/* CENTER COLUMN: FLOATING PIXEL BEE STAGE */}
        <div className="swarm-col-center">
          <PixelBee size={92} sleeping />
          <div className="center-online-caption">
            <span className={`live-dot ${connected ? 'on' : ''}`} />
            {connected ? `${Math.max(1, playersOnline)} SPELLER${playersOnline === 1 ? '' : 'S'} IN THE HIVE` : 'CONNECTING...'}
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE ROOMS DIRECTORY */}
        <section className="pixel-panel swarm-col-right">
          <div className="panel-divider-header">
            <span>LIVE ROOMS</span>
            <span className="panel-sub-accent">SHOWING {publicRooms.length}</span>
          </div>

          <div className="rooms-list">
            {publicRooms.length === 0 ? (
              <div className="rooms-empty">
                <p>No active party rooms right now.</p>
                <span>Host a room to appear here, or jump into Quick Match!</span>
                <button
                  type="button"
                  className="pixel-btn gold sm"
                  disabled={!connected}
                  onClick={onCreateRoom}
                >
                  ▼ HOST FIRST ROOM ▼
                </button>
              </div>
            ) : (
              publicRooms.map((rm) => {
                const canJoin = rm.phase === 'lobby' && rm.playerCount < rm.maxPlayers;
                return (
                  <div key={rm.code} className="room-directory-row">
                    <span className="dir-code">{rm.code}</span>
                    <div className="dir-info">
                      <strong>{rm.hostName}</strong>
                      <span>
                        {rm.playerCount}/{rm.maxPlayers} · T{rm.startTier}{' '}
                        {rm.difficultyMode === 'static' ? 'STATIC' : 'DYN'} ·{' '}
                        {rm.phase === 'lobby' ? 'LOBBY' : 'PLAYING'}
                      </span>
                    </div>
                    {canJoin ? (
                      <button
                        type="button"
                        className="dir-join-btn"
                        onClick={() => onJoinRoom(rm.code)}
                      >
                        JOIN ▸
                      </button>
                    ) : (
                      <span className="dir-status">
                        {rm.playerCount >= rm.maxPlayers ? 'FULL' : 'LIVE'}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
