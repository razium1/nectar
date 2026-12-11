import { WORD_BANK } from './words.js';

export interface PronunciationResult {
  word: string;
  audioUrl: string | null;
  phonetic: string | null;
  source: 'dictionary' | 'none';
}

interface DictionaryPhonetic {
  text?: string;
  audio?: string;
}

interface DictionaryEntry {
  phonetic?: string;
  phonetics?: DictionaryPhonetic[];
}

const cache = new Map<string, PronunciationResult>();
const MAX_CACHE_SIZE = 600;
const ALLOWED_WORDS = new Set(WORD_BANK.map((w) => w.word.toLowerCase()));
ALLOWED_WORDS.add('honeybee'); // Used by Host Voice preview

/**
 * Fetches real human-recorded studio pronunciation audio from the public
 * Free Dictionary API (Wiktionary / Oxford recordings) and caches it in memory.
 * Restricted strictly to words in NECTAR's word bank to prevent proxy abuse.
 */
export async function lookupPronunciation(rawWord: string): Promise<PronunciationResult> {
  const word = rawWord.trim().toLowerCase().replace(/[^a-z]/g, '');
  if (!word || !ALLOWED_WORDS.has(word)) {
    return { word: '', audioUrl: null, phonetic: null, source: 'none' };
  }

  const cached = cache.get(word);
  if (cached) return cached;

  if (cache.size >= MAX_CACHE_SIZE) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
      { signal: controller.signal },
    );
    clearTimeout(timeout);

    if (!res.ok) {
      const empty: PronunciationResult = { word, audioUrl: null, phonetic: null, source: 'none' };
      cache.set(word, empty);
      return empty;
    }

    const data = (await res.json()) as DictionaryEntry[];
    const phonetics: DictionaryPhonetic[] = [];
    let phoneticText: string | null = null;

    for (const entry of data) {
      if (!phoneticText && entry.phonetic) {
        phoneticText = entry.phonetic;
      }
      if (Array.isArray(entry.phonetics)) {
        for (const p of entry.phonetics) {
          if (!phoneticText && p.text) phoneticText = p.text;
          if (p.audio && p.audio.trim().length > 0) {
            phonetics.push(p);
          }
        }
      }
    }

    // Prefer US English studio recordings, then UK, then any valid audio URL
    const pick =
      phonetics.find((p) => p.audio?.includes('-us.mp3')) ??
      phonetics.find((p) => p.audio?.includes('-uk.mp3')) ??
      phonetics[0];

    let audioUrl = pick?.audio?.trim() ?? null;
    if (audioUrl && audioUrl.startsWith('//')) {
      audioUrl = `https:${audioUrl}`;
    }

    const result: PronunciationResult = {
      word,
      audioUrl,
      phonetic: phoneticText,
      source: audioUrl ? 'dictionary' : 'none',
    };
    cache.set(word, result);
    return result;
  } catch {
    return { word, audioUrl: null, phonetic: null, source: 'none' };
  }
}

/**
 * Synthesizes crisp US English neural TTS audio (MP3):
 * 1. Uses OpenAI Audio Speech API if OPENAI_API_KEY is configured.
 * 2. Otherwise falls back to Google's public US English neural TTS endpoint
 *    so browsers without built-in cloud voices (like Firefox) sound just as
 *    clear and natural as Chrome.
 * Results are cached in memory on the server.
 */
const ttsCache = new Map<string, Buffer>();

function cacheTtsBuffer(key: string, buf: Buffer) {
  if (ttsCache.size > 400) {
    const firstKey = ttsCache.keys().next().value;
    if (firstKey) ttsCache.delete(firstKey);
  }
  ttsCache.set(key, buf);
}

async function synthesizeGoogleTts(text: string): Promise<Buffer | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en-US&q=${encodeURIComponent(
      text,
    )}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('audio')) return null;
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    return buf.length > 200 ? buf : null;
  } catch {
    return null;
  }
}

export async function synthesizeOpenAITts(text: string): Promise<Buffer | null> {
  const cleaned = text.trim().replace(/\s+/g, ' ').slice(0, 180);
  if (!cleaned) return null;

  const key = cleaned.toLowerCase();
  const cached = ttsCache.get(key);
  if (cached) return cached;

  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'tts-1',
          voice: process.env.OPENAI_TTS_VOICE || 'nova',
          input: cleaned,
          speed: 0.94,
        }),
      });
      clearTimeout(timeout);
      if (res.ok) {
        const arrayBuf = await res.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        cacheTtsBuffer(key, buf);
        return buf;
      }
    } catch {
      // Fall through to Google US English TTS
    }
  }

  const googleBuf = await synthesizeGoogleTts(cleaned);
  if (googleBuf) {
    cacheTtsBuffer(key, googleBuf);
    return googleBuf;
  }

  return null;
}
