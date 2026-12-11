import { apiUrl } from './api';

const VOICE_PREF_KEY = 'nectar_voice_uri_v2';
const AUDIO_PREFS_KEY = 'nectar_audio_prefs_v1';

export const CLOUD_VOICE_URI = 'cloud-neural';

const HOST_LEAD_INS = [
  'Please spell',
  'Your word is',
  'Spell the word',
  'Next up, please spell',
  'Your next word is',
];

// Novelty / robotic macOS & OS voices that sound terrible for a spelling bee
const VOICE_BLACKLIST = [
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'deranged',
  'eddy',
  'espeak',
  'flo',
  'fred',
  'good news',
  'grandma',
  'grandpa',
  'hysterical',
  'jester',
  'junior',
  'kathy',
  'organ',
  'ralph',
  'reed',
  'rocko',
  'sandy',
  'shelley',
  'superstar',
  'trinoids',
  'whisper',
  'wobble',
  'zarvox',
];

function scoreVoice(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  if (VOICE_BLACKLIST.some((bad) => name.includes(bad))) return -100;

  let score = 0;
  if (v.lang.toLowerCase() === 'en-us') score += 20;
  else if (v.lang.toLowerCase().startsWith('en')) score += 10;
  else return -100;

  // Natural / Neural / Enhanced / Premium voices sound dramatically better
  if (name.includes('natural')) score += 60;
  if (name.includes('neural')) score += 60;
  if (name.includes('premium')) score += 55;
  if (name.includes('enhanced')) score += 50;
  if (name.includes('google us english')) score += 48;
  if (name.includes('google uk english')) score += 42;
  if (name.includes('aria') || name.includes('jenny') || name.includes('guy')) score += 44;
  if (name.includes('ava') || name.includes('zoe') || name.includes('allison')) score += 40;
  if (name.includes('samantha')) score += 36;
  if (name.includes('daniel') || name.includes('karen') || name.includes('moira')) score += 30;
  if (name.includes('siri')) score += 38;
  if (v.localService === false) score += 8; // Cloud neural voices in Chrome/Edge

  return score;
}

interface PronounceApiResponse {
  word: string;
  audioUrl: string | null;
  phonetic: string | null;
  source: 'dictionary' | 'none';
  hasStudioTts: boolean;
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  public sfxMuted = false;
  public speechMuted = false;

  private qualityVoices: SpeechSynthesisVoice[] = [];
  private preferredVoice: SpeechSynthesisVoice | null = null;
  private selectedUri: string = CLOUD_VOICE_URI;
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private serverTtsAvailable: boolean | null = null;
  private speakSequenceId = 0;
  private leadInIndex = 0;
  private pronounceCache = new Map<string, PronounceApiResponse>();
  private listeners = new Set<() => void>();
  private stateListeners = new Set<() => void>();
  private speaking = false;

