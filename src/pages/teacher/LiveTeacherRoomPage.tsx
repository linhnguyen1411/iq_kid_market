import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Play, Pause, Square, Users, Trophy, Volume2,
  Copy, Check, Radio, Send, UserX, Wifi, WifiOff, RefreshCw
} from 'lucide-react';
import { LiveSession, LiveSnapshot, LiveParticipantProgress, LiveLeaderboardItem } from '../../types';
import { api } from '../../services/api';
import { LiveSocketClient } from '../../services/liveSocket';
import { paths } from '../../routes/paths';
import { playSynthSound } from '../../components/game-engines/soundUtils';

export const LiveTeacherRoomPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<LiveSession | null>(null);
  const [participants, setParticipants] = useState<LiveParticipantProgress[]>([]);
  const [leaderboard, setLeaderboard] = useState<LiveLeaderboardItem[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [connected, setConnected] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const socketClientRef = useRef<LiveSocketClient | null>(null);

  const fetchSnapshot = async () => {
    if (!sessionId) return;
    try {
      const snap = await api.live.getSnapshot(sessionId);
      setSession(snap.session);
      setParticipants(snap.participants);
      setLeaderboard(snap.leaderboard);
      setOnlineCount(snap.online_count);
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

    fetchSnapshot();

    const client = new LiveSocketClient(sessionId);
    socketClientRef.current = client;

    client.onStatusChange((isConnected) => {
      setConnected(isConnected);
    });

    client.onResyncNeeded(() => {
      fetchSnapshot();
    });

    client.subscribe((envelope) => {
      const { type, data } = envelope;

      if (type === 'participant.joined') {
        playSynthSound('click');
        setOnlineCount(data.online_count);
        setParticipants((prev) => {
          const idx = prev.findIndex((p) => p.user_id === data.user_id);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = { ...updated[idx], online: true, display_name: data.display_name };
            return updated;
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

        setParticipants((prev) => {
          const idx = prev.findIndex((p) => p.user_id === data.user_id);
          if (idx >= 0) {
            const updated = [...prev];
            updated[idx] = {
              ...updated[idx],
              score: data.score,
              current_level: data.current_level,
              status: data.status,
            };
            return updated;
          }
          return prev;
        });

        // Update leaderboard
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
      }
    });

    client.connect();

    return () => {
      client.disconnect();
    };
  }, [sessionId]);

  const handleStart = async () => {
    if (!sessionId) return;
    try {
      playSynthSound('celebrate');
      await api.live.startSession(sessionId);
      setSession((prev) => (prev ? { ...prev, status: 'live' } : null));
    } catch (err: any) {
      alert(err.message || 'Lỗi khi bắt đầu phiên chơi');
    }
  };

  const handlePause = async () => {
    if (!sessionId) return;
    try {
      playSynthSound('click');
      await api.live.pauseSession(sessionId);
      setSession((prev) => (prev ? { ...prev, status: 'paused' } : null));
    } catch (err: any) {
      alert(err.message || 'Lỗi khi tạm dừng phiên chơi');
    }
  };

  const handleResume = async () => {
    if (!sessionId) return;
    try {
      playSynthSound('celebrate');
      await api.live.resumeSession(sessionId);
      setSession((prev) => (prev ? { ...prev, status: 'live' } : null));
    } catch (err: any) {
      alert(err.message || 'Lỗi khi tiếp tục phiên chơi');
    }
  };

  const handleEnd = async () => {
    if (!sessionId) return;
    if (!window.confirm('Bạn có chắc chắn muốn kết thúc phiên chơi trực tiếp? Kết quả sẽ được tổng kết vinh danh.')) {
      return;
    }
    try {
      playSynthSound('celebrate');
      const res = await api.live.endSession(sessionId);
      setSession((prev) => (prev ? { ...prev, status: 'ended' } : null));
      if (res.leaderboard) {
        setLeaderboard(res.leaderboard);
      }
    } catch (err: any) {
      alert(err.message || 'Lỗi khi kết thúc phiên chơi');
    }
  };

  const handleKick = async (userId: string, name: string) => {
    if (!sessionId) return;
    if (!window.confirm(`Bạn có chắc muốn mời học sinh ${name} ra khỏi phiên chơi?`)) return;
    try {
      await api.live.kickStudent(sessionId, userId);
      setParticipants((prev) => prev.filter((p) => p.user_id !== userId));
    } catch (err: any) {
      alert(err.message || 'Lỗi khi mời học sinh ra');
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId || !broadcastMsg.trim()) return;
    try {
      setSendingBroadcast(true);
      await api.live.broadcast(sessionId, broadcastMsg.trim());
      setBroadcastMsg('');
      playSynthSound('click');
    } catch (err: any) {
      alert(err.message || 'Lỗi khi gửi thông báo');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const shareUrl = session ? `${window.location.origin}/live/${session.id}` : '';

  const handleCopyCode = () => {
    if (!session) return;
    navigator.clipboard.writeText(session.session_code);
    setCopiedCode(true);
    playSynthSound('click');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyLink = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    playSynthSound('click');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="w-10 h-10 border-4 border-rose-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 font-bold">Đang kết nối phòng Live...</p>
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
          onClick={() => navigate(paths.teacher)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs hover:bg-indigo-700 cursor-pointer"
        >
          Về trang giáo viên
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6 text-left pb-16">
      {/* Back button */}
      <div>
        <button
          type="button"
          onClick={() => navigate(paths.teacherActivityDetail(session.activity_id))}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về chi tiết bài tập</span>
        </button>
      </div>

      {/* Live Header Banner */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-2">
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-black tracking-wider uppercase">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Phòng Live Trực Tiếp</span>
            </span>
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                session.status === 'live'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : session.status === 'paused'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : session.status === 'waiting'
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                  : 'bg-slate-700 text-slate-300'
              }`}
            >
              {session.status === 'waiting' && '⏳ Chờ học sinh'}
              {session.status === 'live' && '🟢 Đang thi đấu'}
              {session.status === 'paused' && '⏸️ Đang tạm dừng'}
              {session.status === 'ended' && '🏁 Đã kết thúc'}
            </span>
            <span className="flex items-center gap-1 text-[11px] text-slate-400">
              {connected ? (
                <>
                  <Wifi className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400">Đã kết nối</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3 text-rose-400" />
                  <span className="text-rose-400">Mất kết nối (Đang thử lại)</span>
                </>
              )}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {session.activity_title || 'Hoạt động Live'}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Lớp học: <span className="text-white font-bold">{session.classroom_name || 'Lớp của bạn'}</span>
          </p>
        </div>

        {/* Live Controls */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto relative z-10">
          {session.status === 'waiting' && (
            <button
              type="button"
              onClick={handleStart}
              className="min-h-[44px] flex-1 md:flex-initial px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-black text-sm rounded-2xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>BẮT ĐẦU LIVE 🚀</span>
            </button>
          )}

          {session.status === 'live' && (
            <button
              type="button"
              onClick={handlePause}
              className="min-h-[44px] flex-1 md:flex-initial px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
            </button>
          )}

          {session.status === 'paused' && (
            <button
              type="button"
              onClick={handleResume}
              className="min-h-[44px] flex-1 md:flex-initial px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Tiếp tục</span>
            </button>
          )}

          {session.status !== 'ended' && (
            <button
              type="button"
              onClick={handleEnd}
              className="min-h-[44px] px-4 py-2.5 bg-rose-600/30 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40 text-xs font-bold rounded-2xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Square className="w-4 h-4" />
              <span>Kết thúc</span>
            </button>
          )}
        </div>
      </div>

      {/* Session PIN & Invite Box */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Radio className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-black tracking-wider text-slate-400 block">
              Mã PIN phòng Live
            </span>
            <span className="text-3xl font-black font-mono tracking-widest text-indigo-600">
              {session.session_code}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[44px] flex-1 md:flex-initial px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedCode ? 'Đã chép mã' : 'Sao chép mã PIN'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[44px] flex-1 md:flex-initial px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedLink ? 'Đã chép link' : 'Sao chép link mời học sinh'}</span>
          </button>
        </div>
      </div>

      {/* Broadcast Announcement Bar */}
      {session.status !== 'ended' && (
        <form
          onSubmit={handleSendBroadcast}
          className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-xs flex items-center gap-2"
        >
          <span className="text-lg pl-2">📢</span>
          <input
            type="text"
            value={broadcastMsg}
            onChange={(e) => setBroadcastMsg(e.target.value)}
            placeholder="Gửi thông báo nhanh đến màn hình của tất cả học sinh..."
            className="flex-1 text-xs sm:text-sm bg-transparent border-0 focus:outline-hidden focus:ring-0 text-slate-800 placeholder-slate-400"
            maxLength={150}
          />
          <button
            type="submit"
            disabled={sendingBroadcast || !broadcastMsg.trim()}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gửi</span>
          </button>
        </form>
      )}

      {/* Main Grid: Live Roster & Live Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Live Roster (2 Cols) */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              <h2 className="text-base font-black text-slate-900">Danh sách học sinh trong phòng</h2>
            </div>
            <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700">
              {onlineCount} đang online
            </span>
          </div>

          {participants.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-40 animate-bounce" />
              <p className="text-xs font-bold">Chưa có học sinh nào vào phòng.</p>
              <p className="text-[11px] text-slate-400 mt-1">
                Hãy gửi mã PIN <span className="font-mono font-bold text-indigo-600">{session.session_code}</span> cho các bé!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[450px] overflow-y-auto pr-1">
              {participants.map((p) => (
                <div
                  key={p.user_id}
                  className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    p.online ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-50/40 border-slate-100 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative">
                      <div className="w-9 h-9 rounded-full bg-indigo-100 flex items-center justify-center font-bold text-sm text-indigo-700">
                        {p.display_name.charAt(0).toUpperCase()}
                      </div>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                          p.online ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-900 truncate">{p.display_name}</h4>
                      <p className="text-[10px] text-slate-500">
                        Điểm: <span className="font-bold text-amber-600">{p.score}</span> • Màn {p.current_level}
                      </p>
                    </div>
                  </div>

                  {session.status !== 'ended' && (
                    <button
                      type="button"
                      onClick={() => handleKick(p.user_id, p.display_name)}
                      title="Mời ra khỏi phòng"
                      className="min-h-[36px] min-w-[36px] p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <UserX className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Leaderboard (1 Col) */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-black text-slate-900">Bảng Vàng Thi Đấu</h2>
          </div>

          {leaderboard.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <Trophy className="w-10 h-10 mx-auto mb-2 opacity-40 text-amber-400" />
              <p className="text-xs font-bold">Chưa có điểm thi đấu nào.</p>
              <p className="text-[11px] text-slate-400 mt-1">Điểm sẽ nhảy realtime khi học sinh hoàn thành màn!</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 max-h-[450px] overflow-y-auto pr-1">
              {leaderboard.map((item, index) => {
                const rank = index + 1;
                return (
                  <div
                    key={item.user_id}
                    className={`p-3 rounded-2xl flex items-center justify-between gap-3 border ${
                      rank === 1
                        ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                        : rank === 2
                        ? 'bg-slate-100/70 border-slate-200 text-slate-800'
                        : rank === 3
                        ? 'bg-orange-50/70 border-orange-200 text-orange-900'
                        : 'bg-white border-slate-100 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-xs font-black w-5 text-center">
                        {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`}
                      </span>
                      <span className="text-xs font-bold truncate max-w-[120px]">{item.display_name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black font-mono text-indigo-700">{item.score} đ</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default LiveTeacherRoomPage;
