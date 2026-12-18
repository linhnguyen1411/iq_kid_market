import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Star, ArrowLeft, ShieldCheck, Wallet as WalletIcon, Clock,
  CheckCircle2, XCircle, AlertTriangle, RefreshCw, QrCode, Ban, Copy, Check,
} from 'lucide-react';
import { SeoHead } from '../components/common/SeoHead';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { paths } from '../routes/paths';
import { TopupOrder, TopupTier, WalletOverview, WalletTransaction } from '../types';

const ORDER_STATUS_META: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Chờ quản trị viên duyệt', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  COMPLETED: { label: 'Đã duyệt & cộng ví', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Bị từ chối', className: 'bg-rose-50 text-rose-800 border-rose-200' },
  CANCELLED: { label: 'Đã hủy', className: 'bg-slate-100 text-slate-600 border-slate-200' },
  EXPIRED: { label: 'Hết hạn', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const EVENT_ACTION_LABEL: Record<string, string> = {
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
  return `topup-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function orderStatusBadge(status: string) {
  const meta = ORDER_STATUS_META[status] || { label: status, className: 'bg-slate-100 text-slate-600 border-slate-200' };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${meta.className}`}>
      {status === 'COMPLETED' ? <CheckCircle2 className="w-3.5 h-3.5" /> :
        status === 'REJECTED' ? <XCircle className="w-3.5 h-3.5" /> :
        status === 'PENDING' ? <Clock className="w-3.5 h-3.5" /> :
        <Ban className="w-3.5 h-3.5" />}
      {meta.label}
    </span>
  );
}

const CopyValueButton: React.FC<{ value: string; label: string }> = ({ value, label }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Sao chép ${label}`}
      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors shrink-0"
    >
      {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
      <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
    </button>
  );
};

const PaymentInstructions: React.FC<{ order: TopupOrder }> = ({ order }) => {
  if (order.status !== 'PENDING') return null;
  const hasPaymentInfo = Boolean(order.qr_url && order.bank_account && order.account_holder);
  return (
    <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
      <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-700">
        <QrCode className="w-4 h-4" />
        <span>Hướng dẫn chuyển khoản</span>
      </div>
      {hasPaymentInfo ? (
        <div className="mt-3 flex flex-col sm:flex-row gap-4">
          <img
            src={order.qr_url}
            alt={`Mã VietQR cho đơn ${order.order_code}`}
            className="w-44 h-44 sm:w-48 sm:h-48 object-contain rounded-2xl border border-slate-200 bg-white p-2 mx-auto sm:mx-0 shrink-0"
            loading="lazy"
          />
          <div className="flex-1 min-w-0 space-y-2 text-xs sm:text-sm">
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Ngân hàng</p>
              <p className="font-extrabold text-slate-800 break-words">{order.bank_name || '—'}</p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Chủ tài khoản</p>
              <p className="font-extrabold text-slate-800 break-words">{order.account_holder}</p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Số tài khoản</p>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="font-mono font-extrabold text-slate-900 break-all">{order.bank_account}</span>
                <CopyValueButton value={order.bank_account} label="số tài khoản" />
              </div>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Số tiền</p>
              <p className="font-black text-indigo-700">{formatVnd(order.cash_amount)}đ</p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase text-slate-500">Nội dung chuyển khoản</p>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className="font-mono font-extrabold text-slate-900 break-all">
                  {order.transfer_content || order.payment_reference}
                </span>
                <CopyValueButton
                  value={order.transfer_content || order.payment_reference || ''}
                  label="nội dung chuyển khoản"
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-xs sm:text-sm text-indigo-900 leading-relaxed">
          Hệ thống chưa có thông tin tài khoản nhận tiền chính thức để hiển thị. Vui lòng không chuyển khoản
          cho đến khi quản trị viên cấu hình và xác nhận tài khoản nhận tiền.
        </p>
      )}
      <p className="mt-3 text-xs text-indigo-900/80 leading-relaxed">
        Vui lòng chuyển đúng số tiền và đúng nội dung chuyển khoản. Sau khi nhận được tiền, quản trị viên
        sẽ đối soát và duyệt cộng <strong>{order.total_stars} Sao IQ</strong> vào ví. Đơn chỉ được cộng ví một lần.
      </p>
    </div>
  );
};

const TransactionList: React.FC<{ transactions: WalletTransaction[] }> = ({ transactions }) => {
  if (!transactions.length) {
    return <p className="text-xs text-slate-500 italic">Chưa có giao dịch nào.</p>;
  }
  return (
    <ul className="space-y-2">
      {transactions.map((t) => (
        <li key={t.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-800 break-words">{t.detail || t.type}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(t.date || t.created_at)}</p>
          </div>
          <span className={`shrink-0 text-xs font-black ${t.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
            {t.amount > 0 ? '+' : ''}{formatVnd(t.amount)} Sao IQ
          </span>
        </li>
      ))}
    </ul>
  );
};

