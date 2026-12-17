import React, { useEffect, useState } from 'react';
import { ExternalLink, HeartHandshake } from 'lucide-react';
import { getPlacement, type PlacementItem, type PlacementResult } from '../services/satellite';

interface AffiliatePlacementProps {
  placement: string;
  page?: string;
  className?: string;
}

const DEFAULT_DISCLOSURE = 'Liên kết affiliate — IQ Kids có thể nhận hoa hồng khi phụ huynh mua qua liên kết đối tác. Nội dung không ảnh hưởng đến trải nghiệm học của trẻ.';

function priceText(item: PlacementItem): string | null {
  if (item.priceLabel) return item.priceLabel;
  if (item.price === null || item.price === undefined || item.price === '') return null;
  if (typeof item.price === 'number') {
    const currency = item.currency || 'VND';
    try {
      return new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
      }).format(item.price);
    } catch {
      return `${item.price.toLocaleString('vi-VN')} ${currency}`;
    }
  }
  return String(item.price);
}

function originalPriceText(item: PlacementItem): string | null {
  if (item.originalPrice === null || item.originalPrice === undefined || item.originalPrice === '') {
    return null;
  }
  if (typeof item.originalPrice === 'number') {
    const currency = item.currency || 'VND';
    try {
      return new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
      }).format(item.originalPrice);
    } catch {
      return `${item.originalPrice.toLocaleString('vi-VN')} ${currency}`;
    }
  }
  return String(item.originalPrice);
}

function ItemCard({ item, demo }: { item: PlacementItem; demo: boolean; key?: React.Key }) {
  const price = priceText(item);
  const originalPrice = originalPriceText(item);
  const body = (
    <>
      {item.imageUrl && (
        <div className="w-full aspect-[4/3] rounded-lg bg-slate-100 overflow-hidden mb-1">
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        </div>
      )}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-slate-800 line-clamp-2">{item.name}</div>
          {item.provider && (
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">{item.provider}</div>
          )}
        </div>
        {demo ? (
          <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-black uppercase tracking-wide text-amber-700">
            Demo
          </span>
        ) : (
          <ExternalLink className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
        )}
      </div>
      <div className="flex items-center justify-between gap-2 pt-2 mt-auto border-t border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-mono font-bold text-indigo-600">
            {price || 'Xem giá tại đối tác'}
          </span>
          {originalPrice && originalPrice !== price && (
            <span className="text-[10px] text-slate-400 line-through truncate">{originalPrice}</span>
          )}
        </div>
        {typeof item.discountPercent === 'number' && item.discountPercent > 0 && (
          <span className="shrink-0 text-[10px] font-black text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">
            -{item.discountPercent}%
          </span>
        )}
      </div>
    </>
  );

  const cardClass =
    'rounded-xl border border-slate-200/80 bg-white p-3 flex flex-col gap-1.5 min-h-[96px]';

  if (demo || !item.href) {
    return (
      <div className={cardClass} data-demo-item="true">
        {body}
      </div>
    );
  }

  return (
    <a
      href={item.href}
      target="_blank"
      rel="sponsored nofollow noopener noreferrer"
      className={`${cardClass} hover:border-indigo-300 hover:shadow-xs transition`}
      data-affiliate-link="true"
      data-cart-id={item.cartId}
      data-product-id={item.productId}
    >
      {body}
    </a>
  );
}

export const AffiliatePlacement: React.FC<AffiliatePlacementProps> = ({
  placement,
  page = '',
  className = '',
}) => {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<PlacementResult | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPlacement(placement, page)
      .then((res) => {
        if (active) {
          setResult(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setResult(null);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [placement, page]);

  const state = loading ? 'loading' : result?.state || 'not_connected';

  // Hide when not connected, disabled, empty or still loading to keep the child flow clean.
  if (state !== 'connected' && state !== 'demo') return null;
  if (!result || !result.items || result.items.length === 0) return null;

  const disclosure = result.disclosure || DEFAULT_DISCLOSURE;

  return (
    <section
      data-affiliate-placement={placement}
      data-state={state}
      aria-label="Gợi ý sản phẩm dành cho phụ huynh"
      className={`w-full ${className}`}
    >
      <div
        className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
          state === 'demo'
            ? 'border-amber-200 bg-amber-50/60'
            : 'border-slate-200/80 bg-white'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-4 h-4 text-indigo-500" aria-hidden="true" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
              Gợi ý cho phụ huynh
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border ${
                state === 'demo'
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700'
              }`}
            >
              {state === 'demo' ? 'Dữ liệu demo' : 'Liên kết affiliate'}
            </span>
          </div>
          <span className="text-[10px] text-slate-400">
            Dành cho phụ huynh · không nhắm mục tiêu vào trẻ em
          </span>
        </div>

        {state === 'demo' && (
          <p className="text-[11px] font-semibold text-amber-700">
            Đây là dữ liệu demo để minh họa, không phải ưu đãi thật và không thể bấm mua.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {result.items.map((item) => (
            <ItemCard
              key={`${item.cartId}::${item.productId}`}
              item={item}
              demo={state === 'demo' || Boolean(item.demo)}
            />
          ))}
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-100 pt-2.5">
          {disclosure}
        </p>
      </div>
    </section>
  );
};
