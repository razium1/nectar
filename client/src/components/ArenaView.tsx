import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Crown,
  Flame,
  Heart,
  MessageSquareQuote,
  RotateCcw,
  Send,
  Skull,
  Turtle,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  REACTION_EMOJIS,
  TIER_LABELS,
  type Player,
  type ReactionEvent,
  type RoomState,
} from '../../../shared/types';
import { audio } from '../utils/audio';
import { VoiceSelector } from './VoiceSelector';
import { PixelAvatar } from './PixelSprites';

interface ArenaViewProps {
  room: RoomState;
  myId: string;
  liveInput: string;
  reactions: ReactionEvent[];
  onType: (val: string) => void;
  onSubmit: (val: string) => void;
  onReaction: (emoji: string) => void;
  onRematch: () => void;
  onReturnLobby: () => void;
  onLeave: () => void;
}

/**
 * Computes orbital seat positions (%) around the stage ring.
 * 2 players sit left & right (classic 1v1 faceoff);
 * 3-8 players distribute smoothly around an oval ring.
 */
function getSeatPosition(index: number, total: number): { x: number; y: number; angleDeg: number } {
  if (total === 2) {
    // Left and right flanking the central hub
    if (index === 0) return { x: 13, y: 48, angleDeg: 180 };
    return { x: 87, y: 48, angleDeg: 0 };
  }

  // Start at bottom (90deg) for player 0, go clockwise
  const angleRad = (Math.PI / 2) + (index / total) * Math.PI * 2;
  const rx = 41;
  const ry = 40;
  const x = 50 + Math.cos(angleRad) * rx;
  const y = 50 + Math.sin(angleRad) * ry;
  const angleDeg = (angleRad * 180) / Math.PI;
  return { x, y, angleDeg };
}