const EventTimeline: React.FC<{ order: TopupOrder }> = ({ order }) => {
  const events = order.events || [];
  if (!events.length) return null;
  return (
    <ol className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
      {events.map((ev) => (
        <li key={ev.id} className="flex flex-wrap items-start gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
          <span className="font-extrabold text-slate-700">{EVENT_ACTION_LABEL[ev.action] || ev.action}</span>
          {ev.actor_name && <span>· {ev.actor_name}</span>}
          {ev.note && <span className="break-words">· {ev.note}</span>}
          <span className="text-slate-400">· {formatDateTime(ev.created_at)}</span>
        </li>
      ))}
    </ol>
  );
};

const FreePhaseCard: React.FC = () => (
  <div className="max-w-2xl mx-auto text-left">
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 sm:p-8 text-center">
      <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 mb-4">
        <Star className="w-8 h-8 text-amber-500 fill-amber-400" />
      </div>

      <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">
        Giai đoạn học miễn phí đang bật
      </h1>

      <p className="mt-2 text-sm text-slate-600 leading-relaxed">
        Tất cả trò chơi, màn chơi và bài học lập trình đang được mở miễn phí. Bạn không cần nạp tiền hay mua bằng Sao để học.
      </p>

      <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 text-left text-xs text-emerald-900 leading-relaxed">
        <div className="flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-bold">Không có giao dịch thanh toán nào được thực hiện trong giai đoạn này.</p>
            <p className="mt-1">
              Tính năng ví Sao IQ, nạp tiền và mở khóa bằng Sao tạm thời được tắt. Khi có nhu cầu ủng hộ
              hoặc mở khóa nội dung trả phí trong tương lai, phụ huynh sẽ được thông báo và xác nhận rõ ràng
              trước khi bất kỳ giao dịch nào diễn ra.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
        <Link
          to={paths.marketplace}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-sm font-extrabold shadow-md hover:opacity-95 transition-opacity"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về kho game miễn phí</span>
        </Link>
        <Link
          to={paths.home}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-2xl border border-slate-200 bg-white text-slate-700 text-sm font-bold hover:bg-slate-50 transition-colors"
        >
          <span>Về trang chủ</span>
        </Link>
      </div>
    </div>
  </div>
);

const StudentWalletView: React.FC = () => {
  const { user, wallet, refreshSession } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshSession();
    } finally {
      setRefreshing(false);
    }
  }, [refreshSession]);

  useEffect(() => {
    void refresh();
    // Chỉ làm mới một lần khi mở trang ví
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const transactions = wallet?.transactions || [];

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-7 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-amber-600">Ví Sao IQ của em</p>
            <h1 className="mt-1 text-xl sm:text-2xl font-black text-slate-800">
              Xin chào {user?.name || 'bạn nhỏ'}!
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="mt-5 flex items-center gap-4 rounded-2xl border border-amber-100 bg-amber-50/70 p-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
            <WalletIcon className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">Số dư hiện tại</p>
            <p className="text-2xl sm:text-3xl font-black text-amber-900 break-words">
              {(wallet?.balance || 0).toLocaleString('vi-VN')} <span className="text-sm font-extrabold">Sao IQ</span>
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs sm:text-sm text-indigo-900 leading-relaxed flex items-start gap-2">
          <ShieldCheck className="w-5 h-5 shrink-0 text-indigo-600 mt-0.5" />
          <p>
            Số dư ví của em do phụ huynh quản lý. Để nạp thêm Sao IQ, hãy nhờ bố mẹ đăng nhập tài khoản
            phụ huynh để tạo yêu cầu nạp; quản trị viên sẽ duyệt và cộng ví sau khi đối soát. Em không tự
            nạp tiền hoặc tự cộng số dư.
          </p>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs">
        <h2 className="text-sm sm:text-base font-black text-slate-800 flex items-center gap-2">
          <Clock className="w-4 h-4 text-indigo-600" />
          Lịch sử giao dịch
        </h2>
        <div className="mt-3">
          <TransactionList transactions={transactions} />
        </div>
      </div>
    </div>
  );
};

