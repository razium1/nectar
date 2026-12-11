import React, { useEffect, useRef, useState } from 'react';
import type {
  BotDifficulty,
  DailyBeePuzzle,
  DailyBeeResult,
  PlayerProfile,
  PublicRoomSummary,
  ReactionEvent,
  RoomSettings,
  RoomState,
} from '../../shared/types';
import { socket } from './socket';
import { audio } from './utils/audio';
import {
  loadDailyHistory,
  saveDailyResult,
  type DailyBeeHistory,
} from './utils/daily';
import {
  loadProfile,
  loadStats,
  recordMatchResult,
  recordUnlimitedBest,
  saveProfile,
  type LocalStats,
} from './utils/storage';
import { fetchDailyPuzzle, fetchPlayerRecord } from './utils/api';
import { HomeView } from './components/HomeView';
import { LobbyView } from './components/LobbyView';
import { ArenaView } from './components/ArenaView';
import { DailyBeeView } from './components/DailyBeeView';
import { UnlimitedView } from './components/UnlimitedView';
import { ArchiveModal } from './components/ArchiveModal';
import { LeaderboardModal } from './components/LeaderboardModal';

export function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [stats, setStats] = useState<LocalStats>(() => loadStats());
  const [connected, setConnected] = useState(socket.connected);
  const [playersOnline, setPlayersOnline] = useState(1);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [myId, setMyId] = useState(socket.id ?? '');
  const [room, setRoom] = useState<RoomState | null>(null);
  const [inQueue, setInQueue] = useState(false);
  const [queueRated, setQueueRated] = useState(false);
  const [myElo, setMyElo] = useState(1000);
  const [liveInput, setLiveInput] = useState('');
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dailyPuzzle, setDailyPuzzle] = useState<DailyBeePuzzle | null>(null);
  const [activeDailyPuzzle, setActiveDailyPuzzle] = useState<DailyBeePuzzle | null>(null);
  const [isPlayingArchive, setIsPlayingArchive] = useState(false);
  const [dailyHistory, setDailyHistory] = useState<DailyBeeHistory>(() => loadDailyHistory());
  const [inDailyBee, setInDailyBee] = useState(false);
  const [inUnlimited, setInUnlimited] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboardTab, setLeaderboardTab] = useState<'rated' | 'unlimited'>('rated');

  const recordedMatchKeyRef = useRef<string | null>(null);
  const autoJoinedRef = useRef(false);
  const activeRoomCodeRef = useRef<string | null>(null);

  // Stop any lingering speech whenever leaving or switching rooms
  useEffect(() => {
    const nextCode = room?.code ?? null;
    if (activeRoomCodeRef.current && activeRoomCodeRef.current !== nextCode) {
      audio.stopSpeech();
    }
    activeRoomCodeRef.current = nextCode;
  }, [room?.code]);

  // Fetch today's deterministic 5-word Daily Bee (with instant local fallback) + player ELO
  useEffect(() => {
    fetchDailyPuzzle().then((data) => {
      setDailyPuzzle(data);
    });
    fetchPlayerRecord(profile.guestId).then((rec) => {
      if (rec) setMyElo(rec.elo);
    });
  }, [connected, profile.guestId]);

  const handleDailyComplete = (result: DailyBeeResult) => {
    const updated = saveDailyResult(result, isPlayingArchive);
    setDailyHistory(updated);
  };

  const handleProfileChange = (next: PlayerProfile) => {
    setProfile(next);
    saveProfile(next);
  };

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      setMyId(socket.id ?? '');

      // Auto-join via ?room=CODE invite link once
      if (!autoJoinedRef.current) {
        const params = new URLSearchParams(window.location.search);
        const inviteCode = params.get('room');
        if (inviteCode && inviteCode.trim().length >= 4) {
          autoJoinedRef.current = true;
          socket.emit(
            'room:join',
            { code: inviteCode.trim().toUpperCase(), profile: loadProfile() },
            (res: { ok: boolean; error?: string }) => {
              if (!res.ok && res.error) {
                setError(res.error);
              }
              // Clean query param so refresh doesn't re-trigger stale join
              window.history.replaceState({}, '', window.location.pathname);
            },
          );
        }
      }
    };

    const onDisconnect = () => {
      setConnected(false);
      setInQueue(false);
    };

    const onRoomState = (nextRoom: RoomState) => {
      setRoom(nextRoom);
      setInQueue(false);
      setError(null);
      if (nextRoom.activeTurn) {
        setLiveInput(nextRoom.activeTurn.liveInput);
      } else {
        setLiveInput('');
      }
    };

    const onTyping = (payload: { turnId: string; playerId: string; input: string }) => {
      setLiveInput(payload.input);
      if (payload.playerId !== socket.id) {
        audio.playKeyClick();
      }
    };

    const onQueueWaiting = (payload?: { rated?: boolean }) => {
      setInQueue(true);
      setQueueRated(Boolean(payload?.rated));
      setError(null);
    };

    const onQueueMatched = () => {
      setInQueue(false);
      setError(null);
    };

    const onQueueLeft = () => {
      setInQueue(false);
    };

    const onReaction = (event: ReactionEvent) => {
      setReactions((prev) => [...prev.slice(-16), event]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== event.id));
      }, 2200);
    };

    const onRoomsList = (payload: {
      rooms: PublicRoomSummary[];
      playersOnline: number;
    }) => {
      setPublicRooms(payload.rooms ?? []);
      setPlayersOnline(payload.playersOnline ?? 1);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);
    socket.on('turn:typing', onTyping);
    socket.on('queue:waiting', onQueueWaiting);
    socket.on('queue:matched', onQueueMatched);
    socket.on('queue:left', onQueueLeft);
    socket.on('room:reaction', onReaction);
    socket.on('rooms:list', onRoomsList);

    if (socket.connected) {
      onConnect();
      socket.emit('rooms:get');
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
      socket.off('turn:typing', onTyping);
      socket.off('queue:waiting', onQueueWaiting);
      socket.off('queue:matched', onQueueMatched);
      socket.off('queue:left', onQueueLeft);
      socket.off('room:reaction', onReaction);
      socket.off('rooms:list', onRoomsList);
    };
  }, []);

  // Persist local player stats when a match concludes
  useEffect(() => {
    if (room && room.phase === 'finished') {
      const key = `${room.code}-${room.turnCount}-${room.winnerId}`;
      if (recordedMatchKeyRef.current !== key) {
        recordedMatchKeyRef.current = key;
        const me = room.players.find((p) => p.id === myId);
        if (me) {
          const updated = recordMatchResult(
            room.winnerId === myId,
            me.bestStreak,
            me.wordsSpelled,
          );
          setStats(updated);
          if (typeof me.elo === 'number') {
            setMyElo(me.elo);
          }
        }
      }
    }
  }, [room, myId]);

  const handleQuickMatch = (rated: boolean) => {
    setError(null);
    setQueueRated(rated);
    socket.emit('queue:join', { profile, rated });
  };

  const handleCancelQueue = () => {
    socket.emit('queue:leave');
    setInQueue(false);
  };

  const handleSoloBot = (difficulty: BotDifficulty) => {
    setError(null);
    setInQueue(false);
    socket.emit('solo:start', { profile, difficulty });
  };

  const handleCreateRoom = () => {
    setError(null);
    socket.emit('room:create', { profile }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleJoinRoom = (code: string) => {
    setError(null);
    socket.emit('room:join', { code, profile }, (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleLeaveRoom = () => {
    audio.stopSpeech();
    activeRoomCodeRef.current = null;
    socket.emit('room:leave');
    setRoom(null);
    setLiveInput('');
    setReactions([]);
    setError(null);
  };

  const handleUpdateSettings = (partial: Partial<RoomSettings>) => {
    socket.emit('room:settings', partial);
  };

  const handleAddBot = (difficulty: BotDifficulty) => {
    socket.emit('room:addBot', { difficulty });
  };

  const handleRemoveBot = (botId: string) => {
    socket.emit('room:removeBot', { botId });
  };

  const handleStartGame = () => {
    setError(null);
    socket.emit('room:start', (res: { ok: boolean; error?: string }) => {
      if (!res.ok && res.error) setError(res.error);
    });
  };

  const handleType = (val: string) => {
    setLiveInput(val);
    socket.emit('turn:typing', val);
  };

  const handleSubmit = (val: string) => {
    socket.emit('turn:submit', val);
  };

  const handleReaction = (emoji: string) => {
    socket.emit('room:reaction', emoji);
  };

  const handleRematch = () => {
    socket.emit('room:rematch');
  };

  const handleReturnLobby = () => {
    socket.emit('room:returnLobby');
  };

  if (inUnlimited && !room) {
    return (
      <>
        <UnlimitedView
          profile={profile}
          personalBest={stats.unlimitedBestWords}
          onFinishRun={(wordsSpelled) => {
            const updated = recordUnlimitedBest(wordsSpelled);
            setStats(updated);
          }}
          onOpenLeaderboard={() => {
            setLeaderboardTab('unlimited');
            setShowLeaderboard(true);
          }}
          onBack={() => {
            audio.stopSpeech();
            setInUnlimited(false);
          }}
        />
        {showLeaderboard && (
          <LeaderboardModal
            myGuestId={profile.guestId}
            myElo={myElo}
            myUnlimitedBest={stats.unlimitedBestWords}
            initialTab={leaderboardTab}
            onClose={() => setShowLeaderboard(false)}
          />
        )}
      </>
    );
  }

  if (inDailyBee && activeDailyPuzzle && !room) {
    return (
      <DailyBeeView
        puzzle={activeDailyPuzzle}
        history={dailyHistory}
        onComplete={handleDailyComplete}
        onBack={() => {
          audio.stopSpeech();
          setInDailyBee(false);
          setIsPlayingArchive(false);
        }}
      />
    );
  }

  if (!room) {
    return (
      <>
        <HomeView
          profile={profile}
          onChangeProfile={handleProfileChange}
          stats={stats}
          myElo={myElo}
          connected={connected}
          playersOnline={playersOnline}
          publicRooms={publicRooms}
          inQueue={inQueue}
          queueRated={queueRated}
          error={error}
          dailyPuzzle={dailyPuzzle}
          dailyHistory={dailyHistory}
          onOpenDailyBee={() => {
            if (inQueue) handleCancelQueue();
            if (dailyPuzzle) {
              setActiveDailyPuzzle(dailyPuzzle);
              setIsPlayingArchive(false);
              setInDailyBee(true);
            }
          }}
          onOpenArchive={() => setShowArchive(true)}
          onOpenUnlimited={() => {
            if (inQueue) handleCancelQueue();
            setInUnlimited(true);
          }}
          onOpenLeaderboard={() => {
            setLeaderboardTab('rated');
            setShowLeaderboard(true);
          }}
          onQuickMatch={handleQuickMatch}
          onCancelQueue={handleCancelQueue}
          onSoloBot={handleSoloBot}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
        />

        {showArchive && dailyPuzzle && (
          <ArchiveModal
            todayDateKey={dailyPuzzle.dateKey}
            history={dailyHistory}
            onSelectDate={async (dateKey) => {
              const puzzle = await fetchDailyPuzzle(dateKey);
              setShowArchive(false);
              setActiveDailyPuzzle(puzzle);
              setIsPlayingArchive(dateKey !== dailyPuzzle.dateKey);
              setInDailyBee(true);
            }}
            onClose={() => setShowArchive(false)}
          />
        )}

        {showLeaderboard && (
          <LeaderboardModal
            myGuestId={profile.guestId}
            myElo={myElo}
            myUnlimitedBest={stats.unlimitedBestWords}
            initialTab={leaderboardTab}
            onClose={() => setShowLeaderboard(false)}
          />
        )}
      </>
    );
  }

  if (room.phase === 'lobby') {
    return (
      <LobbyView
        room={room}
        myId={myId}
        error={error}
        onUpdateSettings={handleUpdateSettings}
        onAddBot={handleAddBot}
        onRemoveBot={handleRemoveBot}
        onStartGame={handleStartGame}
        onLeave={handleLeaveRoom}
      />
    );
  }

  return (
    <ArenaView
      room={room}
      myId={myId}
      liveInput={liveInput}
      reactions={reactions}
      onType={handleType}
      onSubmit={handleSubmit}
      onReaction={handleReaction}
      onRematch={handleRematch}
      onReturnLobby={handleReturnLobby}
      onLeave={handleLeaveRoom}
    />
  );
}

export default App;
