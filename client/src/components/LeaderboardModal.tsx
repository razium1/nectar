import React, { useEffect, useState } from 'react';
import { Crown, Trophy, X } from 'lucide-react';
import type { PublicLeaderboardEntry } from '../../../shared/types';
import { fetchLeaderboard } from '../utils/api';
import { PixelAvatar } from './PixelSprites';

interface LeaderboardModalProps {
  myGuestId: string;
  myElo: number;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  myGuestId,
  myElo,
  onClose,
}) => {
  const [rows, setRows] = useState<PublicLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLeaderboard(myGuestId).then((data) => {
      setRows(data);
      setLoading(false);
    });
  }, [myGuestId]);

  return (
    <div className="pixel-modal-backdrop" onClick={onClose}>
      <div className="pixel-modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="panel-divider-header">
          <span>
            <Trophy size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            TOP RATED SPELLERS
          </span>
          <button type="button" className="pixel-close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="lb-my-banner">
          <span>YOUR RATING</span>
          <strong>{myElo} ELO</strong>
        </div>

        {loading ? (
          <div className="rooms-empty">Loading leaderboard...</div>
        ) : rows.length === 0 ? (
          <div className="rooms-empty">
            <p>No Rated 1v1 matches completed yet!</p>
            <span>Queue into RATED 1V1 in Hive Party to claim #1 on the board.</span>
          </div>
        ) : (
          <div className="lb-list">
            {rows.map((r, idx) => (
              <div
                key={`${r.rank}-${r.name}`}
                className={`lb-row ${r.isMe ? 'is-me' : ''}`}
              >
                <span className="lb-rank">
                  {idx === 0 ? <Crown size={15} color="#fbbf24" /> : `#${idx + 1}`}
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
      </div>
    </div>
  );
};
