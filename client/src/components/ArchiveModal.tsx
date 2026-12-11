import React, { useEffect, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { fetchArchiveDays } from '../utils/api';
import { statusToEmoji, type DailyBeeHistory } from '../utils/daily';

interface ArchiveModalProps {
  todayDateKey: string;
  history: DailyBeeHistory;
  onSelectDate: (dateKey: string) => void;
  onClose: () => void;
}

export const ArchiveModal: React.FC<ArchiveModalProps> = ({
  todayDateKey,
  history,
  onSelectDate,
  onClose,
}) => {
  const [days, setDays] = useState<Array<{ dateKey: string; puzzleNumber: number }>>([]);

  useEffect(() => {
    fetchArchiveDays().then(setDays);
  }, []);

  return (
    <div className="pixel-modal-backdrop" onClick={onClose}>
      <div className="pixel-modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="panel-divider-header">
          <span>
            <CalendarDays size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            DAILY BEE ARCHIVE
          </span>
          <button type="button" className="pixel-close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p className="pixel-micro-note" style={{ textAlign: 'left', marginBottom: 12 }}>
          Play past Daily Bees anytime. Archive runs don&apos;t affect your live Daily Streak.
        </p>

        <div className="archive-grid">
          {days.map((d) => {
            const res = history.resultsByDate[d.dateKey];
            const isToday = d.dateKey === todayDateKey;
            return (
              <button
                key={d.dateKey}
                type="button"
                className={`archive-cell ${res ? 'completed' : ''} ${isToday ? 'today' : ''}`}
                onClick={() => onSelectDate(d.dateKey)}
              >
                <div className="archive-top">
                  <strong>#{d.puzzleNumber}</strong>
                  <span>{isToday ? 'TODAY' : d.dateKey.slice(5)}</span>
                </div>
                <div className="archive-status">
                  {res
                    ? res.attempts.map((a) => statusToEmoji(a.status)).join('')
                    : 'PLAY ▸'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
