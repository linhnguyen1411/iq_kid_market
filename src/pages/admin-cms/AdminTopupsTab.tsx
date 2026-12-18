import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search, RefreshCw, CheckCircle2, XCircle, Clock, AlertTriangle,
  ChevronLeft, ChevronRight, Wallet, Ban, X,
} from 'lucide-react';
import { api } from '../../services/api';
import { AdminTopupListResponse, TopupOrder } from '../../types';

const PAGE_SIZE = 8;

const STATUS_TABS: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ duyệt' },
  { key: 'COMPLETED', label: 'Đã duyệt' },
  { key: 'REJECTED', label: 'Từ chối' },
  { key: 'CANCELLED', label: 'Đã hủy' },
  { key: 'EXPIRED', label: 'Hết hạn' },
];

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Chờ quản trị viên duyệt', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  COMPLETED: { label: 'Đã duyệt & cộng ví', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Bị từ chối', className: 'bg-rose-50 text-rose-800 border-rose-200' },
  CANCELLED: { label: 'Đã hủy', className: 'bg-slate-100 text-slate-600 border-slate-200' },
  EXPIRED: { label: 'Hết hạn', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const EVENT_LABEL: Record<string, string> = {
  CREATED: 'Tạo đơn',
  APPROVED: 'Duyệt & cộng ví',
  REJECTED: 'Từ chối',
  CANCELLED: 'Hủy đơn',
  EXPIRED: 'Hết hạn',
};

function formatVnd(value: number): string {
  return Number(value || 0).toLocaleString('vi-VN');
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `approve-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_BADGE[status] || { label: status, className: 'bg-slate-100 text-slate-600 border-slate-200' };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap ${meta.className}`}>
      {status === 'COMPLETED' ? <CheckCircle2 className="w-3.5 h-3.5" /> :
        status === 'REJECTED' ? <XCircle className="w-3.5 h-3.5" /> :
        status === 'PENDING' ? <Clock className="w-3.5 h-3.5" /> :
        <Ban className="w-3.5 h-3.5" />}
      {meta.label}
    </span>
  );
}

