import React from 'react';
import { Link } from 'react-router-dom';
import { Brain, Heart, Phone, ExternalLink, ShieldCheck } from 'lucide-react';
import { paths } from '../routes/paths';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-slate-900 text-slate-400 text-xs py-12 mt-16 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div className="space-y-3 sm:col-span-2 lg:col-span-1">
          <Link to={paths.home} className="flex items-center gap-2 w-fit min-h-[48px]">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white">
              <Brain className="w-4 h-4" />
            </div>
            <span className="font-extrabold text-base text-white">IQ Kids</span>
          </Link>
          <p className="text-slate-400 max-w-sm leading-relaxed">
            Nền tảng học vui qua trò chơi trí tuệ, toán học, ngôn ngữ và lập trình trực quan dành cho trẻ em,
            phát triển bởi House &amp; Life. Giai đoạn học miễn phí đang bật.
          </p>
          <p className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2.5 py-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Không quảng cáo trong màn chơi · Trẻ không cần tài khoản riêng</span>
          </p>
        </div>

        <div className="space-y-2">
          <h4 className="font-bold text-slate-200 text-sm">Khám phá</h4>
          <ul className="text-slate-400">
            <li><Link to={paths.home} className="inline-flex items-center min-h-[48px] hover:text-white">Trang chủ</Link></li>
            <li><Link to={paths.marketplace} className="inline-flex items-center min-h-[48px] hover:text-white">Kho game trí tuệ</Link></li>
            <li><Link to={paths.scratch} className="inline-flex items-center min-h-[48px] hover:text-white">Lập trình &amp; Tư duy thuật toán</Link></li>
            <li><Link to={paths.leaderboard} className="inline-flex items-center min-h-[48px] hover:text-white">Bảng vàng</Link></li>
            <li><Link to={paths.profile} className="inline-flex items-center min-h-[48px] hover:text-white">Hồ sơ phụ huynh</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <h4 className="font-bold text-slate-200 text-sm">Pháp lý &amp; an toàn</h4>
          <ul className="text-slate-400">
            <li><Link to={paths.terms} className="inline-flex items-center min-h-[48px] hover:text-white">Điều khoản sử dụng</Link></li>
            <li><Link to={paths.privacy} className="inline-flex items-center min-h-[48px] hover:text-white">Chính sách quyền riêng tư</Link></li>
            <li><Link to={paths.refund} className="inline-flex items-center min-h-[48px] hover:text-white">Chính sách hoàn tiền</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <h4 className="font-bold text-slate-200 text-sm">Liên hệ</h4>
          <ul className="space-y-1 text-slate-400">
            <li className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
              <a href="tel:0905777594" className="inline-flex items-center min-h-[48px] hover:text-white">Hotline: 0905 777 594 (Mr. Linh)</a>
            </li>
            <li className="flex items-center gap-2">
              <ExternalLink className="w-4 h-4 text-indigo-400 shrink-0" />
              <a
                href="https://houseandlife.vn"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[48px] hover:text-white"
              >
                houseandlife.vn
              </a>
            </li>
            <li className="text-slate-500 leading-relaxed">
              IQ Kids là dự án giáo dục thuộc House &amp; Life. Phụ huynh vui lòng liên hệ hotline khi cần hỗ trợ
              tài khoản hoặc xóa dữ liệu.
            </li>
          </ul>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
        <p>© 2026 IQ Kids · House &amp; Life. Bản quyền được bảo lưu.</p>
        <p className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5">
          <span>Thiết kế với</span>
          <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500 shrink-0" />
          <span>dành cho học sinh Việt Nam.</span>
        </p>
      </div>
    </footer>
  );
};

export default Footer;