const ParentWalletView: React.FC = () => {
  const { authToken, user, refreshSession } = useAuth();

  const [overview, setOverview] = useState<WalletOverview | null>(null);
  const [orders, setOrders] = useState<TopupOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [selectedAmount, setSelectedAmount] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [cancelConfirmId, setCancelConfirmId] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const loadData = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [ov, list] = await Promise.all([
        api.wallet.getWalletOverview(),
        api.wallet.listTopupOrders(),
      ]);
      setOverview(ov);
      setOrders(list.orders || []);
    } catch (err: any) {
      setLoadError(err?.message || 'Không tải được thông tin ví gia đình.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadData();
  }, [loadData, reloadTick]);

  const familyWallets = overview?.wallets || [];
  const tiers: TopupTier[] = overview?.tiers || [];

  const targetId = useMemo(() => {
    if (selectedTargetId && familyWallets.some((w) => w.user_id === selectedTargetId)) {
      return selectedTargetId;
    }
    return familyWallets.find((w) => w.is_child)?.user_id || familyWallets[0]?.user_id || '';
  }, [selectedTargetId, familyWallets]);

  const activeAmount = useMemo(() => {
    if (selectedAmount !== null && tiers.some((t) => t.amount === selectedAmount)) {
      return selectedAmount;
    }
    return tiers.find((t) => t.amount === 50000)?.amount ?? tiers[0]?.amount ?? 50000;
  }, [selectedAmount, tiers]);

  const activeTier = tiers.find((t) => t.amount === activeAmount) || null;
  const bankConfigured = Boolean(overview?.bank_configured);
  const createdOrder = useMemo(
    () => orders.find((o) => o.tx_id === createdOrderId) || null,
    [orders, createdOrderId],
  );

  const walletNameById = useMemo(() => {
    const map: Record<string, string> = {};
    familyWallets.forEach((w) => { map[w.user_id] = w.name; });
    return map;
  }, [familyWallets]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!bankConfigured) {
      setCreateError(overview?.bank_missing_message || 'Chưa cấu hình tài khoản nhận tiền chính thức.');
      return;
    }
    if (!targetId) {
      setCreateError('Vui lòng chọn ví nhận nạp tiền.');
      return;
    }
    setCreating(true);
    try {
      const order = await api.wallet.createTopupOrder({ userId: targetId, amount: activeAmount }, makeIdempotencyKey());
      setOrders((prev) => [order, ...prev.filter((o) => o.tx_id !== order.tx_id)]);
      setCreatedOrderId(order.tx_id);
      void refreshSession();
    } catch (err: any) {
      setCreateError(err?.message || 'Không tạo được yêu cầu nạp tiền.');
    } finally {
      setCreating(false);
    }
  };

  const handleCancel = async (txId: string) => {
    setCancelError(null);
    setCancelingId(txId);
    try {
      const res = await api.wallet.cancelTopupOrder(txId);
      setOrders((prev) => prev.map((o) => (o.tx_id === txId ? res.order : o)));
      setCancelConfirmId(null);
    } catch (err: any) {
      setCancelError(err?.message || 'Không hủy được đơn nạp tiền.');
    } finally {
      setCancelingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-7 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-amber-600">Ví gia đình</p>
            <h1 className="mt-1 text-xl sm:text-2xl font-black text-slate-800">
              Ví Sao IQ & Nạp tiền thủ công
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              Phụ huynh tạo đơn nạp cho ví của mình hoặc hồ sơ con, chuyển khoản theo mã đơn duy nhất.
              Quản trị viên đối soát rồi duyệt cộng Sao IQ vào ví. Trẻ không thể tự xác nhận đã chuyển tiền
              hoặc tự cộng số dư.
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
      </div>

      {loadError && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-800 flex flex-wrap items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs font-extrabold hover:bg-rose-700 transition-colors"
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && !overview && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center text-sm font-bold text-slate-500">
          Đang tải thông tin ví gia đình...
        </div>
      )}

      {overview && !bankConfigured && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-extrabold">Chưa thể tạo đơn nạp tiền</p>
            <p className="mt-1 leading-relaxed">
              {overview.bank_missing_message || 'Chưa cấu hình tài khoản nhận tiền chính thức.'}
              {' '}Vui lòng chờ quản trị viên cấu hình tài khoản nhận tiền chính thức trước khi tạo đơn.
              Hệ thống không hiển thị thông tin ngân hàng khi chưa được xác nhận.
            </p>
          </div>
        </div>
      )}

      {overview && (
        <>
          <section aria-label="Ví thành viên gia đình" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {familyWallets.map((w) => (
              <div key={w.user_id} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      {w.is_child ? 'Hồ sơ con' : 'Phụ huynh'}
                    </p>
                    <h2 className="text-base font-black text-slate-800 break-words">{w.name}</h2>
                    <p className="text-xs text-slate-500 font-mono break-all">@{w.username}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] font-bold uppercase text-slate-400">Số dư</p>
                    <p className="text-xl sm:text-2xl font-black text-amber-700">
                      {w.balance.toLocaleString('vi-VN')}
                      <span className="text-xs font-extrabold text-amber-600 ml-1">Sao IQ</span>
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">Giao dịch gần đây</p>
                  <TransactionList transactions={w.transactions || []} />
                </div>
              </div>
            ))}
          </section>

          <section aria-label="Tạo đơn nạp tiền" className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs">
            <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-500 fill-amber-400" />
              Tạo yêu cầu nạp tiền
            </h2>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label htmlFor="topup-target" className="block text-xs font-bold text-slate-600">
                  Nạp cho ví
                </label>
                <select
                  id="topup-target"
                  value={targetId}
                  onChange={(e) => setSelectedTargetId(e.target.value)}
                  className="mt-1.5 w-full min-h-[48px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 outline-none focus:border-indigo-400"
                >
                  {familyWallets.map((w) => (
                    <option key={w.user_id} value={w.user_id}>
                      {w.is_child ? `${w.name} (hồ sơ con)` : `${w.name} (ví phụ huynh)`} — {w.balance.toLocaleString('vi-VN')} Sao IQ
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-600">Chọn mệnh giá</p>
                <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {tiers.map((tier) => {
                    const active = tier.amount === activeAmount;
                    return (
                      <button
                        key={tier.amount}
                        type="button"
                        onClick={() => setSelectedAmount(tier.amount)}
                        aria-pressed={active}
                        className={`min-h-[76px] rounded-2xl border p-3 text-left transition-all ${
                          active
                            ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200'
                            : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50'
                        }`}
                      >
                        <span className="block text-sm font-black text-slate-800">{formatVnd(tier.amount)}đ</span>
                        <span className="block text-xs font-bold text-indigo-700 mt-0.5">
                          {tier.stars} Sao IQ{tier.bonus > 0 ? ` + ${tier.bonus} thưởng` : ''}
                        </span>
                        <span className="block text-[11px] text-slate-500 mt-0.5">Nhận {tier.total} Sao IQ</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeTier && (
                <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-xs sm:text-sm text-indigo-900">
                  Đơn nạp <strong>{formatVnd(activeTier.amount)}đ</strong> sẽ nhận{' '}
                  <strong>{activeTier.stars} Sao IQ</strong>
                  {activeTier.bonus > 0 && <> + <strong>{activeTier.bonus} Sao IQ thưởng</strong></>}
                  {' '}= <strong>{activeTier.total} Sao IQ</strong> sau khi quản trị viên duyệt.
                </div>
              )}

              {createError && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-rose-800">
                  {createError}
                </div>
              )}

              <button
                type="submit"
                disabled={creating || !bankConfigured || !targetId}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-sm font-extrabold shadow-md hover:opacity-95 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {creating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Star className="w-4 h-4 fill-current" />}
                <span>{creating ? 'Đang tạo đơn...' : 'Tạo yêu cầu nạp tiền'}</span>
              </button>
              {!bankConfigured && (
                <p className="text-xs text-slate-500">
                  Nút tạo đơn tạm khóa cho đến khi có tài khoản nhận tiền chính thức được cấu hình.
                </p>
              )}
            </form>
          </section>
        </>
      )}

      {createdOrder && createdOrder.status === 'PENDING' && (
        <section aria-label="Đơn vừa tạo" className="rounded-3xl border border-indigo-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-black text-slate-800">Đã tạo đơn nạp — chờ quản trị viên duyệt</h2>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Mã đơn: <span className="font-mono font-bold break-all">{createdOrder.order_code}</span>
          </p>
          <PaymentInstructions order={createdOrder} />
        </section>
      )}

      <section aria-label="Danh sách đơn nạp" className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs">
        <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
          <Clock className="w-5 h-5 text-indigo-600" />
          Đơn nạp của gia đình
        </h2>

        {cancelError && (
          <div role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-rose-800">
            {cancelError}
          </div>
        )}

        {orders.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Chưa có đơn nạp nào. Hãy tạo yêu cầu nạp tiền ở phía trên khi cần thêm Sao IQ.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {orders.map((order) => {
              const isPending = order.status === 'PENDING';
              const targetLabel = order.user_name || walletNameById[order.user_id] || order.user_username || order.user_id;
              const isBeingCanceled = cancelingId === order.tx_id;
              return (
                <li key={order.tx_id} className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Mã đơn</p>
                      <p className="font-mono text-xs sm:text-sm font-extrabold text-slate-800 break-all">
                        {order.order_code || order.tx_id}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 break-words">
                        Nạp cho <strong>{targetLabel}</strong>
                        {order.user_username ? <span className="font-mono"> (@{order.user_username})</span> : null}
                      </p>
                    </div>
                    <div className="shrink-0">{orderStatusBadge(order.status)}</div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-xl bg-white border border-slate-100 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Số tiền</p>
                      <p className="font-black text-slate-800">{formatVnd(order.cash_amount)}đ</p>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-100 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Sao IQ nhận</p>
                      <p className="font-black text-amber-700">{order.total_stars}</p>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-100 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Thưởng</p>
                      <p className="font-black text-emerald-700">+{order.bonus_amount}</p>
                    </div>
                    <div className="rounded-xl bg-white border border-slate-100 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Tạo lúc</p>
                      <p className="font-bold text-slate-700">{formatDateTime(order.created_at)}</p>
                    </div>
                  </div>

                  {(order.transfer_content || order.payment_reference) && isPending && (
                    <p className="mt-3 text-xs text-slate-600 break-all">
                      Nội dung chuyển khoản:{' '}
                      <span className="font-mono font-extrabold text-slate-900">
                        {order.transfer_content || order.payment_reference}
                      </span>
                    </p>
                  )}

                  {order.review_note && (
                    <p className="mt-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 break-words">
                      <strong>Ghi chú duyệt:</strong> {order.review_note}
                      {order.reviewed_by_name ? <span> · {order.reviewed_by_name}</span> : null}
                      {order.reviewed_at ? <span> · {formatDateTime(order.reviewed_at)}</span> : null}
                    </p>
                  )}

                  <PaymentInstructions order={order} />
                  <EventTimeline order={order} />

                  {isPending && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {cancelConfirmId === order.tx_id ? (
                        <>
                          <span className="text-xs font-bold text-slate-700">Hủy đơn này?</span>
                          <button
                            type="button"
                            onClick={() => void handleCancel(order.tx_id)}
                            disabled={isBeingCanceled}
                            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-rose-600 text-white text-xs font-extrabold hover:bg-rose-700 transition-colors disabled:opacity-50"
                          >
                            {isBeingCanceled ? 'Đang hủy...' : 'Xác nhận hủy'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelConfirmId(null)}
                            disabled={isBeingCanceled}
                            className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
                          >
                            Giữ đơn
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { setCancelError(null); setCancelConfirmId(order.tx_id); }}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-rose-200 bg-white text-rose-700 text-xs font-bold hover:bg-rose-50 transition-colors"
                        >
                          <Ban className="w-4 h-4" />
                          <span>Hủy đơn chờ duyệt</span>
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export const WalletPage: React.FC = () => {
  const { paymentsEnabled, user } = useAuth();

  return (
    <div className={paymentsEnabled ? 'max-w-5xl mx-auto text-left' : ''}>
      <SeoHead
        title="Ví Sao IQ"
        description={
          paymentsEnabled
            ? 'Quản lý ví Sao IQ gia đình và tạo yêu cầu nạp tiền thủ công do quản trị viên duyệt, cộng ví một lần.'
            : 'Trong giai đoạn học miễn phí, tính năng ví Sao IQ, nạp tiền và mua bằng Sao đang tạm tắt.'
        }
      />
      {!paymentsEnabled ? (
        <FreePhaseCard />
      ) : user?.role === 'parent' ? (
        <ParentWalletView />
      ) : (
        <StudentWalletView />
      )}
    </div>
  );
};

export default WalletPage;
