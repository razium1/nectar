import type { BotDifficulty } from '../../shared/types.js';

const BOT_PERSONAS = [
  { name: 'BuzzyBot', avatar: 'worker' },
  { name: 'BumbleBot', avatar: 'bumble' },
  { name: 'MonarchAI', avatar: 'monarch' },
  { name: 'OrchidBot', avatar: 'orchid' },
  { name: 'FireflyAI', avatar: 'firefly' },
  { name: 'HornetBot', avatar: 'hornet' },
  { name: 'Goldwing', avatar: 'goldwing' },
  { name: 'QueenBeeAI', avatar: 'queen' },
];

export function pickBotPersona(existingNames: Set<string>): { name: string; avatar: string } {
  const available = BOT_PERSONAS.filter((b) => !existingNames.has(b.name));
  if (available.length > 0) {
    return available[Math.floor(Math.random() * available.length)];
  }
  const base = BOT_PERSONAS[Math.floor(Math.random() * BOT_PERSONAS.length)];
  let suffix = 2;
  while (existingNames.has(`${base.name}${suffix}`)) {
    suffix++;
  }
  return { name: `${base.name}${suffix}`, avatar: base.avatar };
}

/**
 * Probability that a bot spells a word of a given tier correctly.
 */
function getAccuracy(difficulty: BotDifficulty, tier: 1 | 2 | 3 | 4 | 5): number {
  const table: Record<BotDifficulty, Record<1 | 2 | 3 | 4 | 5, number>> = {
    casual: { 1: 0.88, 2: 0.72, 3: 0.52, 4: 0.34, 5: 0.2 },
    sharp: { 1: 0.96, 2: 0.88, 3: 0.76, 4: 0.58, 5: 0.42 },
    pro: { 1: 0.99, 2: 0.95, 3: 0.88, 4: 0.78, 5: 0.65 },
  };
  return table[difficulty][tier];
}

/**
 * Produces a realistic human-like misspelling of a word.
 */
function generateMisspelling(word: string): string {
  const lower = word.toLowerCase();

  // Common phonetic/spelling bee traps
  const swaps: Array<[RegExp, string]> = [
    [/ie/, 'ei'],
    [/ei/, 'ie'],
    [/ph/, 'f'],
    [/cc/, 'c'],
    [/mm/, 'm'],
    [/nn/, 'n'],
    [/ss/, 's'],
    [/rr/, 'r'],
    [/ll/, 'l'],
    [/tt/, 't'],
    [/ance$/, 'ence'],
    [/ence$/, 'ance'],
    [/ous$/, 'us'],
    [/eous$/, 'ious'],
    [/ious$/, 'eous'],
    [/qu/, 'kw'],
    [/ch/, 'sh'],
    [/ae/, 'e'],
    [/oe/, 'o'],
    [/ough/, 'uff'],
  ];

  const matching = swaps.filter(([regex]) => regex.test(lower));
  if (matching.length > 0) {
    const [regex, replacement] = matching[Math.floor(Math.random() * matching.length)];
    const candidate = lower.replace(regex, replacement);
    if (candidate !== lower) return candidate;
  }

  // Fallback: swap two adjacent middle letters or substitute a vowel
  if (lower.length >= 4) {
    const idx = 1 + Math.floor(Math.random() * (lower.length - 3));
    const arr = lower.split('');
    if (arr[idx] !== arr[idx + 1]) {
      [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
      return arr.join('');
    }
  }

  // Vowel swap fallback
  const vowels = ['a', 'e', 'i', 'o', 'u'];
  for (let i = 1; i < lower.length; i++) {
    if (vowels.includes(lower[i])) {
      const others = vowels.filter((v) => v !== lower[i]);
      const pick = others[Math.floor(Math.random() * others.length)];
      return lower.slice(0, i) + pick + lower.slice(i + 1);
    }
  }

  return lower + 'e';
}

export interface BotKeystrokeStep {
  delayMs: number;
  text: string;
}

export interface BotTurnPlan {
  steps: BotKeystrokeStep[];
  finalSubmission: string;
  submitDelayMs: number;
}

/**
 * Generates a realistic live-typing timeline for a bot, including occasional
 * hesitation and self-corrections so watching them feels like a real player.
 */
export function buildBotTurnPlan(
  word: string,
  tier: 1 | 2 | 3 | 4 | 5,
  difficulty: BotDifficulty,
  turnDurationMs: number,
): BotTurnPlan {
  const willSucceed = Math.random() < getAccuracy(difficulty, tier);
  const target = willSucceed ? word.toLowerCase() : generateMisspelling(word);

  const speedRange: Record<BotDifficulty, [number, number]> = {
    casual: [190, 320],
    sharp: [130, 230],
    pro: [95, 175],
  };
  const [minCharMs, maxCharMs] = speedRange[difficulty];

  // Initial listening pause while TTS pronounces the word
  const initialPauseMs = 1400 + Math.floor(Math.random() * 900);

  // Ensure the bot finishes comfortably before turn ends
  const maxAvailableMs = Math.max(2500, turnDurationMs - initialPauseMs - 900);
  const avgCharBudget = Math.min(maxCharMs, Math.max(70, Math.floor(maxAvailableMs / (target.length + 3))));
  const effectiveMin = Math.min(minCharMs, avgCharBudget);

  const steps: BotKeystrokeStep[] = [];
  let elapsed = initialPauseMs;
  let current = '';

  // Optional mid-word typo & backspace correction (35% chance on longer words)
  const doCorrectionAt =
    target.length >= 6 && Math.random() < 0.35
      ? 2 + Math.floor(Math.random() * (target.length - 3))
      : -1;

  for (let i = 0; i < target.length; i++) {
    const charDelay =
      effectiveMin + Math.floor(Math.random() * Math.max(20, avgCharBudget - effectiveMin));
    elapsed += charDelay;

    if (i === doCorrectionAt) {
      // Type a wrong letter, pause, backspace, then type the right one
      const wrongChar = target[i] === 'e' ? 'a' : 'e';
      steps.push({ delayMs: elapsed, text: current + wrongChar });
      elapsed += 280 + Math.floor(Math.random() * 180);
      steps.push({ delayMs: elapsed, text: current });
      elapsed += 180 + Math.floor(Math.random() * 140);
    }

    current += target[i];
    steps.push({ delayMs: elapsed, text: current });
  }

  const submitDelayMs = Math.min(turnDurationMs - 400, elapsed + 320 + Math.floor(Math.random() * 260));
  return {
    steps,
    finalSubmission: target,
    submitDelayMs,
  };
}