  constructor() {
    // Load persisted mute preferences & voice URI
    let savedUri: string | null = null;
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(AUDIO_PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { sfxMuted?: boolean; speechMuted?: boolean };
          this.sfxMuted = Boolean(parsed.sfxMuted);
          this.speechMuted = Boolean(parsed.speechMuted);
        }
        savedUri = localStorage.getItem(VOICE_PREF_KEY);
        if (savedUri === CLOUD_VOICE_URI) {
          this.selectedUri = CLOUD_VOICE_URI;
        }
      } catch {
        // Ignore storage errors
      }
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const loadVoices = () => {
        const all = window.speechSynthesis.getVoices();
        if (all.length === 0) return;

        const scored = all
          .map((v) => ({ voice: v, score: scoreVoice(v) }))
          .filter((item) => item.score > 0)
          .sort((a, b) => b.score - a.score);

        const ranked = scored.map((item) => item.voice);
        this.qualityVoices = ranked;

        let persisted: string | null = savedUri;
        try {
          persisted = localStorage.getItem(VOICE_PREF_KEY);
        } catch {
          // Ignore
        }

        if (persisted === CLOUD_VOICE_URI) {
          this.selectedUri = CLOUD_VOICE_URI;
          this.preferredVoice = ranked[0] ?? all[0] ?? null;
        } else {
          const savedMatch = persisted ? ranked.find((v) => v.voiceURI === persisted) : null;
          const topScore = scored[0]?.score ?? 0;
          if (savedMatch) {
            this.preferredVoice = savedMatch;
            this.selectedUri = savedMatch.voiceURI;
          } else if (topScore >= 45 && ranked[0]) {
            // High-quality built-in neural voice (e.g. Chrome Google US English, Edge Natural, macOS Premium)
            this.preferredVoice = ranked[0];
            this.selectedUri = ranked[0].voiceURI;
          } else {
            // Weak/robotic local voices (e.g. Firefox OS/eSpeak) -> default to Cloud Neural + Human Audio!
            this.preferredVoice = ranked[0] ?? all[0] ?? null;
            this.selectedUri = CLOUD_VOICE_URI;
          }
        }

        this.notifyListeners();
      };

      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }

  public onVoicesChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public onStateChange(cb: () => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  private notifyListeners() {
    for (const cb of this.listeners) cb();
    this.notifyState();
  }

  private notifyState() {
    for (const cb of this.stateListeners) cb();
  }

  private persistAudioPrefs() {
    try {
      localStorage.setItem(
        AUDIO_PREFS_KEY,
        JSON.stringify({ sfxMuted: this.sfxMuted, speechMuted: this.speechMuted }),
      );
    } catch {
      // Ignore
    }
  }

  public setSfxMuted(muted: boolean) {
    this.sfxMuted = muted;
    this.persistAudioPrefs();
    this.notifyState();
  }

  public setSpeechMuted(muted: boolean) {
    this.speechMuted = muted;
    if (muted) this.stopSpeech();
    this.persistAudioPrefs();
    this.notifyState();
  }

  public getIsSpeaking(): boolean {
    return this.speaking;
  }

  private setSpeaking(val: boolean) {
    if (this.speaking !== val) {
      this.speaking = val;
      this.notifyState();
    }
  }

  public getQualityVoices(): SpeechSynthesisVoice[] {
    return this.qualityVoices;
  }

  public getSelectedVoiceURI(): string {
    return this.selectedUri;
  }

  public isUsingCloudVoice(): boolean {
    return this.selectedUri === CLOUD_VOICE_URI;
  }

  public setVoiceByURI(uri: string) {
    if (uri === CLOUD_VOICE_URI) {
      this.selectedUri = CLOUD_VOICE_URI;
      try {
        localStorage.setItem(VOICE_PREF_KEY, CLOUD_VOICE_URI);
      } catch {
        // Ignore
      }
      this.notifyListeners();
      return;
    }

    const found = this.qualityVoices.find((v) => v.voiceURI === uri);
    if (found) {
      this.preferredVoice = found;
      this.selectedUri = found.voiceURI;
      try {
        localStorage.setItem(VOICE_PREF_KEY, uri);
      } catch {
        // Ignore
      }
      this.notifyListeners();
    }
  }

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private async fetchDirectDictionaryAudio(word: string): Promise<PronounceApiResponse | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`,
        { signal: controller.signal },
      );
      clearTimeout(timeout);
      if (!res.ok) return null;
      const data = (await res.json()) as Array<{
        phonetic?: string;
        phonetics?: Array<{ text?: string; audio?: string }>;
      }>;
      const phonetics: Array<{ text?: string; audio?: string }> = [];
      let phoneticText: string | null = null;
      for (const entry of data) {
        if (!phoneticText && entry.phonetic) phoneticText = entry.phonetic;
        if (Array.isArray(entry.phonetics)) {
          for (const p of entry.phonetics) {
            if (!phoneticText && p.text) phoneticText = p.text;
            if (p.audio && p.audio.trim().length > 0) phonetics.push(p);
          }
        }
      }
      const pick =
        phonetics.find((p) => p.audio?.includes('-us.mp3')) ??
        phonetics.find((p) => p.audio?.includes('-uk.mp3')) ??
        phonetics[0];
      let audioUrl = pick?.audio?.trim() ?? null;
      if (audioUrl && audioUrl.startsWith('//')) audioUrl = `https:${audioUrl}`;
      return {
        word,
        audioUrl,
        phonetic: phoneticText,
        source: audioUrl ? 'dictionary' : 'none',
        hasStudioTts: true,
      };
    } catch {
      return null;
    }
  }

  private async fetchPronunciation(word: string): Promise<PronounceApiResponse | null> {
    const key = word.trim().toLowerCase();
    const cached = this.pronounceCache.get(key);
    if (cached) return cached;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2800);
      const res = await fetch(apiUrl(`/api/pronounce/${encodeURIComponent(key)}`), {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as PronounceApiResponse;
        this.pronounceCache.set(key, data);
        return data;
      }
    } catch {
      // Fall through to direct browser dictionary lookup
    }

    const direct = await this.fetchDirectDictionaryAudio(key);
    if (direct) {
      this.pronounceCache.set(key, direct);
      return direct;
    }
    return null;
  }

  private async playCloudTts(text: string, playbackRate = 1.0): Promise<boolean> {
    const cleaned = text.trim().replace(/\s+/g, ' ').slice(0, 180);
    if (!cleaned) return false;

    // 1. Try Nectar backend /api/tts if not already known unavailable
    if (this.serverTtsAvailable !== false) {
      const serverUrl = apiUrl(`/api/tts?text=${encodeURIComponent(cleaned)}`);
      const playedServer = await this.playAudioUrl(serverUrl, playbackRate);
      if (playedServer) {
        this.serverTtsAvailable = true;
        return true;
      }
      this.serverTtsAvailable = false;
    }

    // 2. Direct Google US English neural TTS (works across Firefox, Brave, Chrome, Safari)
    const googleUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en-US&q=${encodeURIComponent(
      cleaned,
    )}`;
    return this.playAudioUrl(googleUrl, playbackRate);
  }

  private playAudioUrl(url: string, playbackRate = 1.0): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const el = new Audio(url);
        el.playbackRate = playbackRate;
        // Preserve natural human pitch when slowing down!
        (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
        this.activeHtmlAudio = el;

        el.onended = () => {
          if (this.activeHtmlAudio === el) this.activeHtmlAudio = null;
          resolve(true);
        };
        el.onerror = () => {
          if (this.activeHtmlAudio === el) this.activeHtmlAudio = null;
          resolve(false);
        };
        el.play().catch(() => {
          if (this.activeHtmlAudio === el) this.activeHtmlAudio = null;
          resolve(false);
        });
      } catch {
        resolve(false);
      }
    });
  }

  private speakUtterance(text: string, rate = 0.94, pitch = 1.0): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      try {
        const utter = new SpeechSynthesisUtterance(text);
        if (this.preferredVoice) {
          utter.voice = this.preferredVoice;
        }
        utter.lang = this.preferredVoice?.lang || 'en-US';
        utter.rate = rate;
        utter.pitch = pitch;
        utter.volume = 1.0;
        utter.onend = () => resolve();
        utter.onerror = () => resolve();
        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private nextLeadIn(): string {
    const phrase = HOST_LEAD_INS[this.leadInIndex % HOST_LEAD_INS.length];
    this.leadInIndex += 1;
    return phrase;
  }

  /**
   * Announces a spelling bee word like a stage host:
   * - When `withLeadIn` is true (new turn / new daily word): speaks "Please spell, <word>."
   *   as a single fluid utterance with zero awkward delay or voice mismatch.
   * - When `withLeadIn` is false (quick replay / slow): plays real human dictionary audio
   *   if cached/fast, otherwise speaks the word immediately in the host voice.
   */
  public async speakWord(word: string, slow = false, withLeadIn = false) {
    if (this.speechMuted) return;
    this.stopSpeech();
    const seq = ++this.speakSequenceId;
    this.setSpeaking(true);

    try {
      const leadIn = withLeadIn ? this.nextLeadIn() : null;
      const useCloud = this.isUsingCloudVoice();

      // Warm the human dictionary pronunciation cache in parallel
      const pronouncePromise = this.fetchPronunciation(word);

      // Cloud Neural mode (default on Firefox & browsers without high-quality local voices)
      if (useCloud) {
        if (leadIn) {
          const fullLine = `${leadIn}, ${word}.`;
          const played = await this.playCloudTts(fullLine, slow ? 0.78 : 1.0);
          if (played || seq !== this.speakSequenceId) return;

          // If server TTS is unavailable/offline, fall back to real human dictionary recording
          const dict = await pronouncePromise;
          if (seq !== this.speakSequenceId) return;
          if (dict?.audioUrl) {
            const dictPlayed = await this.playAudioUrl(dict.audioUrl, slow ? 0.74 : 0.98);
            if (dictPlayed || seq !== this.speakSequenceId) return;
          }
          await this.speakUtterance(fullLine, slow ? 0.72 : 0.92, 1.0);
          return;
        }

        // Direct replay / Slow: prefer real human studio dictionary recording first!
        const dict = await Promise.race([
          pronouncePromise,
          this.delay(900).then(() => null),
        ]);
        if (seq !== this.speakSequenceId) return;

        if (dict?.audioUrl) {
          const played = await this.playAudioUrl(dict.audioUrl, slow ? 0.74 : 0.98);
          if (played || seq !== this.speakSequenceId) return;
        }

        // Fallback to server Cloud Neural TTS
        const ttsPlayed = await this.playCloudTts(word, slow ? 0.76 : 1.0);
        if (ttsPlayed || seq !== this.speakSequenceId) return;

        await this.speakUtterance(word, slow ? 0.68 : 0.9, 1.0);
        return;
      }

      // High-quality local voice mode (Chrome Google US English, Edge Natural, macOS Premium)
      if (leadIn) {
        if (seq !== this.speakSequenceId) return;
        await this.speakUtterance(`${leadIn}, ${word}.`, slow ? 0.72 : 0.92, 1.0);
        return;
      }

      // For direct word replays, use real human dictionary recording if ready quickly
      const fastPronounce = await Promise.race([
        pronouncePromise,
        this.delay(350).then(() => null),
      ]);
      if (seq !== this.speakSequenceId) return;

      if (fastPronounce?.audioUrl) {
        const played = await this.playAudioUrl(fastPronounce.audioUrl, slow ? 0.74 : 0.98);
        if (played || seq !== this.speakSequenceId) return;
      }

      // Clean immediate fallback to top-ranked natural/enhanced host voice
      await this.speakUtterance(word, slow ? 0.68 : 0.9, 1.0);
    } finally {
      if (seq === this.speakSequenceId) {
        this.setSpeaking(false);
      }
    }
  }

  public async speakText(text: string) {
    if (this.speechMuted) return;
    this.stopSpeech();
    const seq = ++this.speakSequenceId;
    if (seq !== this.speakSequenceId) return;
    this.setSpeaking(true);
    try {
      if (this.isUsingCloudVoice()) {
        const played = await this.playCloudTts(text, 0.98);
        if (played || seq !== this.speakSequenceId) return;
      }
      await this.speakUtterance(text, 0.93, 1.0);
    } finally {
      if (seq === this.speakSequenceId) {
        this.setSpeaking(false);
      }
    }
  }

  public stopSpeech() {
    this.speakSequenceId += 1;
    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.pause();
        this.activeHtmlAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeHtmlAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.setSpeaking(false);
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    startOffset = 0,
    endFreq?: number,
  ) {
    if (this.sfxMuted) return;
    const ctx = this.getCtx();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playKeyClick() {
    this.tone(520 + Math.random() * 140, 0.045, 'triangle', 0.06, 0, 320);
  }

  public playSpotlight() {
    this.tone(330, 0.12, 'sine', 0.1, 0, 660);
  }

  public playTick(urgent = false) {
    this.tone(urgent ? 880 : 620, 0.06, 'square', urgent ? 0.09 : 0.04);
  }

  public playCountdownBeep(isGo = false) {
    if (isGo) {
      this.tone(523.25, 0.12, 'triangle', 0.16, 0);
      this.tone(659.25, 0.12, 'triangle', 0.16, 0.08);
      this.tone(1046.5, 0.25, 'triangle', 0.18, 0.16);
    } else {
      this.tone(440, 0.11, 'triangle', 0.12);
    }
  }

  public playDing() {
    this.tone(523.25, 0.14, 'triangle', 0.16, 0);
    this.tone(659.25, 0.14, 'triangle', 0.16, 0.07);
    this.tone(783.99, 0.26, 'triangle', 0.18, 0.14);
  }

  public playBuzzer() {
    this.tone(165, 0.28, 'sawtooth', 0.14, 0, 125);
    this.tone(155, 0.28, 'sawtooth', 0.12, 0.04, 110);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, i === 3 ? 0.45 : 0.15, 'triangle', 0.18, i * 0.1);
    });
  }
}

export const audio = new AudioEngine();
