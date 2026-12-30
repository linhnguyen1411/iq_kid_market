import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, Trophy, Users, X, Eye } from 'lucide-react';
import { api } from '../../services/api';
import { ExamActivityResults, ExamAttemptResult } from '../../types';
import { ExamReviewView } from './ExamReviewView';

interface Props {
  activityId: string;
  onClose?: () => void;
}

export const ExamActivityResultsPanel: React.FC<Props> = ({ activityId, onClose }) => {
  const [data, setData] = useState<ExamActivityResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SUBMITTED' | 'IN_PROGRESS' | 'NOT_STARTED'>('ALL');

  const [reviewResult, setReviewResult] = useState<ExamAttemptResult | null>(null);
  const [reviewLoadingId, setReviewLoadingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const load = useCallback(async (manual = false) => {
    try {
      if (manual) setRefreshing(true);
      else setLoading(true);
      const res = await api.exams.activityResults(activityId);
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Không thể tải kết quả làm bài ôn thi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activityId]);

  useEffect(() => {
    load();
  }, [load]);

  const openAttemptReview = async (attemptId: string) => {
    setReviewLoadingId(attemptId);
    setReviewError(null);
    try {
      const res = await api.exams.getAttempt(attemptId);
      setReviewResult(res);
    } catch (err: any) {
      setReviewError(err.message || 'Không thể xem bài làm này.');
    } finally {
      setReviewLoadingId(null);
    }
  };

  if (loading) {
    return (
      <div className="py-12 text-center">
        <div className="w-9 h-9 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs font-bold text-slate-500">Đang tải tình hình làm bài...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 text-center">
        <p className="text-sm font-bold text-rose-600 mb-3">{error || 'Không có dữ liệu.'}</p>
        <button
          type="button"
          onClick={() => load(true)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const items = data.items.filter((i) => statusFilter === 'ALL' || i.status === statusFilter);

  return (
    <div className="flex flex-col gap-4 text-left">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-slate-900">{data.activity_title}</h3>
          <p className="text-xs text-slate-500">
            Lớp <b className="text-slate-700">{data.classroom_name}</b> • Mã hoạt động{' '}
            <span className="font-mono font-black text-indigo-700">{data.activity_code}</span> •{' '}
            {data.question_count} câu • {data.duration_minutes} phút
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
            <span>Làm mới</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer flex items-center justify-center"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Học sinh</span>
            <span className="text-lg font-black text-slate-800">{data.total_students}</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Đã nộp</span>
            <span className="text-lg font-black text-emerald-600">{data.submitted_count}</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Đang làm</span>
            <span className="text-lg font-black text-amber-600">{data.in_progress_count}</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase block">Điểm TB cao nhất</span>
            <span className="text-lg font-black text-purple-600">{data.average_best_score.toFixed(1)}/10</span>
          </div>
        </div>
      </div>

      {reviewError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
          {reviewError}
        </div>
      )}

      {/* Filter chips */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { key: 'ALL', label: `Tất cả (${data.total_students})` },
          { key: 'SUBMITTED', label: `Đã nộp (${data.submitted_count})` },
          { key: 'IN_PROGRESS', label: `Đang làm (${data.in_progress_count})` },
          { key: 'NOT_STARTED', label: `Chưa làm (${data.not_started_count})` },
        ] as const).map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setStatusFilter(chip.key)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              statusFilter === chip.key
                ? 'bg-indigo-600 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-slate-50 border border-slate-200 text-sm font-bold text-slate-500">
          Chưa có học sinh nào trong nhóm này.
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item, idx) => (
            <div key={item.user_id} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-slate-400 text-xs">#{idx + 1}</span>
                  <span className="font-black text-slate-900 text-sm truncate">{item.display_name}</span>
                  {item.is_guest && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[9px] font-bold shrink-0">
                      Khách
                    </span>
                  )}
                </div>
                {item.status === 'SUBMITTED' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Đã nộp
                  </span>
                ) : item.status === 'IN_PROGRESS' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
                    <Clock className="w-3.5 h-3.5" /> Đang làm
                  </span>
                ) : (
                  <span className="text-[11px] font-black text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full">
                    Chưa bắt đầu
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Điểm cao nhất</span>
                  <span className="font-black text-indigo-600 text-sm">
                    {item.best_score !== null && item.best_score !== undefined ? `${item.best_score.toFixed(1)}/10` : '—'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Lần cuối</span>
                  <span className="font-bold text-slate-700 text-sm">
                    {item.latest_score !== null && item.latest_score !== undefined ? `${item.latest_score.toFixed(1)}/10` : '—'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Số lượt</span>
                  <span className="font-mono font-bold text-slate-700 text-sm">{item.attempt_count}</span>
                </div>
              </div>

              {item.attempts.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Các lượt làm:</span>
                  {item.attempts.map((att, i) => (
                    <button
                      key={att.attempt_id}
                      type="button"
                      disabled={reviewLoadingId === att.attempt_id}
                      onClick={() => openAttemptReview(att.attempt_id)}
                      className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors disabled:opacity-50 ${
                        att.status === 'submitted'
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                          : 'bg-amber-50 border-amber-200 text-amber-700'
                      }`}
                    >
                      {att.status === 'submitted'
                        ? `Lượt ${item.attempts.length - i}: ${att.score.toFixed(1)}đ`
                        : `Lượt ${item.attempts.length - i}: đang làm`}
                      {att.status === 'submitted' && <Eye className="w-3 h-3 inline ml-1" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Review overlay */}
      {reviewResult && (
        <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-xs flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-slate-50 rounded-3xl max-w-3xl w-full p-4 sm:p-6 shadow-2xl border border-slate-200 my-4">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-black text-slate-900">Bài làm ôn thi</h3>
                <p className="text-xs text-slate-500">
                  Nộp lúc{' '}
                  {reviewResult.submitted_at
                    ? new Date(reviewResult.submitted_at).toLocaleString('vi-VN')
                    : '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewResult(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Đóng bài làm"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ExamReviewView result={reviewResult} />
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamActivityResultsPanel;
