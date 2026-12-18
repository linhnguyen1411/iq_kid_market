import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck, ReceiptText, Phone } from 'lucide-react';
import { SeoHead } from '../components/common/SeoHead';
import { paths } from '../routes/paths';

type LegalKind = 'terms' | 'privacy' | 'refund';

interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

const CONTENT: Record<
  LegalKind,
  { title: string; seoTitle: string; description: string; icon: React.ReactNode; updated: string; intro: string; sections: LegalSection[] }
> = {
  terms: {
    title: 'Điều khoản sử dụng',
    seoTitle: 'Điều khoản sử dụng',
    description: 'Điều khoản sử dụng IQ Kids — nền tảng học vui qua trò chơi trí tuệ và lập trình dành cho trẻ em, vận hành bởi House & Life.',
    icon: <FileText className="w-5 h-5" />,
    updated: '17/12/2026',
    intro:
      'IQ Kids là nền tảng học vui qua trò chơi trí tuệ và bài học lập trình trực quan dành cho trẻ em, được vận hành bởi House & Life. Khi phụ huynh tạo tài khoản và sử dụng IQ Kids, phụ huynh đồng ý với các điều khoản dưới đây.',
    sections: [
      {
        heading: '1. Tài khoản phụ huynh và hồ sơ của bé',
        bullets: [
          'Tài khoản trên IQ Kids do phụ huynh hoặc người giám hộ hợp pháp tạo và quản lý. Trẻ em không tự tạo tài khoản.',
          'Phụ huynh tự nguyện đồng ý cho trẻ sử dụng nền tảng dưới sự giám sát của mình. Hồ sơ của bé chỉ yêu cầu biệt danh, khối lớp và hình đại diện; không bắt buộc nhập họ tên thật của trẻ.',
          'Phụ huynh chịu trách nhiệm bảo mật thông tin đăng nhập và thông báo cho House & Life nếu phát hiện truy cập trái phép.',
        ],
      },
      {
        heading: '2. Giai đoạn học miễn phí',
        bullets: [
          'Hiện tại IQ Kids đang trong giai đoạn học thử miễn phí: toàn bộ trò chơi và bài học được mở miễn phí.',
          'IQ Kids chưa bật thanh toán trực tuyến và không yêu cầu phụ huynh nạp tiền. Nếu sau này có tính năng trả phí, chính sách thanh toán và hoàn tiền sẽ được công bố rõ ràng trước khi áp dụng.',
          'Không có quảng cáo trong màn chơi và không hiển thị thông tin tài khoản ngân hàng cá nhân trên giao diện.',
        ],
      },
      {
        heading: '3. Sử dụng hợp lý',
        bullets: [
          'Không sử dụng nền tảng để phát tán nội dung trái pháp luật, quấy rối, gian lận kết quả học tập hoặc can thiệp trái phép vào hệ thống.',
          'Phụ huynh có thể tạm ẩn hoặc xóa hồ sơ của bé, và có thể yêu cầu xóa tài khoản bất cứ lúc nào.',
        ],
      },
      {
        heading: '4. Nội dung và sở hữu trí tuệ',
        paragraphs: [
          'Nội dung trò chơi, bài học và giao diện trên IQ Kids thuộc quyền sở hữu của House & Life hoặc các bên cấp phép. Phụ huynh và bé được phép sử dụng cho mục đích học tập cá nhân, không sao chép hoặc phân phối lại khi chưa có sự đồng ý.',
        ],
      },
      {
        heading: '5. Liên hệ',
        paragraphs: [
          'Mọi câu hỏi về điều khoản sử dụng, vui lòng liên hệ House & Life qua hotline 0905 777 594 (Mr. Linh) hoặc website houseandlife.vn.',
        ],
      },
    ],
  },
  privacy: {
    title: 'Chính sách quyền riêng tư',
    seoTitle: 'Chính sách quyền riêng tư',
    description: 'Cách IQ Kids thu thập tối thiểu dữ liệu của phụ huynh và trẻ em, bảo vệ quyền riêng tư và cho phép phụ huynh kiểm soát thông tin của con.',
    icon: <ShieldCheck className="w-5 h-5" />,
    updated: '17/12/2026',
    intro:
      'IQ Kids tôn trọng quyền riêng tư của trẻ em và gia đình. Chúng tôi thu thập ít dữ liệu nhất có thể để vận hành việc học, và mọi thông tin công khai của trẻ đều mặc định được ẩn.',
    sections: [
      {
        heading: '1. Dữ liệu chúng tôi thu thập',
        bullets: [
          'Thông tin tài khoản phụ huynh: tên hiển thị, số điện thoại hoặc email dùng để đăng nhập và khôi phục tài khoản, thời điểm đồng ý điều khoản và chính sách này.',
          'Hồ sơ học tập của bé: biệt danh, khối lớp, hình đại diện, tiến độ trò chơi/bài học, điểm kinh nghiệm XP và chuỗi ngày học. Không bắt buộc nhập họ tên thật, trường lớp cụ thể hay ảnh chân dung của trẻ.',
          'Dữ liệu kỹ thuật cơ bản cần thiết để hệ thống hoạt động và bảo mật (ví dụ nhật ký đăng nhập, mã phiên).',
        ],
      },
      {
        heading: '2. Bảng vàng và hiển thị công khai',
        bullets: [
          'Mặc định, thông tin của trẻ không xuất hiện trên bảng vàng.',
          'Chỉ khi phụ huynh chủ động bật hiển thị và đặt biệt danh, bảng vàng mới hiển thị biệt danh, khối lớp để trống/ẩn và điểm XP. Mã tài khoản công khai được ẩn danh hóa.',
          'Phụ huynh có thể tắt hiển thị hoặc xóa hồ sơ của bé bất cứ lúc nào trong trang Hồ sơ; thay đổi có hiệu lực ngay lập tức.',
        ],
      },
      {
        heading: '3. Mục đích sử dụng',
        paragraphs: [
          'Dữ liệu chỉ được dùng để lưu tiến độ học tập, vinh danh nỗ lực học tập (khi phụ huynh đồng ý), bảo đảm an toàn hệ thống và hỗ trợ phụ huynh. Chúng tôi không bán dữ liệu cá nhân và không hiển thị quảng cáo trong màn chơi.',
        ],
      },
      {
        heading: '4. Quyền của phụ huynh',
        bullets: [
          'Xem và chỉnh sửa thông tin tài khoản, hồ sơ của bé trong trang Hồ sơ.',
          'Bật/tắt hiển thị bảng vàng bằng biệt danh hoặc xóa hồ sơ của bé.',
          'Xóa tài khoản và dữ liệu liên quan trực tiếp trong trang Hồ sơ, hoặc liên hệ hotline 0905 777 594 (Mr. Linh) để được hỗ trợ xóa sạch.',
        ],
      },
      {
        heading: '5. Lưu trữ và bảo mật',
        paragraphs: [
          'Dữ liệu được lưu trữ trên hệ thống của House & Life với các biện pháp bảo vệ hợp lý. Chúng tôi chỉ lưu dữ liệu trong thời gian cần thiết để cung cấp dịch vụ hoặc theo yêu cầu của phụ huynh.',
        ],
      },
      {
        heading: '6. Liên hệ',
        paragraphs: [
          'Nếu phụ huynh có câu hỏi về quyền riêng tư của trẻ, vui lòng liên hệ House & Life qua hotline 0905 777 594 (Mr. Linh) hoặc website houseandlife.vn.',
        ],
      },
    ],
  },
  refund: {
    title: 'Chính sách hoàn tiền',
    seoTitle: 'Chính sách hoàn tiền',
    description: 'Chính sách hoàn tiền của IQ Kids trong giai đoạn học miễn phí và nguyên tắc khi tính năng trả phí được công bố sau này.',
    icon: <ReceiptText className="w-5 h-5" />,
    updated: '17/12/2026',
    intro:
      'IQ Kids hiện đang trong giai đoạn học miễn phí. Chính sách dưới đây giải thích rõ tình trạng hiện tại và nguyên tắc nếu sau này có tính năng trả phí.',
    sections: [
      {
        heading: '1. Hiện tại: học miễn phí, không phát sinh giao dịch',
        bullets: [
          'Toàn bộ trò chơi và bài học trên IQ Kids đang được mở miễn phí.',
          'IQ Kids chưa bật thanh toán trực tuyến, chưa có gói mua bằng Sao IQ và không yêu cầu phụ huynh chuyển tiền. Vì vậy hiện không phát sinh giao dịch nào cần hoàn tiền.',
          'Hệ thống không hiển thị thông tin tài khoản ngân hàng cá nhân trên giao diện và không cho phép trẻ tự xác nhận chuyển tiền hay tự cộng số dư.',
        ],
      },
      {
        heading: '2. Nếu sau này có tính năng trả phí',
        bullets: [
          'Chính sách thanh toán, mã đơn hàng và chính sách hoàn tiền cụ thể sẽ được công bố rõ ràng trước khi mở tính năng.',
          'Mọi giao dịch (nếu có) sẽ do phụ huynh chủ động thực hiện và được House & Life đối soát thủ công; không tự động kích hoạt khi chưa được phụ huynh xác nhận.',
          'Yêu cầu hoàn tiền (nếu có) sẽ được tiếp nhận qua hotline 0905 777 594 (Mr. Linh) và xử lý theo chính sách được công bố tại thời điểm giao dịch.',
        ],
      },
      {
        heading: '3. Liên hệ hỗ trợ',
        paragraphs: [
          'Nếu phụ huynh có bất kỳ thắc mắc nào về thanh toán hoặc hoàn tiền, vui lòng liên hệ House & Life qua hotline 0905 777 594 (Mr. Linh) hoặc website houseandlife.vn.',
        ],
      },
    ],
  },
};

