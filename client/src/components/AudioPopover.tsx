import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, Volume2, VolumeX, Zap } from 'lucide-react';
import { audio } from '../utils/audio';

interface AudioPopoverProps {
  compact?: boolean;
}

export const AudioPopover: React.FC<AudioPopoverProps> = ({ compact = false }) => {
  const [open, setOpen] = useState(false);
  const [speechMuted, setSpeechMuted] = useState(audio.speechMuted);
  const [sfxMuted, setSfxMuted] = useState(audio.sfxMuted);
  const [speaking, setSpeaking] = useState(audio.getIsSpeaking());
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => audio.getQualityVoices());
  const [selectedUri, setSelectedUri] = useState<string>(() => audio.getSelectedVoiceURI());
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => {
      setSpeechMuted(audio.speechMuted);
      setSfxMuted(audio.sfxMuted);
      setSpeaking(audio.getIsSpeaking());
      setVoices([...audio.getQualityVoices()]);
      setSelectedUri(audio.getSelectedVoiceURI());
    };
    sync();
    return audio.onStateChange(sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const allMuted = speechMuted && sfxMuted;

  const handleVoiceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const uri = e.target.value;
    setSelectedUri(uri);
    audio.setVoiceByURI(uri);
    if (!audio.speechMuted) {
      audio.speakWord('honeybee', false, true);
    }
  };

  return (
    <div className="audio-popover-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`pixel-icon-btn audio-trigger-btn ${open ? 'active' : ''} ${
          speaking ? 'is-speaking' : ''
        } ${allMuted ? 'muted' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Audio & Voice Settings"
        title="Audio & Voice Settings"
      >
        {allMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        {!compact && <span className="audio-trigger-label">AUDIO</span>}
        {speaking && !allMuted && (
          <span className="mini-eq" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        )}
      </button>

      {open && (
        <div className="audio-popover" role="dialog" aria-label="Audio Settings">
          <div className="audio-popover-header">AUDIO &amp; VOICE</div>

          <div className="audio-toggle-row">
            <button
              type="button"
              className={`audio-toggle-pill ${!speechMuted ? 'on' : ''}`}
              onClick={() => audio.setSpeechMuted(!speechMuted)}
            >
              <Mic size={13} />
              <span>Voice</span>
              <span className="toggle-state">{speechMuted ? 'OFF' : 'ON'}</span>
            </button>
            <button
              type="button"
              className={`audio-toggle-pill ${!sfxMuted ? 'on' : ''}`}
              onClick={() => {
                const next = !sfxMuted;
                audio.setSfxMuted(next);
                if (!next) audio.playKeyClick();
              }}
            >
              <Zap size={13} />
              <span>SFX</span>
              <span className="toggle-state">{sfxMuted ? 'OFF' : 'ON'}</span>
            </button>
          </div>

          {voices.length > 0 && (
            <div className="audio-voice-section">
              <label className="audio-voice-label" htmlFor="nectar-voice-select">
                HOST ANNOUNCER
              </label>
              <div className="audio-voice-row">
                <select
                  id="nectar-voice-select"
                  value={selectedUri}
                  onChange={handleVoiceChange}
                  className="audio-voice-select"
                  disabled={speechMuted}
                >
                  {voices.slice(0, 14).map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name
                        .replace(/Microsoft |Google |Online \(Natural\) - /g, '')
                        .slice(0, 26)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="audio-test-btn"
                  disabled={speechMuted}
                  onClick={() => audio.speakWord('honeybee', false, false)}
                  title="Test host voice"
                >
                  <Play size={12} /> Test
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