export const ArenaView: React.FC<ArenaViewProps> = ({
  room,
  myId,
  liveInput,
  reactions,
  onType,
  onSubmit,
  onReaction,
  onRematch,
  onReturnLobby,
  onLeave,
}) => {
  const [localDraft, setLocalDraft] = useState('');
  const [pasteWarning, setPasteWarning] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(audio.sfxMuted);
  const [speechMuted, setSpeechMuted] = useState(audio.speechMuted);
  const [now, setNow] = useState(Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTurnIdRef = useRef<string | null>(null);
  const lastResultIdRef = useRef<string | null>(null);
  const lastTickSecRef = useRef<number>(-1);
  const lastCountdownSecRef = useRef<number>(-1);
  const celebratedRef = useRef<boolean>(false);

  const me = room.players.find((p) => p.id === myId);
  const isHost = Boolean(me?.isHost);
  const activeTurn = room.activeTurn;
  const isMyTurn = Boolean(activeTurn && activeTurn.playerId === myId && room.phase === 'playing');
  const activePlayer = activeTurn
    ? room.players.find((p) => p.id === activeTurn.playerId) ?? null
    : null;

  // Order players so "me" is seat 0 (left in 1v1, bottom in party) for consistent perspective
  const orderedPlayers = useMemo(() => {
    const sorted = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
    const myIdx = sorted.findIndex((p) => p.id === myId);
    if (myIdx <= 0) return sorted;
    return [...sorted.slice(myIdx), ...sorted.slice(0, myIdx)];
  }, [room.players, myId]);

  const activeOrderedIdx = activePlayer
    ? orderedPlayers.findIndex((p) => p.id === activePlayer.id)
    : -1;

  // Smooth 60ms animation clock for timer arc & countdown
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60);
    return () => clearInterval(interval);
  }, []);

  // Countdown beeps
  useEffect(() => {
    if (room.phase === 'countdown' && room.countdownEndsAt) {
      const sec = Math.max(0, Math.ceil((room.countdownEndsAt - now) / 1000));
      if (sec !== lastCountdownSecRef.current && sec >= 0 && sec <= 3) {
        lastCountdownSecRef.current = sec;
        audio.playCountdownBeep(sec === 0);
      }
    } else {
      lastCountdownSecRef.current = -1;
    }
  }, [room.phase, room.countdownEndsAt, now]);

  // New turn started -> announce word + focus input + spotlight sound
  useEffect(() => {
    if (room.phase === 'playing' && activeTurn && activeTurn.turnId !== lastTurnIdRef.current) {
      lastTurnIdRef.current = activeTurn.turnId;
      lastTickSecRef.current = -1;
      setLocalDraft('');
      audio.playSpotlight();

      // Slight delay so spotlight chime doesn't collide with host announcement
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      speakTimerRef.current = setTimeout(() => {
        speakTimerRef.current = null;
        audio.speakWord(activeTurn.spokenWord, false, true);
      }, 220);

      if (activeTurn.playerId === myId) {
        setTimeout(() => inputRef.current?.focus(), 60);
      }
      return () => {
        if (speakTimerRef.current) {
          clearTimeout(speakTimerRef.current);
          speakTimerRef.current = null;
        }
      };
    }
  }, [room.phase, activeTurn, myId]);

  // Urgent ticking sound during final 4 seconds
  useEffect(() => {
    if (room.phase === 'playing' && activeTurn) {
      const remainingSec = Math.ceil((activeTurn.endsAt - now) / 1000);
      if (remainingSec <= 4 && remainingSec >= 1 && remainingSec !== lastTickSecRef.current) {
        lastTickSecRef.current = remainingSec;
        audio.playTick(remainingSec <= 2);
      }
    }
  }, [room.phase, activeTurn, now]);

  // Turn result sound effects
  useEffect(() => {
    if (room.phase === 'turn_result' && room.lastResult && room.lastResult.turnId !== lastResultIdRef.current) {
      lastResultIdRef.current = room.lastResult.turnId;
      audio.stopSpeech();
      if (room.lastResult.correct) {
        audio.playDing();
      } else {
        audio.playBuzzer();
      }
    }
  }, [room.phase, room.lastResult]);

  // Victory celebration confetti + fanfare
  useEffect(() => {
    if (room.phase === 'finished' && !celebratedRef.current) {
      celebratedRef.current = true;
      audio.stopSpeech();
      audio.playVictory();
      confetti({
        particleCount: 110,
        spread: 85,
        origin: { y: 0.55 },
        colors: ['#fbbf24', '#38bdf8', '#f472b6', '#4ade80', '#c084fc'],
      });
    } else if (room.phase !== 'finished') {
      celebratedRef.current = false;
    }
  }, [room.phase]);

  // Cleanup speech & pending speak timers on unmount
  useEffect(() => {
    return () => {
      if (speakTimerRef.current) {
        clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }
      audio.stopSpeech();
    };
  }, []);

  const handleLeaveClick = () => {
    if (speakTimerRef.current) {
      clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    audio.stopSpeech();
    onLeave();
  };

  const toggleSfx = () => {
    const next = !sfxMuted;
    audio.sfxMuted = next;
    setSfxMuted(next);
  };

  const toggleSpeech = () => {
    const next = !speechMuted;
    audio.speechMuted = next;
    if (next) audio.stopSpeech();
    setSpeechMuted(next);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isMyTurn) return;
    const cleaned = e.target.value.replace(/[^a-zA-Z]/g, '').slice(0, 32);
    setLocalDraft(cleaned);
    audio.playKeyClick();
    onType(cleaned);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && activeTurn) {
      e.preventDefault();
      audio.speakWord(activeTurn.spokenWord, e.shiftKey);
      return;
    }
    if (e.key === 'Enter' && isMyTurn) {
      e.preventDefault();
      if (localDraft.trim().length > 0) {
        onSubmit(localDraft);
      }
    }
  };

  const blockClipboard = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setPasteWarning(true);
    setTimeout(() => setPasteWarning(false), 1600);
  };

  const displayedInput = isMyTurn ? localDraft : liveInput;

  // Timer math
  const remainingMs = activeTurn ? Math.max(0, activeTurn.endsAt - now) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progress = activeTurn ? Math.max(0, Math.min(1, remainingMs / activeTurn.durationMs)) : 0;
  const timerUrgent = remainingSec <= 4;
  const timerWarn = remainingSec <= 7 && !timerUrgent;

  const currentTier = (activeTurn?.tier ??
    (room.settings.difficultyMode === 'static'
      ? room.settings.startTier
      : Math.min(5, room.settings.startTier + Math.floor((room.round - 1) / 2)))) as
    | 1
    | 2
    | 3
    | 4
    | 5;
  const tierMeta = TIER_LABELS[currentTier];

  const countdownSec = room.countdownEndsAt
    ? Math.max(0, Math.ceil((room.countdownEndsAt - now) / 1000))
    : 0;

  const spotlightAngle =
    activeOrderedIdx >= 0
      ? getSeatPosition(activeOrderedIdx, orderedPlayers.length).angleDeg
      : null;

  const winner = room.winnerId ? room.players.find((p) => p.id === room.winnerId) : null;

  return (
    <div className="arena-shell">
      {/* Top HUD */}
      <header className="arena-hud">
        <div className="hud-left">
          <button type="button" className="btn btn-ghost btn-xs" onClick={handleLeaveClick}>
            <ArrowLeft size={15} /> Leave
          </button>
          <span className="hud-pill code">#{room.code}</span>
        </div>

        <div className="hud-center">
          <span className="hud-pill round">ROUND {room.round}</span>
          <span
            className="hud-pill tier"
            style={{
              borderColor: tierMeta.color,
              color: tierMeta.color,
            }}
          >
            T{currentTier} • {tierMeta.name.toUpperCase()} •{' '}
            {room.settings.difficultyMode === 'static' ? 'STATIC' : 'DYNAMIC ↑'}
          </span>
        </div>

        <div className="hud-right">
          <VoiceSelector />
          <button
            type="button"
            className={`icon-pill ${speechMuted ? 'muted' : ''}`}
            onClick={toggleSpeech}
            title={speechMuted ? 'Unmute Announcer Voice' : 'Mute Announcer Voice'}
          >
            {speechMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>Voice</span>
          </button>
          <button
            type="button"
            className={`icon-pill ${sfxMuted ? 'muted' : ''}`}
            onClick={toggleSfx}
            title={sfxMuted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
          >
            <span>{sfxMuted ? '🔇 SFX' : '🔊 SFX'}</span>
          </button>
        </div>
      </header>

      {/* Main Puffer Party Stage Ring */}
      <main className={`stage-ring ${orderedPlayers.length === 2 ? 'duel-mode' : 'party-mode'}`}>
        {/* Rotating Spotlight Beam */}
        {spotlightAngle !== null && room.phase === 'playing' && (
          <div
            className="spotlight-beam"
            style={{
              transform: `translate(-50%, -50%) rotate(${spotlightAngle}deg)`,
            }}
          />
        )}

        {/* Seated Player Pods */}
        {orderedPlayers.map((player: Player, idx: number) => {
          const pos = getSeatPosition(idx, orderedPlayers.length);
          const isActive = activeTurn?.playerId === player.id && room.phase === 'playing';
          const playerReactions = reactions.filter((r) => r.playerId === player.id);

          return (
            <div
              key={player.id}
              className={`player-pod ${isActive ? 'active' : ''} ${
                player.eliminated ? 'eliminated' : ''
              } ${player.id === myId ? 'is-me' : ''}`}
              style={{
                left: `${pos.x}%`,
                top: `${pos.y}%`,
              }}
            >
              {/* Floating Emoji Reactions */}
              <div className="reaction-stack">
                {playerReactions.map((r) => (
                  <span key={r.id} className="floating-emoji">
                    {r.emoji}
                  </span>
                ))}
              </div>

              <div className="pod-avatar-ring">
                <div className="pod-avatar">
                  {player.eliminated ? (
                    <Skull size={28} />
                  ) : (
                    <PixelAvatar avatarId={player.avatar} size={46} />
                  )}
                </div>
                {player.streak >= 2 && !player.eliminated && (
                  <div className="streak-badge" title={`${player.streak} word streak!`}>
                    <Flame size={12} fill="currentColor" />
                    {player.streak}
                  </div>
                )}
              </div>

              <div className="pod-name">
                {player.isBot && <Bot size={12} className="inline-icon" />}
                <span>{player.name}</span>
                {player.id === myId && <span className="you-dot">YOU</span>}
              </div>

              <div className="pod-hearts">
                {Array.from({ length: player.maxHearts }).map((_, hIdx) => {
                  const alive = hIdx < player.hearts;
                  return (
                    <Heart
                      key={hIdx}
                      size={15}
                      className={`heart-icon ${alive ? 'filled' : 'empty'}`}
                      fill={alive ? '#fb7185' : 'none'}
                      color={alive ? '#fb7185' : '#475569'}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Central Stage Hub */}
        <section
          className={`stage-hub ${isMyTurn ? 'my-turn' : ''} ${
            room.phase === 'turn_result' && room.lastResult
              ? room.lastResult.correct
                ? 'result-ok'
                : 'result-miss'
              : ''
          }`}
        >
          {/* PHASE: COUNTDOWN */}
          {room.phase === 'countdown' && (
            <div className="hub-countdown">
              <span className="countdown-kicker">GET READY TO SPELL</span>
              <div key={countdownSec} className="countdown-number">
                {countdownSec > 0 ? countdownSec : 'BUZZ!'}
              </div>
              <span className="countdown-sub">Turn your volume up for the announcer</span>
            </div>
          )}

          {/* PHASE: PLAYING */}
          {room.phase === 'playing' && activeTurn && activePlayer && (
            <div className="hub-playing">
              {/* Top Turn Banner + Timer */}
              <div className="turn-header">
                <div className="turn-who">
                  <span className="turn-avatar">
                    <PixelAvatar avatarId={activePlayer.avatar} size={34} />
                  </span>
                  <div>
                    <div className="turn-kicker">
                      {isMyTurn ? 'YOUR TURN AT THE MIC!' : `${activePlayer.name.toUpperCase()} IS SPELLING...`}
                    </div>
                    <div className="turn-meta">
                      {activeTurn.tier <= 2 ? (
                        <>
                          {activeTurn.letterCount} letters • <em>{activeTurn.partOfSpeech}</em>
                        </>
                      ) : (
                        <>
                          <em>{activeTurn.partOfSpeech}</em> • <span>length hidden</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className={`timer-badge ${timerUrgent ? 'urgent' : timerWarn ? 'warn' : ''}`}
                >
                  <span>{remainingSec}s</span>
                </div>
              </div>

              {/* Timer Progress Bar */}
              <div className="timer-bar-track">
                <div
                  className={`timer-bar-fill ${timerUrgent ? 'urgent' : timerWarn ? 'warn' : ''}`}
                  style={{ width: `${progress * 100}%` }}
                />
              </div>

              {/* Audio & Hints Controls */}
              <div className="audio-controls">
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  onClick={() => audio.speakWord(activeTurn.spokenWord, false)}
                  title="Replay word (Tab)"
                >
                  <Volume2 size={16} /> Hear Word
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => audio.speakWord(activeTurn.spokenWord, true)}
                  title="Pronounce slowly (Shift + Tab)"
                >
                  <Turtle size={16} /> Slow
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    audio.speakText(activeTurn.sentence.replace('_____', activeTurn.spokenWord))
                  }
                  title="Hear word in example sentence"
                >
                  <MessageSquareQuote size={16} /> In Sentence
                </button>
              </div>

              {/* Definition & Blanked Example Sentence */}
              <div className="hint-box">
                <div className="hint-def">
                  <BookOpen size={15} className="hint-icon" />
                  <span>{activeTurn.definition}</span>
                </div>
                <div className="hint-sentence">“{activeTurn.sentence}”</div>
              </div>

              {/* Live Letter-by-Letter Tiles (slots shown on T1-T2, hidden on T3-T5) */}
              <div className="live-tiles" aria-live="polite">
                {activeTurn.tier <= 2 ? (
                  Array.from({
                    length: Math.max(activeTurn.letterCount, displayedInput.length),
                  }).map((_, idx) => {
                    const char = displayedInput[idx] ?? '';
                    const isCaret = idx === displayedInput.length && isMyTurn;
                    return (
                      <div
                        key={idx}
                        className={`letter-tile ${char ? 'filled' : 'empty'} ${
                          isCaret ? 'caret' : ''
                        }`}
                      >
                        {char.toUpperCase()}
                      </div>
                    );
                  })
                ) : displayedInput.length === 0 && !isMyTurn ? (
                  <div className="tile-waiting-pill">LISTENING...</div>
                ) : (
                  <>
                    {displayedInput.split('').map((char, idx) => (
                      <div key={idx} className="letter-tile filled">
                        {char.toUpperCase()}
                      </div>
                    ))}
                    {isMyTurn && (
                      <div className="letter-tile empty caret" aria-hidden="true" />
                    )}
                  </>
                )}
              </div>

              {/* Hardened Spelling Input (only active for current player) */}
              {isMyTurn ? (
                <div className="spelling-input-row">
                  <input
                    ref={inputRef}
                    type="text"
                    value={localDraft}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDown}
                    onPaste={blockClipboard}
                    onCopy={blockClipboard}
                    onDrop={blockClipboard}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    placeholder="Type the word & press Enter..."
                    className={`arcade-input spelling-input ${pasteWarning ? 'shake' : ''}`}
                  />
                  <button
                    type="button"
                    className="btn btn-gold"
                    disabled={localDraft.trim().length === 0}
                    onClick={() => onSubmit(localDraft)}
                  >
                    <Send size={18} /> SPELL
                  </button>
                </div>
              ) : (
                <div className="spectator-note">
                  Watching <strong>{activePlayer.name}</strong> type live...
                </div>
              )}

              {pasteWarning && (
                <div className="paste-toast">No copy/paste in the Spelling Bee!</div>
              )}

              {isMyTurn && (
                <div className="shortcut-hint">
                  Tip: Press <kbd>Tab</kbd> to replay word • <kbd>Shift</kbd>+<kbd>Tab</kbd> for slow voice • <kbd>Enter</kbd> to submit
                </div>
              )}
            </div>
          )}

          {/* PHASE: TURN RESULT */}
          {room.phase === 'turn_result' && room.lastResult && (
            <div className="hub-result">
              {room.lastResult.correct ? (
                <>
                  <CheckCircle2 size={46} className="result-icon ok" />
                  <h2 className="result-title ok">NAILED IT!</h2>
                  <div className="result-word ok">{room.lastResult.correctWord.toUpperCase()}</div>
                  <p className="result-sub">
                    <strong>{room.lastResult.playerName}</strong> stays sharp
                    {room.lastResult.streak >= 2 ? ` • 🔥 ${room.lastResult.streak} streak!` : '!'}
                  </p>
                </>
              ) : (
                <>
                  <XCircle size={46} className="result-icon miss" />
                  <h2 className="result-title miss">
                    {room.lastResult.reason === 'timeout' ? 'OUT OF TIME!' : 'BUZZED OUT!'}
                  </h2>
                  <div className="result-compare">
                    <span className="typed-wrong">
                      {room.lastResult.submitted
                        ? room.lastResult.submitted.toUpperCase()
                        : '(no answer)'}
                    </span>
                    <span className="compare-arrow">→</span>
                    <span className="correct-answer">
                      {room.lastResult.correctWord.toUpperCase()}
                    </span>
                  </div>
                  <p className="result-sub">
                    <strong>{room.lastResult.playerName}</strong>{' '}
                    {room.lastResult.eliminated
                      ? 'is ELIMINATED! 💀'
                      : `loses a heart (${room.lastResult.heartsRemaining} left)`}
                  </p>
                </>
              )}
            </div>
          )}

          {/* PHASE: FINISHED */}
          {room.phase === 'finished' && (
            <div className="hub-victory">
              <div className="victory-crown">
                <Crown size={36} fill="#fbbf24" color="#fbbf24" />
              </div>
              <div className="victory-avatar">
                <PixelAvatar avatarId={winner?.avatar ?? 'worker'} size={52} />
              </div>
              <h2 className="victory-title">
                {winner ? `${winner.name} WINS!` : 'MATCH OVER!'}
              </h2>
              <p className="victory-sub">
                {room.isRated ? 'RATED 1V1 • ' : ''}
                Last speller standing after {room.round} round{room.round === 1 ? '' : 's'}
              </p>

              <div className="scoreboard">
                {[...room.players]
                  .sort((a, b) => {
                    if (a.id === room.winnerId) return -1;
                    if (b.id === room.winnerId) return 1;
                    return b.wordsSpelled - a.wordsSpelled;
                  })
                  .map((p) => {
                    const deltaInfo = room.eloDeltas?.find((d) => d.playerId === p.id);
                    return (
                      <div
                        key={p.id}
                        className={`score-row ${p.id === room.winnerId ? 'winner' : ''}`}
                      >
                        <span className="score-player">
                          <PixelAvatar avatarId={p.avatar} size={24} />
                          <strong>{p.name}</strong>
                          {p.id === room.winnerId && <Crown size={13} color="#fbbf24" />}
                        </span>
                        <span className="score-metrics">
                          {deltaInfo && (
                            <span
                              className={`elo-delta ${deltaInfo.delta >= 0 ? 'pos' : 'neg'}`}
                            >
                              {deltaInfo.after} ({deltaInfo.delta >= 0 ? '+' : ''}
                              {deltaInfo.delta})
                            </span>
                          )}
                          <span>{p.wordsSpelled} words</span>
                          <span>🔥 {p.bestStreak}</span>
                        </span>
                      </div>
                    );
                  })}
              </div>

              <div className="victory-actions">
                {(isHost || room.quickMatch) && (
                  <button type="button" className="btn btn-gold" onClick={onRematch}>
                    <RotateCcw size={17} /> REMATCH
                  </button>
                )}
                {isHost && !room.quickMatch && (
                  <button type="button" className="btn btn-secondary" onClick={onReturnLobby}>
                    LOBBY SETTINGS
                  </button>
                )}
                <button type="button" className="btn btn-ghost" onClick={handleLeaveClick}>
                  HOME
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Bottom Quick Emoji Reactions */}
      {room.settings.allowReactions && room.phase !== 'finished' && (
        <footer className="reaction-bar" aria-label="Quick reactions">
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="reaction-btn"
              onClick={() => onReaction(emoji)}
              title={`React ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </footer>
      )}
    </div>
  );
};
