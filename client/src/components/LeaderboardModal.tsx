import React, { useEffect, useState } from 'react';
import { Crown, Infinity as InfinityIcon, Swords, Trophy, X } from 'lucide-react';
import type {
  PublicLeaderboardEntry,
  UnlimitedLeaderboardEntry,
} from '../../../shared/types';
import { fetchLeaderboard, fetchUnlimitedLeaderboard } from '../utils/api';
import { PixelAvatar } from './PixelSprites';

interface LeaderboardModalProps {
  myGuestId: string;
  myElo: number;
  myUnlimitedBest: number;
  initialTab?: 'rated' | 'unlimited';
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  myGuestId,
  myElo,
  myUnlimitedBest,
  initialTab = 'rated',
  onClose,
}) => {
  const [tab, setTab] = useState<'rated' | 'unlimited'>(initialTab);
  const [ratedRows, setRatedRows] = useState<PublicLeaderboardEntry[]>([]);
  const [unlimitedRows, setUnlimitedRows] = useState<UnlimitedLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetchLeaderboard(myGuestId),
      fetchUnlimitedLeaderboard(myGuestId),
    ]).then(([rated, unlimited]) => {
      setRatedRows(rated);
      setUnlimitedRows(unlimited);
      setLoading(false);
    });
  }, [myGuestId]);

  return (
    <div className="pixel-modal-backdrop" onClick={onClose}>
      <div className="pixel-modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="panel-divider-header">
          <span>
            <Trophy size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            NECTAR LEADERBOARDS
          </span>
          <button type="button" className="pixel-close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="pixel-tabs" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button
            type="button"
            className={`pixel-tab ${tab === 'rated' ? 'active' : ''}`}
            onClick={() => setTab('rated')}
          >
            <Swords size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            RATED 1V1
          </button>
          <button
            type="button"
            className={`pixel-tab ${tab === 'unlimited' ? 'active' : ''}`}
            onClick={() => setTab('unlimited')}
          >
            <InfinityIcon size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            UNLIMITED
          </button>
        </div>

        {tab === 'rated' ? (
          <>
            <div className="lb-my-banner">
              <span>YOUR RATED ELO</span>
              <strong>{myElo} ELO</strong>
            </div>

            {loading ? (
              <div className="rooms-empty">Loading leaderboard...</div>
            ) : ratedRows.length === 0 ? (
              <div className="rooms-empty">
                <p>No Rated 1v1 matches completed yet!</p>
                <span>Queue into RATED 1V1 in Hive Party to claim #1 on the board.</span>
              </div>
            ) : (
              <div className="lb-list">
                {ratedRows.map((r, idx) => (
                  <div
                    key={`${r.rank}-${r.name}`}
                    className={`lb-row ${r.isMe ? 'is-me' : ''}`}
                  >
                    <span className="lb-rank">
                      {idx === 0 ? <Crown size={15} color="#fbbf24" /> : `#${r.rank}`}
                    </span>
                    <PixelAvatar avatarId={r.avatar} size={28} />
                    <div className="lb-name">
                      <strong>{r.name}</strong>
                      <span>
                        {r.wins}W – {r.losses}L
                      </span>
                    </div>
                    <span className="lb-elo">{r.elo}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="lb-my-banner">
              <span>YOUR UNLIMITED BEST</span>
              <strong>{myUnlimitedBest} WORDS</strong>
            </div>

            {loading ? (
              <div className="rooms-empty">Loading Unlimited records...</div>
            ) : unlimitedRows.length === 0 ? (
              <div className="rooms-empty">
                <p>No Unlimited runs recorded yet!</p>
                <span>Play UNLIMITED from the home screen to set the high score.</span>
              </div>
            ) : (
              <div className="lb-list">
                {unlimitedRows.map((r, idx) => (
                  <div
                    key={`${r.rank}-${r.name}`}
                    className={`lb-row ${r.isMe ? 'is-me' : ''}`}
                  >
                    <span className="lb-rank">
                      {idx === 0 ? <Crown size={15} color="#fbbf24" /> : `#${r.rank}`}
                    </span>
                    <PixelAvatar avatarId={r.avatar} size={28} />
                    <div className="lb-name">
                      <strong>{r.name}</strong>
                      <span>
                        🔥 {r.bestStreak} streak • Reached T{r.tierReached}
                      </span>
                    </div>
                    <span className="lb-elo">{r.bestWords}w</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
