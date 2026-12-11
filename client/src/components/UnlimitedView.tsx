import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Flame,
  Heart,
  Infinity as InfinityIcon,
  MessageSquareQuote,
  RotateCcw,
  Send,
  Trophy,
  Turtle,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { TIER_LABELS, type PlayerProfile, type WordEntry } from '../../../shared/types';
import { audio } from '../utils/audio';
import { fetchUnlimitedWord, submitUnlimitedScore } from '../utils/api';
import { VoiceSelector } from './VoiceSelector';

interface UnlimitedViewProps {
  profile: PlayerProfile;
  personalBest: number;
  onFinishRun: (wordsSpelled: number) => void;
  onOpenLeaderboard: () => void;
  onBack: () => void;
}

export const UnlimitedView: React.FC<UnlimitedViewProps> = ({
  profile,
  personalBest,
  onFinishRun,
  onOpenLeaderboard,
  onBack,
}) => {
  const [hearts, setHearts] = useState(3);
  const [wordsSpelled, setWordsSpelled] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreakRun, setBestStreakRun] = useState(0);
  const [currentWord, setCurrentWord] = useState<(WordEntry & { letterCount: number }) | null>(null);
  const [draft, setDraft] = useState('');
  const [showSentence, setShowSentence] = useState(false);
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    submitted: string;
    target: string;
  } | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const [pasteWarning, setPasteWarning] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(audio.sfxMuted);
  const [speechMuted, setSpeechMuted] = useState(audio.speechMuted);

  const usedWordsRef = useRef<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement | null>(null);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOutcomeRef = useRef<{ gameOver: boolean; nextWordsCount: number } | null>(null);
  const feedbackShownAtRef = useRef<number>(0);

  const currentTier = Math.min(5, 1 + Math.floor(wordsSpelled / 3)) as 1 | 2 | 3 | 4 | 5;
  const tierMeta = TIER_LABELS[currentTier];

  const advanceAfterFeedback = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    const pending = pendingOutcomeRef.current;
    pendingOutcomeRef.current = null;
    if (!pending) return;

    if (pending.gameOver) {
      setFeedback(null);
      setGameOver(true);
      onFinishRun(wordsSpelled);
      submitUnlimitedScore({
        guestId: profile.guestId,
        name: profile.name,
        avatar: profile.avatar,
        words: wordsSpelled,
        bestStreak: bestStreakRun,
        tierReached: currentTier,
      });
      if (wordsSpelled > personalBest && wordsSpelled > 0) {
        audio.playVictory();
        confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.55 },
          colors: ['#fbbf24', '#f472b6', '#6ee7b7'],
        });
      }
    } else {
      loadNextWord(pending.nextWordsCount);
    }
  };

  useEffect(() => {
    if (!feedback) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (Date.now() - feedbackShownAtRef.current < 450) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        advanceAfterFeedback();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [feedback, wordsSpelled, bestStreakRun, currentTier]);

  const loadNextWord = async (nextWordsCount: number) => {
    const tier = Math.min(5, 1 + Math.floor(nextWordsCount / 3)) as 1 | 2 | 3 | 4 | 5;
    const entry = await fetchUnlimitedWord(tier, usedWordsRef.current);
    usedWordsRef.current.add(entry.word.toLowerCase());
    setCurrentWord(entry);
    setDraft('');
    setShowSentence(false);
    setFeedback(null);

    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    speakTimerRef.current = setTimeout(() => {
      speakTimerRef.current = null;
      audio.speakWord(entry.word, false, true);
      inputRef.current?.focus();
    }, 180);
  };

  useEffect(() => {
    loadNextWord(0);
    return () => {
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      audio.stopSpeech();
    };
  }, []);

  const handleRestart = () => {
    usedWordsRef.current.clear();
    setHearts(3);
    setWordsSpelled(0);
    setStreak(0);
    setBestStreakRun(0);
    setGameOver(false);
    loadNextWord(0);
  };

  const handleBack = () => {
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    audio.stopSpeech();
    onBack();
  };

  const handleSubmit = () => {
    if (!currentWord || feedback || gameOver) return;
    const cleaned = draft.trim();
    if (!cleaned) return;

    audio.stopSpeech();
    const isCorrect = cleaned.toLowerCase() === currentWord.word.toLowerCase();

    if (isCorrect) {
      audio.playDing();
      const nextCount = wordsSpelled + 1;
      const nextStreak = streak + 1;
      setWordsSpelled(nextCount);
      setStreak(nextStreak);
      setBestStreakRun((b) => Math.max(b, nextStreak));
      pendingOutcomeRef.current = { gameOver: false, nextWordsCount: nextCount };
      feedbackShownAtRef.current = Date.now();
      inputRef.current?.blur();
      setFeedback({ correct: true, submitted: cleaned, target: currentWord.word });

      advanceTimerRef.current = setTimeout(() => {
        advanceAfterFeedback();
      }, 1150);
    } else {
      audio.playBuzzer();
      const nextHearts = Math.max(0, hearts - 1);
      setHearts(nextHearts);
      setStreak(0);
      pendingOutcomeRef.current = {
        gameOver: nextHearts === 0,
        nextWordsCount: wordsSpelled,
      };
      // Stay on miss screen until player clicks Continue (or presses Enter)
      feedbackShownAtRef.current = Date.now();
      inputRef.current?.blur();
      setFeedback({ correct: false, submitted: cleaned, target: currentWord.word });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && currentWord) {
      e.preventDefault();
      audio.speakWord(currentWord.word, e.shiftKey, false);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      handleSubmit();
    }
  };

  const blockClipboard = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setPasteWarning(true);
    setTimeout(() => setPasteWarning(false), 1600);
  };

  const tileCount = currentWord ? Math.max(currentWord.letterCount, draft.length) : 0;

  return (
    <div className="daily-shell">
      <header className="arena-hud">
        <div className="hud-left">
          <button type="button" className="btn btn-ghost btn-xs" onClick={handleBack}>
            <ArrowLeft size={15} /> Home
          </button>
          <span className="hud-pill daily-badge">
            <InfinityIcon size={14} /> UNLIMITED RUN
          </span>
        </div>

        <div className="hud-center">
          <span className="hud-pill" style={{ borderColor: tierMeta.color, color: tierMeta.color }}>
            T{currentTier} • {tierMeta.name.toUpperCase()}
          </span>
        </div>

        <div className="hud-right">
          <VoiceSelector />
          <button
            type="button"
            className={`icon-pill ${speechMuted ? 'muted' : ''}`}
            onClick={() => {
              const next = !speechMuted;
              audio.speechMuted = next;
              if (next) audio.stopSpeech();
              setSpeechMuted(next);
            }}
          >
            {speechMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button
            type="button"
            className={`icon-pill ${sfxMuted ? 'muted' : ''}`}
            onClick={() => {
              const next = !sfxMuted;
              audio.sfxMuted = next;
              setSfxMuted(next);
            }}
          >
            <span>{sfxMuted ? '🔇' : '🔊'}</span>
          </button>
        </div>
      </header>

      {/* Run Status Bar */}
      <div className="unlimited-bar">
        <div className="unlimited-hearts">
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              size={18}
              fill={i < hearts ? '#f472b6' : 'none'}
              color={i < hearts ? '#f472b6' : '#475569'}
            />
          ))}
        </div>
        <div className="unlimited-metrics">
          <span>WORDS: <strong>{wordsSpelled}</strong></span>
          <span><Flame size={14} color="#fb923c" /> {streak}</span>
          <span><Trophy size={14} color="#fbbf24" /> BEST: {Math.max(personalBest, wordsSpelled)}</span>
        </div>
      </div>

      {gameOver ? (
        <section className="arcade-card daily-summary-card">
          <div className="daily-summary-hero">
            <span className="daily-date-pill">UNLIMITED SURVIVAL COMPLETE</span>
            <h2 className="daily-score-title">
              {wordsSpelled > personalBest && wordsSpelled > 0
                ? 'NEW PERSONAL BEST! 👑'
                : `${wordsSpelled} WORDS SPELLED`}
            </h2>

            <div className="daily-kpi-row">
              <div className="kpi-box">
                <strong>{wordsSpelled}</strong>
                <span>WORDS</span>
              </div>
              <div className="kpi-box">
                <strong>{bestStreakRun}</strong>
                <span>STREAK</span>
              </div>
              <div className="kpi-box">
                <strong>T{currentTier}</strong>
                <span>REACHED</span>
              </div>
              <div className="kpi-box">
                <strong>{Math.max(personalBest, wordsSpelled)}</strong>
                <span>BEST EVER</span>
              </div>
            </div>
          </div>

          <div className="daily-summary-actions">
            <button type="button" className="btn btn-gold btn-lg" onClick={handleRestart}>
              <RotateCcw size={18} /> RUN IT BACK
            </button>
            <button type="button" className="btn btn-cyan btn-lg" onClick={onOpenLeaderboard}>
              <Trophy size={18} /> LEADERBOARD
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={handleBack}>
              HOME
            </button>
          </div>
        </section>
      ) : (
        <section
          className={`arcade-card daily-stage-card ${
            feedback ? (feedback.correct ? 'result-ok' : 'result-miss') : ''
          }`}
        >
          {feedback ? (
            <div className="hub-result">
              {feedback.correct ? (
                <>
                  <CheckCircle2 size={44} className="result-icon ok" />
                  <h2 className="result-title ok">CLEAN!</h2>
                  <div className="result-word ok">{feedback.target.toUpperCase()}</div>
                </>
              ) : (
                <>
                  <XCircle size={44} className="result-icon miss" />
                  <h2 className="result-title miss">MISSED!</h2>
                  <div className="result-compare">
                    <span className="typed-wrong">{feedback.submitted.toUpperCase()}</span>
                    <span className="compare-arrow">→</span>
                    <span className="correct-answer">{feedback.target.toUpperCase()}</span>
                  </div>
                  <p className="result-sub">
                    {hearts > 0
                      ? `${hearts} heart${hearts === 1 ? '' : 's'} remaining`
                      : 'Out of hearts — review the spelling, then view your run!'}
                  </p>
                  <div className="victory-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => audio.speakWord(feedback.target, false, false)}
                    >
                      <Volume2 size={15} /> Hear Word
                    </button>
                    <button
                      type="button"
                      className="btn btn-gold"
                      onClick={advanceAfterFeedback}
                    >
                      {hearts > 0 ? 'CONTINUE ▸' : 'VIEW RESULTS ▸'}
                    </button>
                  </div>
                  <div className="shortcut-hint">
                    Press <kbd>Enter</kbd> to continue
                  </div>
                </>
              )}
            </div>
          ) : (
            currentWord && (
              <div className="hub-playing">
                <div className="turn-header">
                  <div>
                    <div className="turn-kicker" style={{ color: tierMeta.color }}>
                      WORD #{wordsSpelled + 1} • TIER {currentTier} ({tierMeta.name.toUpperCase()})
                    </div>
                    <div className="turn-meta">
                      {currentWord.tier <= 2 ? (
                        <>
                          {currentWord.letterCount} letters • <em>{currentWord.partOfSpeech}</em>
                        </>
                      ) : (
                        <>
                          <em>{currentWord.partOfSpeech}</em> • <span>length hidden</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="audio-controls">
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    onClick={() => audio.speakWord(currentWord.word, false, false)}
                  >
                    <Volume2 size={16} /> Hear Word
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => audio.speakWord(currentWord.word, true, false)}
                  >
                    <Turtle size={16} /> Slow
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setShowSentence(true);
                      audio.speakText(currentWord.sentence.replace('_____', currentWord.word));
                    }}
                  >
                    <MessageSquareQuote size={16} /> In Sentence
                  </button>
                </div>

                <div className="hint-box">
                  <div className="hint-def">
                    <BookOpen size={15} className="hint-icon" />
                    <span>{currentWord.definition}</span>
                  </div>
                  {showSentence && (
                    <div className="hint-sentence">“{currentWord.sentence}”</div>
                  )}
                </div>

                <div className="live-tiles">
                  {currentWord.tier <= 2 ? (
                    Array.from({ length: tileCount }).map((_, idx) => {
                      const char = draft[idx] ?? '';
                      const isCaret = idx === draft.length;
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
                  ) : (
                    <>
                      {draft.split('').map((char, idx) => (
                        <div key={idx} className="letter-tile filled">
                          {char.toUpperCase()}
                        </div>
                      ))}
                      <div className="letter-tile empty caret" aria-hidden="true" />
                    </>
                  )}
                </div>

                <div className="spelling-input-row">
                  <input
                    ref={inputRef}
                    type="text"
                    value={draft}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^a-zA-Z]/g, '').slice(0, 32);
                      setDraft(cleaned);
                      audio.playKeyClick();
                    }}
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
                    disabled={draft.trim().length === 0}
                    onClick={handleSubmit}
                  >
                    <Send size={18} /> SPELL
                  </button>
                </div>

                {pasteWarning && (
                  <div className="paste-toast">No copy/paste in Unlimited Bee!</div>
                )}
              </div>
            )
          )}
        </section>
      )}
    </div>
  );
};