export const AdminTopupsTab: React.FC = () => {
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<AdminTopupListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [approveOrder, setApproveOrder] = useState<TopupOrder | null>(null);
  const [approveNote, setApproveNote] = useState('');
  const [approveIdemKey, setApproveIdemKey] = useState('');
  const [approveError, setApproveError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);

  const [rejectOrder, setRejectOrder] = useState<TopupOrder | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchTerm(searchInput.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.admin.listTopups({
        status: statusFilter,
        search: searchTerm,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setData(res);
      const totalPages = Math.max(1, Math.ceil((res.total || 0) / PAGE_SIZE));
      if (page > 0 && page >= totalPages) {
        setPage(totalPages - 1);
      }
    } catch (err: any) {
      setError(err?.message || 'Không tải được danh sách đơn nạp ví.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchTerm, page]);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  const counts = data?.counts;
  const total = data?.total || 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const fromIndex = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const toIndex = Math.min(total, (page + 1) * PAGE_SIZE);

  const openApprove = (order: TopupOrder) => {
    setApproveOrder(order);
    setApproveNote('');
    setApproveError(null);
    setApproveIdemKey(makeIdempotencyKey());
  };

  const openReject = (order: TopupOrder) => {
    setRejectOrder(order);
    setRejectReason('');
    setRejectError(null);
  };

  const submitApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveOrder) return;
    setApproving(true);
    setApproveError(null);
    try {
      const res = await api.admin.approveTopup(
        approveOrder.tx_id,
        approveNote.trim() || undefined,
        approveIdemKey || makeIdempotencyKey(),
      );
      setNotice({
        type: 'ok',
        text: `${res.message || 'Đã duyệt đơn nạp ví.'} Người nhận: ${approveOrder.user_name || approveOrder.user_id} (+${res.starsCredited} Sao IQ${
          res.bonusCredited ? `, gồm ${res.bonusCredited} thưởng` : ''
        }).`,
      });
      setApproveOrder(null);
      setReloadTick((t) => t + 1);
    } catch (err: any) {
      setApproveError(err?.message || 'Không duyệt được đơn nạp ví.');
    } finally {
      setApproving(false);
    }
  };

  const submitReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectOrder) return;
    const cleanReason = rejectReason.trim();
    if (cleanReason.length < 2) {
      setRejectError('Vui lòng nhập lý do từ chối (ít nhất 2 ký tự).');
      return;
    }
    setRejecting(true);
    setRejectError(null);
    try {
      const res = await api.admin.rejectTopup(rejectOrder.tx_id, cleanReason);
      setNotice({ type: 'ok', text: res.message || 'Đã từ chối đơn nạp tiền.' });
      setRejectOrder(null);
      setReloadTick((t) => t + 1);
    } catch (err: any) {
      setRejectError(err?.message || 'Không từ chối được đơn nạp ví.');
    } finally {
      setRejecting(false);
    }
  };

  const statusTabs = useMemo(() => STATUS_TABS, []);

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-800 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-amber-500" />
            Duyệt nạp ví thủ công
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
            Phụ huynh tạo đơn nạp và chuyển khoản theo mã đơn. Quản trị viên đối soát giao dịch thực tế rồi
            duyệt cộng Sao IQ (đúng một lần) hoặc từ chối kèm lý do. Mọi thao tác được ghi nhật ký.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadTick((t) => t + 1)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-bold flex flex-wrap items-start justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span className="break-words min-w-0">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Đóng thông báo"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl hover:bg-black/5 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {data && !data.bank_configured && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
          <p className="leading-relaxed">
            Chưa cấu hình tài khoản nhận tiền chính thức (biến môi trường ngân hàng). Phụ huynh sẽ chưa thể tạo
            đơn nạp mới cho đến khi quản trị viên cấu hình xong.
          </p>
        </div>
      )}

      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Lọc theo trạng thái đơn nạp">
          {statusTabs.map((tabItem) => {
            const active = statusFilter === tabItem.key;
            const count = tabItem.key === 'all' ? counts?.all : counts?.[tabItem.key];
            return (
              <button
                key={tabItem.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => { setStatusFilter(tabItem.key); setPage(0); }}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border text-xs font-extrabold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-transparent shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-700'
                }`}
              >
                <span>{tabItem.label}</span>
                {typeof count === 'number' && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm mã đơn, nội dung chuyển khoản, tên hoặc username..."
            aria-label="Tìm đơn nạp ví"
            className="w-full min-h-[48px] pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-sm outline-none focus:border-indigo-400 focus:bg-white"
          />
        </div>
      </div>

      {loading && !data && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center text-sm font-bold text-slate-500">
          Đang tải danh sách đơn nạp ví...
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-800 flex flex-wrap items-center justify-between gap-3">
          <span className="break-words min-w-0">{error}</span>
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs font-extrabold hover:bg-rose-700 transition-colors"
          >
            Thử lại
          </button>
        </div>
      )}

      {data && !error && data.items.length === 0 && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center">
          <p className="text-sm font-bold text-slate-600">Không có đơn nạp nào phù hợp.</p>
          <p className="mt-1 text-xs text-slate-500">Thử đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.</p>
        </div>
      )}

      {data && !error && data.items.length > 0 && (
        <>
          <ul className="space-y-3">
            {data.items.map((order) => (
              <li key={order.tx_id} className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Mã đơn</p>
                    <p className="font-mono text-xs sm:text-sm font-extrabold text-slate-800 break-all">
                      {order.order_code || order.tx_id}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={order.status} />
                    <span className="text-[11px] text-slate-500">{formatDateTime(order.created_at)}</span>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 min-w-0">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Người nhận</p>
                    <p className="font-black text-slate-800 break-words">{order.user_name || order.user_id}</p>
                    <p className="text-[11px] text-slate-500 font-mono break-all">
                      @{order.user_username || '—'}{order.user_role ? ` · ${order.user_role}` : ''}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 min-w-0">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Số tiền</p>
                    <p className="font-black text-slate-800">{formatVnd(order.cash_amount)}đ</p>
                    <p className="text-[11px] text-slate-500">Nạp thủ công</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 min-w-0">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Sao IQ sẽ cộng</p>
                    <p className="font-black text-amber-700">{order.total_stars} Sao IQ</p>
                    <p className="text-[11px] text-slate-500">
                      {order.iq_star_amount} gốc + {order.bonus_amount} thưởng
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 min-w-0">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Người tạo đơn</p>
                    <p className="font-bold text-slate-800 break-words">{order.created_by_name || '—'}</p>
                    <p className="text-[11px] text-slate-500">{order.created_by || ''}</p>
                  </div>
                </div>

                {(order.transfer_content || order.payment_reference) && (
                  <p className="mt-3 text-xs text-slate-600 break-all">
                    Nội dung chuyển khoản:{' '}
                    <span className="font-mono font-extrabold text-slate-900">
                      {order.transfer_content || order.payment_reference}
                    </span>
                  </p>
                )}

                {(order.reviewed_by_name || order.review_note || order.completed_at) && (
                  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 space-y-0.5">
                    {order.reviewed_by_name && (
                      <p className="break-words">
                        <strong>Xử lý bởi:</strong> {order.reviewed_by_name}
                        {order.reviewed_at ? ` · ${formatDateTime(order.reviewed_at)}` : ''}
                      </p>
                    )}
                    {order.completed_at && (
                      <p><strong>Hoàn tất:</strong> {formatDateTime(order.completed_at)}</p>
                    )}
                    {order.review_note && (
                      <p className="break-words"><strong>Ghi chú:</strong> {order.review_note}</p>
                    )}
                  </div>
                )}

                {order.events && order.events.length > 0 && (
                  <ol className="mt-3 space-y-1">
                    {order.events.map((ev) => (
                      <li key={ev.id} className="flex flex-wrap items-start gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="font-extrabold text-slate-700">{EVENT_LABEL[ev.action] || ev.action}</span>
                        {ev.actor_name && <span>· {ev.actor_name}</span>}
                        {ev.note && <span className="break-words">· {ev.note}</span>}
                        <span className="text-slate-400">· {formatDateTime(ev.created_at)}</span>
                      </li>
                    ))}
                  </ol>
                )}

                {order.status === 'PENDING' && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => openApprove(order)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-700 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Duyệt &amp; cộng ví</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openReject(order)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-rose-200 bg-white text-rose-700 text-xs font-extrabold hover:bg-rose-50 transition-colors"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Từ chối</span>
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600 font-bold">
              Hiển thị {fromIndex}–{toIndex} / {total} đơn
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page <= 0 || loading}
                className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Trước</span>
              </button>
              <span className="text-xs font-black text-slate-700">
                {page + 1}/{pageCount}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={page + 1 >= pageCount || loading}
                className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors disabled:opacity-40"
              >
                <span>Sau</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      )}

      {approveOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="approve-topup-title">
          <form onSubmit={submitApprove} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-5 sm:p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3 id="approve-topup-title" className="text-base sm:text-lg font-black text-slate-800 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                Xác nhận duyệt &amp; cộng ví
              </h3>
              <button
                type="button"
                onClick={() => { if (!approving) setApproveOrder(null); }}
                aria-label="Đóng hộp thoại duyệt"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 text-xs sm:text-sm text-emerald-900 space-y-1">
              <p>
                Cộng <strong>{approveOrder.total_stars} Sao IQ</strong> ({approveOrder.iq_star_amount} gốc + {approveOrder.bonus_amount} thưởng)
                vào ví <strong>{approveOrder.user_name || approveOrder.user_id}</strong>
                {approveOrder.user_username ? <span className="font-mono"> (@{approveOrder.user_username})</span> : null}.
              </p>
              <p className="break-all">
                Đơn: <span className="font-mono font-bold">{approveOrder.order_code || approveOrder.tx_id}</span>
              </p>
              <p>
                Số tiền đã nhận: <strong>{formatVnd(approveOrder.cash_amount)}đ</strong>
              </p>
            </div>

            <label htmlFor="approve-note" className="mt-4 block text-xs font-bold text-slate-600">
              Ghi chú đối soát (tuỳ chọn)
            </label>
            <textarea
              id="approve-note"
              value={approveNote}
              onChange={(e) => setApproveNote(e.target.value)}
              rows={3}
              maxLength={255}
              placeholder="VD: Đã đối soát sao kê ngân hàng lúc 10:30..."
              disabled={approving}
              className="mt-1.5 w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white disabled:opacity-60"
            />

            {approveError && (
              <div role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-rose-800">
                {approveError}
              </div>
            )}

            <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
              Sau khi duyệt, ví được cộng đúng một lần và đơn chuyển sang trạng thái Đã duyệt. Không thể hoàn tác
              bằng cách duyệt/từ chối lại.
            </p>

            <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => { if (!approving) setApproveOrder(null); }}
                disabled={approving}
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={approving}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-extrabold hover:bg-emerald-700 transition-colors disabled:opacity-50"
              >
                {approving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>{approving ? 'Đang cộng ví...' : 'Duyệt & cộng ví'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {rejectOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="reject-topup-title">
          <form onSubmit={submitReject} className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-5 sm:p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <h3 id="reject-topup-title" className="text-base sm:text-lg font-black text-slate-800 flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                Từ chối đơn nạp ví
              </h3>
              <button
                type="button"
                onClick={() => { if (!rejecting) setRejectOrder(null); }}
                aria-label="Đóng hộp thoại từ chối"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-rose-100 bg-rose-50/60 p-4 text-xs sm:text-sm text-rose-900 space-y-1">
              <p>
                Từ chối đơn của <strong>{rejectOrder.user_name || rejectOrder.user_id}</strong>
                {rejectOrder.user_username ? <span className="font-mono"> (@{rejectOrder.user_username})</span> : null},
                số tiền <strong>{formatVnd(rejectOrder.cash_amount)}đ</strong>. Ví sẽ không được cộng.
              </p>
              <p className="break-all">
                Đơn: <span className="font-mono font-bold">{rejectOrder.order_code || rejectOrder.tx_id}</span>
              </p>
            </div>

            <label htmlFor="reject-reason" className="mt-4 block text-xs font-bold text-slate-600">
              Lý do từ chối <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              maxLength={255}
              required
              placeholder="VD: Chưa nhận được chuyển khoản / Sai nội dung chuyển khoản..."
              disabled={rejecting}
              className="mt-1.5 w-full rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white disabled:opacity-60"
            />

            {rejectError && (
              <div role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-rose-800">
                {rejectError}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => { if (!rejecting) setRejectOrder(null); }}
                disabled={rejecting}
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={rejecting}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-rose-600 text-white text-sm font-extrabold hover:bg-rose-700 transition-colors disabled:opacity-50"
              >
                {rejecting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                <span>{rejecting ? 'Đang từ chối...' : 'Từ chối đơn'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AdminTopupsTab;
