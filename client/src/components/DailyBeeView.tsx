import React, { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  MessageSquareQuote,
  Send,
  Share2,
  Sparkles,
  Turtle,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  TIER_LABELS,
  type DailyBeePuzzle,
  type DailyBeeResult,
  type DailyWordAttempt,
  type DailyWordStatus,
} from '../../../shared/types';
import { audio } from '../utils/audio';
import { VoiceSelector } from './VoiceSelector';
import {
  formatCountdown,
  formatShareText,
  statusToEmoji,
  type DailyBeeHistory,
} from '../utils/daily';

interface DailyBeeViewProps {
  puzzle: DailyBeePuzzle;
  history: DailyBeeHistory;
  onComplete: (result: DailyBeeResult) => void;
  onBack: () => void;
}

export const DailyBeeView: React.FC<DailyBeeViewProps> = ({
  puzzle,
  history,
  onComplete,
  onBack,
}) => {
  const existingResult = history.resultsByDate[puzzle.dateKey] ?? null;

  const [stepIdx, setStepIdx] = useState(0);
  const [attempts, setAttempts] = useState<DailyWordAttempt[]>([]);
  const [draft, setDraft] = useState('');
  const [usedHintThisWord, setUsedHintThisWord] = useState(false);
  const [showSentence, setShowSentence] = useState(false);
  const [stepStartedAt, setStepStartedAt] = useState<number>(() => Date.now());
  const [feedback, setFeedback] = useState<DailyWordAttempt | null>(null);
  const [pasteWarning, setPasteWarning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(audio.sfxMuted);
  const [speechMuted, setSpeechMuted] = useState(audio.speechMuted);
  const [now, setNow] = useState(() => Date.now());

  const inputRef = useRef<HTMLInputElement | null>(null);
  const celebratedRef = useRef(false);
  const pendingNextAttemptsRef = useRef<DailyWordAttempt[] | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackShownAtRef = useRef<number>(0);

  const completedResult = existingResult;
  const currentWord = !completedResult ? puzzle.words[stepIdx] : null;

  const advanceAfterFeedback = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    const nextAttempts = pendingNextAttemptsRef.current;
    pendingNextAttemptsRef.current = null;
    setFeedback(null);

    if (!nextAttempts) return;
    if (stepIdx + 1 >= puzzle.words.length) {
      const score = nextAttempts.filter((a) => a.status !== 'missed').length;
      const totalTimeMs = nextAttempts.reduce((sum, a) => sum + a.timeMs, 0);
      const result: DailyBeeResult = {
        dateKey: puzzle.dateKey,
        puzzleNumber: puzzle.puzzleNumber,
        attempts: nextAttempts,
        score,
        totalTimeMs,
        completedAt: Date.now(),
      };
      onComplete(result);
    } else {
      setStepIdx((i) => i + 1);
    }
  };

  // Allow pressing Enter or Space to continue from the miss/feedback screen
  // Guard against the submit Enter key bubbling/repeating immediately!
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
  }, [feedback, stepIdx]);

  // Countdown clock for next Daily Bee
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Announce current word when step changes
  useEffect(() => {
    if (completedResult || !currentWord || feedback) return;

    setDraft('');
    setUsedHintThisWord(false);
    setShowSentence(false);
    setStepStartedAt(Date.now());

    const t = setTimeout(() => {
      audio.speakWord(currentWord.word, false, true);
      inputRef.current?.focus();
    }, 220);

    return () => clearTimeout(t);
  }, [stepIdx, completedResult, currentWord, feedback]);

  // Celebrate when completed with a strong score
  useEffect(() => {
    if (completedResult && !celebratedRef.current) {
      celebratedRef.current = true;
      if (completedResult.score >= 4) {
        audio.playVictory();
        confetti({
          particleCount: completedResult.score === 5 ? 130 : 75,
          spread: 85,
          origin: { y: 0.55 },
          colors: ['#4ade80', '#fbbf24', '#38bdf8', '#c084fc'],
        });
      }
    }
  }, [completedResult]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      audio.stopSpeech();
    };
  }, []);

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

  const handleSlowVoice = () => {
    if (!currentWord) return;
    setUsedHintThisWord(true);
    audio.speakWord(currentWord.word, true);
  };

  const handleSentenceHint = () => {
    if (!currentWord) return;
    setUsedHintThisWord(true);
    setShowSentence(true);
    audio.speakText(currentWord.sentence.replace('_____', currentWord.word));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (feedback || completedResult) return;
    const cleaned = e.target.value.replace(/[^a-zA-Z]/g, '').slice(0, 32);
    setDraft(cleaned);
    audio.playKeyClick();
  };

  const handleSubmitWord = () => {
    if (!currentWord || feedback || completedResult) return;
    const cleaned = draft.trim();
    if (!cleaned) return;

    audio.stopSpeech();
    const isCorrect = cleaned.toLowerCase() === currentWord.word.toLowerCase();
    const status: DailyWordStatus = isCorrect
      ? usedHintThisWord
        ? 'assisted'
        : 'perfect'
      : 'missed';

    if (isCorrect) {
      audio.playDing();
    } else {
      audio.playBuzzer();
    }

    const attempt: DailyWordAttempt = {
      tier: currentWord.tier,
      word: currentWord.word,
      submitted: cleaned,
      status,
      usedHint: usedHintThisWord,
      timeMs: Math.max(500, Date.now() - stepStartedAt),
    };

    const nextAttempts = [...attempts, attempt];
    setAttempts(nextAttempts);
    pendingNextAttemptsRef.current = nextAttempts;
    feedbackShownAtRef.current = Date.now();
    inputRef.current?.blur();
    setFeedback(attempt);

    // Stay on the miss screen until the player clicks Continue (or presses Enter)
    // Auto-advance only on correct answers so misses can be studied!
    if (isCorrect) {
      advanceTimerRef.current = setTimeout(() => {
        advanceAfterFeedback();
      }, 1350);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && currentWord) {
      e.preventDefault();
      if (e.shiftKey) {
        handleSlowVoice();
      } else {
        audio.speakWord(currentWord.word, false);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      handleSubmitWord();
    }
  };

  const blockClipboard = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setPasteWarning(true);
    setTimeout(() => setPasteWarning(false), 1600);
  };

  const handleCopyShare = async () => {
    if (!completedResult) return;
    const text = formatShareText(completedResult, history.currentStreak);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback
    }
  };

  const tileCount = currentWord
    ? Math.max(currentWord.letterCount, draft.length)
    : 0;

  return (
    <div className="daily-shell">
      <header className="arena-hud">
        <div className="hud-left">
          <button type="button" className="btn btn-ghost btn-xs" onClick={onBack}>
            <ArrowLeft size={15} /> Home
          </button>
          <span className="hud-pill daily-badge">
            <CalendarDays size={14} /> DAILY BEE #{puzzle.puzzleNumber}
          </span>
        </div>

        <div className="hud-right">
          <VoiceSelector />
          <button
            type="button"
            className={`icon-pill ${speechMuted ? 'muted' : ''}`}
            onClick={toggleSpeech}
          >
            {speechMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>Voice</span>
          </button>
          <button
            type="button"
            className={`icon-pill ${sfxMuted ? 'muted' : ''}`}
            onClick={toggleSfx}
          >
            <span>{sfxMuted ? '🔇 SFX' : '🔊 SFX'}</span>
          </button>
        </div>
      </header>

      {/* 5-Word Escalating Gauntlet Stepper */}
      <div className="daily-stepper" aria-label="Daily Bee progress">
        {puzzle.words.map((w, idx) => {
          const doneAttempt = completedResult
            ? completedResult.attempts[idx]
            : attempts[idx];
          const isCurrent = !completedResult && idx === stepIdx;
          const tierMeta = TIER_LABELS[w.tier];
          return (
            <div
              key={w.tier}
              className={`daily-step ${isCurrent ? 'current' : ''} ${
                doneAttempt ? `done-${doneAttempt.status}` : ''
              }`}
            >
              <span className="step-emoji">
                {doneAttempt ? statusToEmoji(doneAttempt.status) : `T${w.tier}`}
              </span>
              <span className="step-name" style={{ color: isCurrent ? tierMeta.color : undefined }}>
                {tierMeta.name}
              </span>
            </div>
          );
        })}
      </div>

      {/* COMPLETED SHAREABLE RESULT VIEW */}
      {completedResult ? (
        <section className="arcade-card daily-summary-card">
          <div className="daily-summary-hero">
            <span className="daily-date-pill">
              Daily Bee #{completedResult.puzzleNumber} • {completedResult.dateKey}
            </span>
            <h2 className="daily-score-title">
              {completedResult.score === 5
                ? 'PERFECT BEE! 👑'
                : completedResult.score >= 3
                  ? 'GREAT SPELLING!'
                  : 'TOUGH GAUNTLET!'}
            </h2>

            <div className="wordle-tile-row" aria-label="Result grid">
              {completedResult.attempts.map((a, i) => (
                <div key={i} className={`wordle-tile ${a.status}`}>
                  {statusToEmoji(a.status)}
                </div>
              ))}
            </div>

            <div className="daily-kpi-row">
              <div className="kpi-box">
                <strong>{completedResult.score}/5</strong>
                <span>SPELLED</span>
              </div>
              <div className="kpi-box">
                <strong>{Math.max(1, Math.round(completedResult.totalTimeMs / 1000))}s</strong>
                <span>TIME</span>
              </div>
              <div className="kpi-box">
                <strong>
                  <Flame size={18} color="#fb923c" /> {history.currentStreak}
                </strong>
                <span>DAY STREAK</span>
              </div>
              <div className="kpi-box">
                <strong>
                  <Clock size={16} color="#38bdf8" /> {formatCountdown(puzzle.nextResetAt - now)}
                </strong>
                <span>NEXT BEE</span>
              </div>
            </div>
          </div>

          <div className="daily-legend">
            <span>🟩 Perfect (no lifelines)</span>
            <span>🟨 Spelled with slow/sentence hint</span>
            <span>🟥 Missed</span>
          </div>

          {/* Word-by-word breakdown */}
          <div className="daily-breakdown">
            {completedResult.attempts.map((a, idx) => (
              <div key={idx} className={`breakdown-row ${a.status}`}>
                <div className="breakdown-left">
                  <span className="breakdown-emoji">{statusToEmoji(a.status)}</span>
                  <span
                    className="breakdown-tier"
                    style={{ color: TIER_LABELS[a.tier].color }}
                  >
                    T{a.tier} {TIER_LABELS[a.tier].name}
                  </span>
                </div>
                <div className="breakdown-right">
                  {a.status === 'missed' && (
                    <span className="typed-wrong small">{a.submitted.toUpperCase()}</span>
                  )}
                  <strong className="breakdown-word">{a.word.toUpperCase()}</strong>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Hear pronunciation"
                    onClick={() => audio.speakWord(a.word, false)}
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Shareable Text Preview + Copy CTA */}
          <pre className="share-preview">{formatShareText(completedResult, history.currentStreak)}</pre>

          <div className="daily-summary-actions">
            <button
              type="button"
              className="btn btn-gold btn-lg"
              onClick={handleCopyShare}
            >
              {copied ? <Check size={19} /> : <Share2 size={19} />}
              {copied ? 'COPIED TO CLIPBOARD!' : 'SHARE RESULT'}
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={onBack}>
              BACK TO ARENA
            </button>
          </div>
        </section>
      ) : (
        /* ACTIVE WORD CARD */
        <section
          className={`arcade-card daily-stage-card ${
            feedback ? (feedback.status === 'missed' ? 'result-miss' : 'result-ok') : ''
          }`}
        >
          {feedback ? (
            <div className="hub-result">
              {feedback.status !== 'missed' ? (
                <>
                  <CheckCircle2 size={46} className="result-icon ok" />
                  <h2 className="result-title ok">
                    {feedback.status === 'perfect' ? 'PERFECT! 🟩' : 'GOT IT! 🟨'}
                  </h2>
                  <div className="result-word ok">{feedback.word.toUpperCase()}</div>
                  <p className="result-sub">
                    {stepIdx + 1 < puzzle.words.length
                      ? `Advancing to Tier ${stepIdx + 2}...`
                      : 'Calculating your Daily Bee scorecard...'}
                  </p>
                </>
              ) : (
                <>
                  <XCircle size={46} className="result-icon miss" />
                  <h2 className="result-title miss">MISSED 🟥</h2>
                  <div className="result-compare">
                    <span className="typed-wrong">{feedback.submitted.toUpperCase()}</span>
                    <span className="compare-arrow">→</span>
                    <span className="correct-answer">{feedback.word.toUpperCase()}</span>
                  </div>
                  <p className="result-sub">
                    {stepIdx + 1 < puzzle.words.length
                      ? `Compare your spelling, then continue to Tier ${stepIdx + 2}.`
                      : 'Compare your spelling, then view your Daily Bee scorecard.'}
                  </p>
                  <div className="victory-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => audio.speakWord(feedback.word, false, false)}
                    >
                      <Volume2 size={15} /> Hear Word
                    </button>
                    <button
                      type="button"
                      className="btn btn-gold"
                      onClick={advanceAfterFeedback}
                    >
                      {stepIdx + 1 < puzzle.words.length ? 'CONTINUE ▸' : 'VIEW SCORECARD ▸'}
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
                    <div
                      className="turn-kicker"
                      style={{ color: TIER_LABELS[currentWord.tier].color }}
                    >
                      WORD {stepIdx + 1} OF 5 • TIER {currentWord.tier} (
                      {TIER_LABELS[currentWord.tier].name.toUpperCase()})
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
                      {!usedHintThisWord ? (
                        <span className="perfect-tag">
                          <Sparkles size={12} /> Perfect 🟩 Active
                        </span>
                      ) : (
                        <span className="assisted-tag">Hint used 🟨</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="audio-controls">
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    onClick={() => audio.speakWord(currentWord.word, false)}
                    title="Free replay (Tab)"
                  >
                    <Volume2 size={16} /> Hear Word
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleSlowVoice}
                    title="Slow voice (marks tile 🟨)"
                  >
                    <Turtle size={16} /> Slow (🟨)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleSentenceHint}
                    title="Reveal & hear example sentence (marks tile 🟨)"
                  >
                    <MessageSquareQuote size={16} /> Example Sentence (🟨)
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
                    disabled={draft.trim().length === 0}
                    onClick={handleSubmitWord}
                  >
                    <Send size={18} /> SPELL
                  </button>
                </div>

                {pasteWarning && (
                  <div className="paste-toast">No copy/paste in the Daily Bee!</div>
                )}

                <div className="shortcut-hint">
                  Press <kbd>Tab</kbd> for free replay • <kbd>Shift</kbd>+<kbd>Tab</kbd> for slow voice • <kbd>Enter</kbd> to submit
                </div>
              </div>
            )
          )}
        </section>
      )}
    </div>
  );
};