interface LegalPageProps {
  kind: LegalKind;
}

export const LegalPage: React.FC<LegalPageProps> = ({ kind }) => {
  const data = CONTENT[kind];

  return (
    <div className="max-w-3xl mx-auto text-left flex flex-col gap-5">
      <SeoHead title={data.seoTitle} description={data.description} ogType="website" />

      <Link
        to={paths.home}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600 w-fit min-h-[44px]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Về trang chủ</span>
      </Link>

      <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-500 rounded-3xl p-6 md:p-8 text-white shadow-lg">
        <span className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-md text-[10px] font-bold px-3 py-1 rounded-full mb-3 uppercase tracking-wider">
          {data.icon}
          <span>IQ Kids · House & Life</span>
        </span>
        <h1 className="text-2xl md:text-3xl font-black">{data.title}</h1>
        <p className="text-xs text-white/85 mt-2">Cập nhật lần cuối: {data.updated}</p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 md:p-8 space-y-6 shadow-xs">
        <p className="text-sm text-slate-700 leading-relaxed">{data.intro}</p>

        {data.sections.map((section) => (
          <section key={section.heading} className="space-y-2">
            <h2 className="text-sm md:text-base font-black text-slate-800">{section.heading}</h2>
            {section.paragraphs?.map((p, i) => (
              <p key={i} className="text-sm text-slate-600 leading-relaxed">
                {p}
              </p>
            ))}
            {section.bullets && (
              <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-600 leading-relaxed">
                {section.bullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <a
            href="tel:0905777594"
            className="inline-flex items-center gap-2 text-xs font-bold text-indigo-600 hover:text-indigo-800 min-h-[44px]"
          >
            <Phone className="w-4 h-4" />
            <span>Hotline hỗ trợ: 0905 777 594 (Mr. Linh)</span>
          </a>
          <div className="flex flex-wrap gap-3 text-xs font-bold text-slate-500">
            <Link to={paths.terms} className="hover:text-indigo-600">Điều khoản</Link>
            <Link to={paths.privacy} className="hover:text-indigo-600">Quyền riêng tư</Link>
            <Link to={paths.refund} className="hover:text-indigo-600">Hoàn tiền</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LegalPage;
