import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';

export interface SeoHeadProps {
  /** Tiêu đề trang (sẽ được tự động nối đuôi '| IQ Kids' nếu chưa có) */
  title?: string;
  /** Thẻ mô tả description cho Google và mạng xã hội */
  description?: string;
  /** Đường dẫn Canonical chuẩn xác */
  canonical?: string;
  /** Ảnh đại diện khi chia sẻ mạng xã hội (Open Graph / Twitter Card) */
  ogImage?: string;
  /** Loại đối tượng Open Graph (mặc định: website) */
  ogType?: 'website' | 'article' | 'game';
  /** Đặt true để chặn bots Google cào trang (dùng cho trang admin/nội bộ) */
  noindex?: boolean;
}

const SITE_ORIGIN = 'https://iqkids.houseandlife.vn';
const DEFAULT_TITLE = 'IQ Kids — Học vui qua trò chơi trí tuệ & lập trình cho trẻ em';
const DEFAULT_DESCRIPTION =
  'IQ Kids mang đến trò chơi tư duy, toán học, tiếng Việt và bài học lập trình trực quan cho học sinh tiểu học. Giai đoạn học miễn phí, phụ huynh quản lý hồ sơ và tiến độ của bé.';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/favicon.svg`;

export const SeoHead: React.FC<SeoHeadProps> = ({
  title,
  description = DEFAULT_DESCRIPTION,
  canonical,
  ogImage = DEFAULT_IMAGE,
  ogType = 'website',
  noindex = false,
}) => {
  const location = useLocation();

  const formattedTitle = title
    ? title.includes('IQ Kids')
      ? title
      : `${title} | IQ Kids`
    : DEFAULT_TITLE;

  const canonicalPath = canonical || location.pathname;
  const canonicalUrl = canonicalPath.startsWith('http')
    ? canonicalPath
    : `${SITE_ORIGIN}${canonicalPath === '/' ? '/' : canonicalPath.replace(/\/+$/, '')}`;
  const fullImageUrl = ogImage.startsWith('http')
    ? ogImage
    : `${SITE_ORIGIN}${ogImage.startsWith('/') ? '' : '/'}${ogImage}`;

  const robotsDirective = noindex ? 'noindex, nofollow' : 'index, follow';

  return (
    <Helmet>
      <title>{formattedTitle}</title>
      <meta name="description" content={description} />
      <meta name="robots" content={robotsDirective} />
      <link rel="canonical" href={canonicalUrl} />

      <meta property="og:site_name" content="IQ Kids" />
      <meta property="og:locale" content="vi_VN" />
      <meta property="og:title" content={formattedTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={ogType} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={fullImageUrl} />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={formattedTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={fullImageUrl} />
    </Helmet>
  );
};
