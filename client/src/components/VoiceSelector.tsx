import React, { useEffect, useState } from 'react';
import { Mic } from 'lucide-react';
import { audio } from '../utils/audio';

export const VoiceSelector: React.FC = () => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => audio.getQualityVoices());
  const [selectedUri, setSelectedUri] = useState<string>(() => audio.getSelectedVoiceURI());

  useEffect(() => {
    const sync = () => {
      setVoices([...audio.getQualityVoices()]);
      setSelectedUri(audio.getSelectedVoiceURI());
    };
    sync();
    return audio.onVoicesChange(sync);
  }, []);

  if (voices.length <= 1) return null;

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const uri = e.target.value;
    setSelectedUri(uri);
    audio.setVoiceByURI(uri);
    audio.speakWord('honeybee', false, true);
  };

  return (
    <label className="voice-picker" title="Choose Host Announcer Voice">
      <Mic size={13} />
      <select
        aria-label="Host announcer voice"
        value={selectedUri}
        onChange={handleChange}
        className="voice-select"
      >
        {voices.slice(0, 12).map((v) => (
          <option key={v.voiceURI} value={v.voiceURI}>
            {v.name.replace(/Microsoft |Google |Online \(Natural\) - /g, '').slice(0, 22)}
          </option>
        ))}
      </select>
    </label>
  );
};
