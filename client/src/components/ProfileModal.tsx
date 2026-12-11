import React from 'react';
import { Flame, Lock, Trophy, X } from 'lucide-react';
import { PIXEL_AVATARS, type PlayerProfile } from '../../../shared/types';
import { isAvatarUnlocked, PixelAvatar } from './PixelSprites';

interface ProfileModalProps {
  profile: PlayerProfile;
  onChangeProfile: (next: PlayerProfile) => void;
  dailyBestStreak: number;
  wins: number;
  elo: number;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  onChangeProfile,
  dailyBestStreak,
  wins,
  elo,
  onClose,
}) => {
  const unlockStats = {
    bestDailyStreak: dailyBestStreak,
    wins,
    elo,
  };

  return (
    <div className="pixel-modal-backdrop" onClick={onClose}>
      <div className="pixel-modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="panel-divider-header">
          <span>BEE PROFILE</span>
          <button type="button" className="pixel-close-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="profile-modal-summary">
          <div className="profile-modal-preview">
            <PixelAvatar avatarId={profile.avatar} size={52} />
          </div>
          <div className="profile-modal-meta">
            <label className="pixel-field-label" htmlFor="profile-modal-name">
              SPELLER NAME
            </label>
            <input
              id="profile-modal-name"
              type="text"
              className="pixel-input"
              maxLength={18}
              value={profile.name}
              placeholder="Enter your name..."
              onChange={(e) => onChangeProfile({ ...profile, name: e.target.value })}
            />
            <div className="profile-modal-badges">
              <span className="pixel-stat-badge">
                <Trophy size={12} /> {elo} ELO
              </span>
              <span className="pixel-stat-badge">
                <Flame size={12} /> {dailyBestStreak}d Best Streak
              </span>
            </div>
          </div>
        </div>

        <label className="pixel-field-label" style={{ marginTop: 14 }}>
          CHOOSE YOUR BEE
        </label>
        <div className="pixel-avatar-grid five-col">
          {PIXEL_AVATARS.map((av) => {
            const unlocked = isAvatarUnlocked(av, unlockStats);
            const selected = profile.avatar === av.id;
            return (
              <button
                key={av.id}
                type="button"
                disabled={!unlocked}
                title={unlocked ? av.label : `Unlock: ${av.unlockHint}`}
                className={`pixel-avatar-cell sprite ${selected ? 'selected' : ''} ${
                  !unlocked ? 'locked' : ''
                }`}
                onClick={() => unlocked && onChangeProfile({ ...profile, avatar: av.id })}
              >
                <PixelAvatar avatarId={av.id} size={32} locked={!unlocked} />
                <span className="sprite-name">{av.label}</span>
                {!unlocked && (
                  <span className="sprite-lock">
                    <Lock size={9} /> {av.unlockHint}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-gold btn-sm" onClick={onClose}>
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};
