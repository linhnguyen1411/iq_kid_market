import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Clock, Loader2,
  RotateCcw, Send, AlertCircle, ListChecks, ArrowRight,
} from 'lucide-react';
import { api } from '../../services/api';
import { paths } from '../../routes/paths';
import { ExamAttemptResult, ExamAttemptState, ExamTakeQuestion } from '../../types';
import { ExamReviewView, formatDuration } from '../../components/exams/ExamReviewView';
import { PlayModeShell, PlayFullscreenButton } from '../../components/play/PlayModeShell';
import { SeoHead } from '../../components/common/SeoHead';
import { playSynthSound } from '../../components/game-engines/soundUtils';

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface QuestionPaletteProps {
  questions: ExamTakeQuestion[];
  answers: Record<string, number | null>;
  currentIdx: number;
  onJump: (idx: number) => void;
  gridClassName?: string;
}

const QuestionPalette: React.FC<QuestionPaletteProps> = ({
  questions,
  answers,
  currentIdx,
  onJump,
  gridClassName = 'grid-cols-6 sm:grid-cols-8 lg:grid-cols-5',
}) => (
  <div className={`grid gap-2 ${gridClassName}`}>
    {questions.map((q, idx) => {
      const answered = answers[q.id] !== null && answers[q.id] !== undefined;
      const isCurrent = idx === currentIdx;
      return (
        <button
          key={q.id}
          type="button"
          onClick={() => onJump(idx)}
          aria-label={`Câu ${idx + 1}${answered ? ' đã làm' : ' chưa làm'}`}
          aria-current={isCurrent ? 'true' : undefined}
          className={`h-11 min-w-[44px] rounded-xl border-2 text-sm font-black transition-all cursor-pointer active:scale-95 ${
            answered
              ? 'bg-emerald-500 border-emerald-500 text-white'
              : 'bg-slate-100 border-slate-200 text-slate-500'
          } ${isCurrent ? 'ring-2 ring-indigo-500 ring-offset-2' : ''}`}
        >
          {idx + 1}
        </button>
      );
    })}
  </div>
);

