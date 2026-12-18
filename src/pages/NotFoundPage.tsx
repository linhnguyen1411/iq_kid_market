import React from 'react';
import { Link } from 'react-router-dom';
import { Home, Gamepad2, ArrowLeft } from 'lucide-react';
import { SeoHead } from '../components/common/SeoHead';
import { paths } from '../routes/paths';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="max-w-xl mx-auto my-8 md:my-16 bg-white rounded-3xl border border-slate-200/80 p-8 md:p-10 text-center shadow-xs">
      <SeoHead
        title="Không tìm thấy trang"
        description="Trang bạn tìm không tồn tại trên IQ Kids. Hãy quay về trang chủ hoặc khám phá kho game trí tuệ."
        noindex
      />
      <div className="text-6xl mb-3 select-none" aria-hidden="true">🧭</div>
      <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-indigo-500 mb-1">Lỗi 404</p>
      <h1 className="text-xl md:text-2xl font-black text-slate-800 mb-2">Ôi, trang này không tồn tại!</h1>
      <p className="text-sm text-slate-500 leading-relaxed mb-6">
        Có thể đường dẫn đã thay đổi hoặc bị nhập nhầm. Bé và phụ huynh hãy quay lại trang chủ hoặc vào kho game để tiếp tục học vui nhé.
      </p>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <Link
          to={paths.home}
          className="w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
        >
          <Home className="w-4 h-4" />
          <span>Về trang chủ</span>
        </Link>
        <Link
          to={paths.marketplace}
          className="w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold inline-flex items-center justify-center gap-2"
        >
          <Gamepad2 className="w-4 h-4" />
          <span>Kho game trí tuệ</span>
        </Link>
      </div>
      <Link
        to={paths.home}
        className="inline-flex items-center gap-1 text-xs font-bold text-slate-400 hover:text-indigo-600 mt-6 min-h-[44px]"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Quay lại</span>
      </Link>
    </div>
  );
};

export default NotFoundPage;
