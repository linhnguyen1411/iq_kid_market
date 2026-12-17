import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';

export interface SeoHeadProps {
  /** Tiêu đề trang (sẽ được tự động nối đuôi '| IQ Kids Market' nếu chưa có) */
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
const DEFAULT_TITLE = 'IQ Kids Market — Chợ Game Trí Tuệ & Học Lập Trình Cho Trẻ Em';
const DEFAULT_DESCRIPTION =
  'Nền tảng học tập thông minh kết hợp trò chơi trí tuệ, phát triển tư duy logic, toán học và lập trình kéo thả Scratch trực quan cho trẻ em Việt Nam.';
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
      : `${title} | IQ Kids Market`
    : DEFAULT_TITLE;

  const canonicalUrl = canonical || `${SITE_ORIGIN}${location.pathname}`;
  const fullImageUrl = ogImage.startsWith('http')
    ? ogImage
    : `${SITE_ORIGIN}${ogImage.startsWith('/') ? '' : '/'}${ogImage}`;

  const robotsDirective = noindex ? 'noindex, nofollow' : 'index, follow';

  return (
    <Helmet>
      {/* 1. Thẻ tiêu đề & mô tả chuẩn SEO */}
      <title>{formattedTitle}</title>
      <meta name="description" content={description} />
      <meta name="robots" content={robotsDirective} />
      <link rel="canonical" href={canonicalUrl} />

      {/* 2. Open Graph Tags (Facebook, Zalo, LinkedIn) */}
      <meta property="og:site_name" content="IQ Kids Market" />
      <meta property="og:title" content={formattedTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={ogType} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:image" content={fullImageUrl} />

      {/* 3. Twitter Card Tags */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={formattedTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={fullImageUrl} />
    </Helmet>
  );
};