export const ExamTakePage: React.FC = () => {
  const { activityId } = useParams<{ activityId: string }>();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<'loading' | 'error' | 'in_progress' | 'submitted'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<ExamAttemptState | null>(null);
  const [result, setResult] = useState<ExamAttemptResult | null>(null);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});
  const [saveErrors, setSaveErrors] = useState<Record<string, string | null>>({});
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const attemptRef = useRef<ExamAttemptState | null>(null);
  const serverOffsetRef = useRef(0);
  const saveSeqRef = useRef<Record<string, number>>({});
  const startedForRef = useRef<string | null>(null);
  const autoSubmitRef = useRef(false);

  const applyState = useCallback((st: ExamAttemptState) => {
    serverOffsetRef.current = new Date(st.server_time).getTime() - Date.now();
    setNowMs(Date.now());
    attemptRef.current = st;
    setAttempt(st);
    setError(null);
    setSubmitError(null);
    setRetryError(null);
    if (st.status === 'submitted' && st.result) {
      setResult(st.result);
      setPhase('submitted');
      return;
    }
    const map: Record<string, number | null> = {};
    st.questions.forEach((q) => {
      map[q.id] = q.selected_index ?? null;
    });
    setAnswers(map);
    setSavingIds({});
    setSaveErrors({});
    saveSeqRef.current = {};
    setCurrentIdx(0);
    setPaletteOpen(false);
    setPhase('in_progress');
  }, []);

  const loadAttempt = useCallback(async () => {
    if (!activityId) return;
    setPhase('loading');
    setError(null);
    try {
      const st = await api.exams.startAttempt(activityId);
      applyState(st);
    } catch (err: any) {
      setError(err.message || 'Không thể bắt đầu bài ôn thi. Vui lòng thử lại.');
      setPhase('error');
    }
  }, [activityId, applyState]);

  useEffect(() => {
    if (!activityId) return;
    if (startedForRef.current === activityId) return;
    startedForRef.current = activityId;
    void loadAttempt();
  }, [activityId, loadAttempt]);

  const questions = useMemo(() => attempt?.questions ?? [], [attempt]);
  const total = questions.length;
  const currentQuestion = questions[currentIdx] ?? null;
  const answeredCount = useMemo(
    () => questions.filter((q) => answers[q.id] !== null && answers[q.id] !== undefined).length,
    [questions, answers],
  );
  const unansweredCount = Math.max(0, total - answeredCount);

  const expiresMs = attempt ? new Date(attempt.expires_at).getTime() : 0;
  const remainingSec =
    phase === 'in_progress' && attempt
      ? Math.max(0, Math.ceil((expiresMs - (nowMs + serverOffsetRef.current)) / 1000))
      : 0;
  const timeUp = phase === 'in_progress' && attempt !== null && remainingSec <= 0;

  const submitNow = useCallback(async (_auto = false) => {
    const cur = attemptRef.current;
    if (!cur) return;
    setSubmitting(true);
    setSubmitError(null);
    setSubmitOpen(false);
    try {
      const res = await api.exams.submitAttempt(cur.attempt_id);
      setResult(res);
      setPhase('submitted');
      playSynthSound('victory');
    } catch (err: any) {
      setSubmitError(err.message || 'Không thể nộp bài. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }, []);

  useEffect(() => {
    if (phase !== 'in_progress') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'in_progress' || !attempt) return;
    if (remainingSec <= 0 && !autoSubmitRef.current) {
      autoSubmitRef.current = true;
      void submitNow(true);
    }
  }, [phase, attempt, remainingSec, submitNow]);

  const persistAnswer = useCallback(async (questionId: string, idx: number | null) => {
    const cur = attemptRef.current;
    if (!cur || phase !== 'in_progress') return;
    const seq = (saveSeqRef.current[questionId] || 0) + 1;
    saveSeqRef.current[questionId] = seq;
    setSavingIds((s) => ({ ...s, [questionId]: true }));
    setSaveErrors((e) => ({ ...e, [questionId]: null }));
    try {
      await api.exams.saveAnswer(cur.attempt_id, questionId, idx);
      if (saveSeqRef.current[questionId] === seq) {
        setSavingIds((s) => ({ ...s, [questionId]: false }));
      }
    } catch (err: any) {
      if (saveSeqRef.current[questionId] !== seq) return;
      const msg = err.message || 'Không lưu được đáp án. Vui lòng thử lại.';
      setSavingIds((s) => ({ ...s, [questionId]: false }));
      if (msg.includes('hết thời gian') || msg.includes('đã được nộp')) {
        autoSubmitRef.current = true;
        void submitNow(true);
        return;
      }
      setSaveErrors((e) => ({ ...e, [questionId]: msg }));
    }
  }, [phase, submitNow]);

  const handleSelect = (questionId: string, idx: number) => {
    if (phase !== 'in_progress' || timeUp || submitting) return;
    if ((answers[questionId] ?? null) === idx) return;
    playSynthSound('click');
    setAnswers((a) => ({ ...a, [questionId]: idx }));
    void persistAnswer(questionId, idx);
  };

  const handleRetrySave = (questionId: string) => {
    const idx = answers[questionId] ?? null;
    if (idx === null || timeUp) return;
    void persistAnswer(questionId, idx);
  };

  const handleRetryAttempt = async () => {
    if (!activityId) return;
    setRestarting(true);
    setRetryError(null);
    autoSubmitRef.current = false;
    try {
      const st = await api.exams.startAttempt(activityId);
      playSynthSound('powerup');
      applyState(st);
    } catch (err: any) {
      setRetryError(err.message || 'Không thể mở lượt làm mới. Vui lòng thử lại.');
    } finally {
      setRestarting(false);
    }
  };

  const handleLeave = () => {
    if (phase === 'in_progress') {
      const ok = window.confirm('Bài làm được lưu tự động. Em có muốn thoát và quay lại làm tiếp sau không?');
      if (!ok) return;
    }
    navigate(paths.studentClasses);
  };

  if (phase === 'loading') {
    return (
      <div className="py-24 text-center">
        <SeoHead title="Làm bài ôn thi — IQ Kids" noindex={true} />
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-slate-500 font-bold">Đang chuẩn bị đề ôn thi...</p>
      </div>
    );
  }

  if (phase === 'error' || !attempt) {
    return (
      <div className="max-w-md mx-auto my-12 p-8 rounded-3xl bg-white border border-slate-200 text-center shadow-xs">
        <SeoHead title="Làm bài ôn thi — IQ Kids" noindex={true} />
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h1 className="text-base font-black text-slate-900">Không thể mở đề ôn thi</h1>
        <p className="text-xs text-slate-500 mt-1 mb-5">{error || 'Đề ôn thi không tồn tại hoặc em chưa tham gia lớp.'}</p>
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <button
            type="button"
            onClick={() => loadAttempt()}
            className="min-h-[48px] px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" /> Thử lại
          </button>
          <button
            type="button"
            onClick={() => navigate(paths.studentClasses)}
            className="min-h-[48px] px-4 rounded-2xl bg-white border-2 border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Về lớp học
          </button>
        </div>
      </div>
    );
  }

  const timerDanger = remainingSec <= 300;

  return (
    <PlayModeShell>
      <SeoHead title={`${attempt.title} — Ôn thi IQ Kids`} noindex={true} />

      {/* Single top nav bar */}
      <div className="mb-3 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-2.5 py-2 shadow-xs">
        <button
          type="button"
          onClick={handleLeave}
          aria-label="Thoát bài ôn thi"
          title="Về lớp học"
          className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-black text-slate-900">{attempt.title}</p>
          <p className="text-[10px] font-bold text-slate-400">
            {total} câu • {attempt.duration_minutes} phút • Thang điểm 10
          </p>
        </div>

        {phase === 'in_progress' && (
          <div
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 font-black tabular-nums ${
              timerDanger
                ? 'border-rose-200 bg-rose-50 text-rose-700 animate-pulse'
                : 'border-indigo-200 bg-indigo-50 text-indigo-700'
            }`}
            aria-live="polite"
            title="Thời gian còn lại"
          >
            <Clock className="w-4 h-4" />
            <span className="text-base">{formatDuration(remainingSec)}</span>
          </div>
        )}

        <PlayFullscreenButton />
      </div>

      {phase === 'submitted' && result && (
        <div className="flex flex-col gap-4 pb-6">
          <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Đã nộp bài
              </span>
              <h1 className="mt-2 text-xl font-black text-slate-900 sm:text-2xl">{result.title}</h1>
              <p className="mt-1 text-xs text-slate-500">
                Tổng kết bài làm và xem lại từng câu bên dưới.
              </p>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {result.can_retry && (
                <button
                  type="button"
                  onClick={handleRetryAttempt}
                  disabled={restarting}
                  className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 text-sm font-black text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer sm:flex-none"
                >
                  {restarting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                  <span>{restarting ? 'Đang mở lượt mới...' : 'Làm lại'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate(paths.studentClasses)}
                className="inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-5 text-sm font-black text-slate-700 hover:bg-slate-50 cursor-pointer sm:flex-none"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Về lớp học</span>
              </button>
            </div>
          </div>

          {retryError && (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{retryError}</span>
            </div>
          )}

          <ExamReviewView result={result} />
        </div>
      )}

      {phase === 'in_progress' && currentQuestion && (
        <div className="flex flex-1 flex-col gap-3 pb-3 lg:flex-row lg:items-start">
          {/* Main column */}
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {/* Mobile palette toggle */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs lg:hidden">
              <button
                type="button"
                onClick={() => setPaletteOpen((o) => !o)}
                aria-expanded={paletteOpen}
                className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs font-black text-slate-800">
                  <ListChecks className="w-4 h-4 text-indigo-600" />
                  Danh sách câu hỏi • Đã làm {answeredCount}/{total}
                </span>
                {paletteOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>
              {paletteOpen && (
                <div className="border-t border-slate-100 p-3">
                  <QuestionPalette
                    questions={questions}
                    answers={answers}
                    currentIdx={currentIdx}
                    onJump={(idx) => {
                      setCurrentIdx(idx);
                      setPaletteOpen(false);
                      playSynthSound('click');
                    }}
                    gridClassName="grid-cols-6 sm:grid-cols-10"
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-emerald-500" /> Đã làm
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-slate-300 bg-slate-100" /> Chưa làm
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded border border-indigo-500 bg-white ring-2 ring-indigo-500" /> Đang xem
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Time-up / submit error banners */}
            {timeUp && (
              <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex-1">
                  <p>{submitting ? 'Đã hết giờ — đang nộp bài...' : 'Đã hết thời gian làm bài.'}</p>
                  {submitError && <p className="mt-1 text-rose-600">{submitError}</p>}
                </div>
                {!submitting && (
                  <button
                    type="button"
                    onClick={() => void submitNow(true)}
                    className="min-h-[40px] rounded-xl bg-amber-600 px-3 text-xs font-black text-white hover:bg-amber-700 cursor-pointer"
                  >
                    Nộp bài ngay
                  </button>
                )}
              </div>
            )}

            {!timeUp && submitError && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-700">
                <span>{submitError}</span>
                <button
                  type="button"
                  onClick={() => void submitNow(false)}
                  className="min-h-[40px] shrink-0 rounded-xl bg-rose-600 px-3 text-xs font-black text-white hover:bg-rose-700 cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* Question card */}
            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-black text-indigo-700">
                  Câu {currentIdx + 1} / {total}
                </span>
                <span className="text-[11px] font-bold text-slate-500">
                  Đã làm {answeredCount}/{total} câu
                </span>
              </div>

              <h2 className="mb-4 whitespace-pre-wrap text-base font-black leading-relaxed text-slate-900 sm:text-lg">
                {currentQuestion.prompt}
              </h2>

              <div className="flex flex-col gap-2.5">
                {currentQuestion.options.map((opt, idx) => {
                  const selected = (answers[currentQuestion.id] ?? null) === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelect(currentQuestion.id, idx)}
                      disabled={timeUp || submitting}
                      aria-pressed={selected}
                      className={`flex min-h-[52px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-3 text-left text-sm font-bold transition-all cursor-pointer active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${
                        selected
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                          selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {OPTION_LABELS[idx] || idx + 1}
                      </span>
                      <span className="flex-1 whitespace-pre-wrap">{opt}</span>
                      {selected && <CheckCircle2 className="h-5 w-5 shrink-0 text-indigo-600" />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 min-h-[20px]">
                {savingIds[currentQuestion.id] && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang lưu đáp án...
                  </span>
                )}
                {saveErrors[currentQuestion.id] && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700">
                    <span className="inline-flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {saveErrors[currentQuestion.id]}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRetrySave(currentQuestion.id)}
                      className="min-h-[36px] shrink-0 rounded-lg bg-rose-600 px-2.5 text-[11px] font-black text-white cursor-pointer"
                    >
                      Thử lại
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Prev / Next / Submit */}
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                disabled={currentIdx === 0}
                className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white px-5 text-sm font-black text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" /> Câu trước
              </button>

              {currentIdx < total - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(total - 1, i + 1))}
                  className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 px-6 text-sm font-black text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Câu tiếp <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSubmitError(null);
                    setSubmitOpen(true);
                  }}
                  disabled={submitting || timeUp}
                  className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-6 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-4 w-4" /> Nộp bài
                </button>
              )}
            </div>
          </div>

          {/* Desktop palette sidebar */}
          <aside className="hidden w-64 shrink-0 flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs lg:sticky lg:top-2 lg:flex">
            <div className="flex items-center gap-2 text-xs font-black text-slate-800">
              <ListChecks className="h-4 w-4 text-indigo-600" />
              Danh sách câu hỏi
            </div>
            <p className="text-[11px] font-bold text-slate-500">
              Đã làm {answeredCount}/{total} câu
            </p>
            <QuestionPalette
              questions={questions}
              answers={answers}
              currentIdx={currentIdx}
              onJump={(idx) => {
                setCurrentIdx(idx);
                playSynthSound('click');
              }}
            />
            <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-bold text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-500" /> Đã làm
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded border border-slate-300 bg-slate-100" /> Chưa làm
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubmitError(null);
                setSubmitOpen(true);
              }}
              disabled={submitting || timeUp}
              className="mt-1 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-4 w-4" /> Nộp bài
            </button>
          </aside>
        </div>
      )}

      {/* Submit confirm modal */}
      {submitOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-slate-100 bg-white p-5 shadow-2xl">
            <h3 className="text-base font-black text-slate-900">Nộp bài ôn thi?</h3>
            <p className="mt-1 text-xs text-slate-500">
              Sau khi nộp, hệ thống sẽ tổng kết điểm và em không thể sửa đáp án nữa.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-emerald-700">Đã làm</span>
                <span className="text-xl font-black text-emerald-700">{answeredCount}</span>
              </div>
              <div className={`rounded-2xl border p-3 ${unansweredCount > 0 ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}>
                <span className={`block text-[10px] font-bold uppercase ${unansweredCount > 0 ? 'text-amber-700' : 'text-slate-500'}`}>Chưa làm</span>
                <span className={`text-xl font-black ${unansweredCount > 0 ? 'text-amber-700' : 'text-slate-600'}`}>{unansweredCount}</span>
              </div>
            </div>

            {unansweredCount > 0 && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                Em còn {unansweredCount} câu chưa làm. Những câu bỏ trống sẽ được tính là chưa đúng.
              </p>
            )}

            {submitError && (
              <p className="mt-3 flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {submitError}
              </p>
            )}

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void submitNow(false)}
                disabled={submitting}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>{submitting ? 'Đang nộp bài...' : 'Nộp bài & xem tổng kết'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSubmitOpen(false)}
                disabled={submitting}
                className="min-h-[48px] w-full rounded-2xl border-2 border-slate-200 bg-white text-sm font-black text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Làm tiếp
              </button>
            </div>
          </div>
        </div>
      )}
    </PlayModeShell>
  );
};

export default ExamTakePage;
