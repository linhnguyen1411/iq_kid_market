import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Users, Trophy, Radio, Pause, Sparkles, AlertCircle, ArrowLeft, Wifi, WifiOff
} from 'lucide-react';
import { LiveSession, Game, LiveParticipantProgress, LiveLeaderboardItem } from '../../types';
import { api } from '../../services/api';
import { LiveSocketClient } from '../../services/liveSocket';
import { GamePlayPage } from '../GamePlayPage';
import { paths } from '../../routes/paths';
import { playSynthSound } from '../../components/game-engines/soundUtils';
import { useAuth } from '../../context/AuthContext';

export const LiveStudentRoomPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [session, setSession] = useState<LiveSession | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [participants, setParticipants] = useState<LiveParticipantProgress[]>([]);
  const [leaderboard, setLeaderboard] = useState<LiveLeaderboardItem[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [connected, setConnected] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [kickedReason, setKickedReason] = useState<string | null>(null);

  const socketClientRef = useRef<LiveSocketClient | null>(null);

  const fetchSnapshotAndGame = async () => {
    if (!sessionId) return;
    try {
      const snap = await api.live.getSnapshot(sessionId);
      setSession(snap.session);
      setParticipants(snap.participants);
      setLeaderboard(snap.leaderboard);
      setOnlineCount(snap.online_count);

      // Load game content for the activity
      if (snap.session.activity_id) {
        const actDetail = await api.teacher.getActivity(snap.session.activity_id).catch(() => null);
        const sourceId = actDetail?.activity?.source_id || 'g1';
        const gameData = await api.games.getGameById(sourceId, snap.session.activity_id);
        setGame(gameData);
      }
      setError(null);
    } catch (err: any) {
      console.error('Error fetching live snapshot:', err);
      setError(err.message || 'Không thể tải phiên chơi trực tiếp.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!sessionId) return;

    fetchSnapshotAndGame();

    const client = new LiveSocketClient(sessionId);
    socketClientRef.current = client;

    client.onStatusChange((isConnected) => {
      setConnected(isConnected);
    });

    client.onResyncNeeded(() => {
      fetchSnapshotAndGame();
    });

    client.subscribe((envelope) => {
      const { type, data } = envelope;

      if (type === 'participant.joined') {
        setOnlineCount(data.online_count);
        setParticipants((prev) => {
          if (prev.some((p) => p.user_id === data.user_id)) {
            return prev.map((p) => (p.user_id === data.user_id ? { ...p, online: true } : p));
          }
          return [
            ...prev,
            {
              user_id: data.user_id,
              display_name: data.display_name,
              score: 0,
              current_level: 1,
              status: 'joined',
              online: true,
            },
          ];
        });
      } else if (type === 'participant.left') {
        setOnlineCount(data.online_count);
        setParticipants((prev) =>
          prev.map((p) => (p.user_id === data.user_id ? { ...p, online: false } : p))
        );
      } else if (type === 'participant.progress') {
        if (data.is_correct) {
          playSynthSound('powerup');
        }

        setLeaderboard((prev) => {
          const idx = prev.findIndex((item) => item.user_id === data.user_id);
          let nextList = [...prev];
          if (idx >= 0) {
            nextList[idx] = {
              ...nextList[idx],
              score: data.score,
              status: data.status,
            };
          } else {
            nextList.push({
              user_id: data.user_id,
              display_name: data.display_name,
              score: data.score,
              attempt_count: 1,
              status: data.status,
            });
          }
          nextList.sort((a, b) => b.score - a.score);
          return nextList;
        });
      } else if (type === 'session.started') {
        playSynthSound('celebrate');
        setSession((prev) => (prev ? { ...prev, status: 'live' } : null));
      } else if (type === 'session.paused') {
        playSynthSound('click');
        setSession((prev) => (prev ? { ...prev, status: 'paused' } : null));
      } else if (type === 'session.resumed') {
        playSynthSound('celebrate');
        setSession((prev) => (prev ? { ...prev, status: 'live' } : null));
      } else if (type === 'session.ended') {
        playSynthSound('celebrate');
        setSession((prev) => (prev ? { ...prev, status: 'ended' } : null));
        if (data.final_leaderboard) {
          setLeaderboard(data.final_leaderboard);
        }
      } else if (type === 'participant.kicked') {
        if (user && data.user_id === user.id) {
          setKickedReason(data.reason || 'Bạn đã được mời ra khỏi phiên chơi.');
          client.disconnect();
        }
      } else if (type === 'teacher.announcement') {
        playSynthSound('click');
        setToastMessage(`📢 ${data.teacher_name}: ${data.message}`);
        setTimeout(() => setToastMessage(null), 5000);
      }
    });

    client.connect();

    return () => {
      client.disconnect();
    };
  }, [sessionId, user]);

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 font-bold">Đang kết nối vào phòng Live...</p>
      </div>
    );
  }

  if (kickedReason) {
    return (
      <div className="max-w-md mx-auto my-16 p-8 rounded-3xl bg-white border border-rose-200 text-center shadow-lg">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center text-2xl mx-auto mb-4">
          🚪
        </div>
        <h3 className="text-lg font-black text-slate-900">Rời khỏi phòng Live</h3>
        <p className="text-xs text-slate-500 mt-2 mb-6">{kickedReason}</p>
        <button
          type="button"
          onClick={() => navigate(paths.home)}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 cursor-pointer"
        >
          Về trang chủ
        </button>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 rounded-3xl bg-white border border-slate-200 text-center shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center text-xl mx-auto mb-3">
          ⚠️
        </div>
        <h3 className="text-base font-black text-slate-900">Không thể vào phòng Live</h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">{error || 'Phiên chơi không tồn tại.'}</p>
        <button
          type="button"
          onClick={() => navigate(paths.home)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer"
        >
          Về trang chủ
        </button>
      </div>
    );
  }

  // 1. WAITING LOBBY
  if (session.status === 'waiting') {
    return (
      <div className="max-w-xl mx-auto my-8 px-4 flex flex-col items-center text-center gap-6">
        <div className="relative">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-indigo-500 to-rose-500 text-white flex items-center justify-center shadow-xl">
            <Radio className="w-10 h-10 animate-pulse" />
          </div>
          <span className="absolute -bottom-1 -right-1 flex h-4 w-4">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-white" />
          </span>
        </div>

        <div>
          <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 mb-2 inline-block">
            MÃ PHÒNG: {session.session_code}
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {session.activity_title || 'Đấu Trường Live'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md">
            Bé đã vào phòng thành công! Hãy đợi thầy cô bấm bắt đầu để cùng thi đấu nhé.
          </p>
        </div>

        {/* Live Lobby Roster */}
        <div className="w-full bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-indigo-600" />
              <span>Các bạn cùng phòng</span>
            </div>
            <span className="text-indigo-600 font-extrabold">{onlineCount} bạn đang chờ</span>
          </div>

          <div className="flex flex-wrap gap-2 justify-center py-2 max-h-[220px] overflow-y-auto">
            {participants.map((p) => (
              <span
                key={p.user_id}
                className="px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 shadow-2xs"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{p.display_name}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          {connected ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-emerald-500" />
              <span>Kết nối ổn định</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-rose-500" />
              <span>Đang kết nối lại...</span>
            </>
          )}
        </div>
      </div>
    );
  }

  // 2. ENDED PODIUM SCREEN
  if (session.status === 'ended') {
    return (
      <div className="max-w-2xl mx-auto my-8 px-4 flex flex-col items-center text-center gap-6">
        <div className="w-20 h-20 rounded-3xl bg-amber-50 text-amber-500 flex items-center justify-center text-4xl shadow-xl">
          🏆
        </div>

        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Phiên Thi Đấu Kết Thúc!
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Chúc mừng tất cả các bạn nhỏ đã hoàn thành xuất sắc thử thách!
          </p>
        </div>

        {/* Podium Leaderboard */}
        <div className="w-full bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col gap-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2">Bảng Vinh Danh</h3>
          <div className="flex flex-col gap-2.5">
            {leaderboard.slice(0, 10).map((item, index) => {
              const rank = index + 1;
              return (
                <div
                  key={item.user_id}
                  className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 border ${
                    rank === 1
                      ? 'bg-amber-50 border-amber-200 text-amber-900 font-black'
                      : rank === 2
                      ? 'bg-slate-100 border-slate-200 text-slate-800 font-bold'
                      : rank === 3
                      ? 'bg-orange-50 border-orange-200 text-orange-900 font-bold'
                      : 'bg-white border-slate-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-black w-6 text-center">
                      {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`}
                    </span>
                    <span className="text-xs font-bold">{item.display_name}</span>
                  </div>
                  <span className="text-xs font-mono font-black text-indigo-700">{item.score} điểm</span>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigate(paths.home)}
          className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition-colors cursor-pointer"
        >
          Trở về trang chủ
        </button>
      </div>
    );
  }

  // 3. LIVE & PAUSED RUNNER
  return (
    <div className="relative min-h-[85vh] flex flex-col">
      {/* Teacher Toast Banner */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[95] px-5 py-2.5 rounded-2xl bg-slate-900/90 text-white text-xs font-bold shadow-xl backdrop-blur-md flex items-center gap-2 animate-bounce">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Paused Overlay */}
      {session.status === 'paused' && (
        <div className="fixed inset-0 z-[90] bg-slate-900/70 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="w-16 h-16 rounded-3xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4 animate-pulse">
            <Pause className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black">Thầy cô đang tạm dừng màn chơi</h2>
          <p className="text-xs text-slate-300 mt-1 max-w-sm">
            Bé hãy chú ý lắng nghe thầy cô hướng dẫn trên lớp nhé. Trò chơi sẽ tiếp tục ngay khi thầy cô mở lại!
          </p>
        </div>
      )}

      {/* Real Game Engine Component */}
      {game ? (
        <GamePlayPage
          game={game}
          initialLevelNum={1}
          activityId={session.activity_id}
          liveSessionId={session.id}
          onBack={() => navigate(paths.home)}
        />
      ) : (
        <div className="py-24 text-center">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-500 font-bold">Đang nạp bộ câu hỏi Live...</p>
        </div>
      )}
    </div>
  );
};
export default LiveStudentRoomPage;
