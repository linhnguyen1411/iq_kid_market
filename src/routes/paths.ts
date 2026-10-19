/** Friendly SEO paths (Vietnamese slugs). */
export const paths = {
  home: '/',
  marketplace: '/cho-game',
  scratch: '/scratch',
  leaderboard: '/bang-vang',
  wallet: '/vi-xu',
  profile: '/ho-so',
  studio: '/studio',
  play: (gameId: string, level = 1) =>
    `/choi/${encodeURIComponent(gameId)}${level > 1 ? `?man=${level}` : ''}`,
  teacher: '/teacher',
  teacherClassDetail: (id: string) => `/teacher/classes/${encodeURIComponent(id)}`,
  teacherActivityDetail: (id: string) => `/teacher/activities/${encodeURIComponent(id)}`,
  teacherLiveRoom: (sessionId: string) => `/teacher/live/${encodeURIComponent(sessionId)}`,
  studentClasses: '/lop-hoc',
  studentLiveRoom: (sessionId: string) => `/live/${encodeURIComponent(sessionId)}`,
  join: '/join',
  joinClass: (code: string) => `/join/class/${encodeURIComponent(code)}`,
  joinActivity: (code: string) => `/join/activity/${encodeURIComponent(code)}`,
  admin: {
    root: '/admin',
    users: '/admin/nguoi-dung',
    games: '/admin/kho-game',
    builder: '/admin/thiet-ke-man',
    scratch: '/admin/scratch',
    categories: '/admin/the-loai',
  },
} as const;


export const pageTitles: Record<string, string> = {
  [paths.home]: 'Khám phá — IQ Kids Market',
  [paths.marketplace]: 'Chợ Game Trí Tuệ — IQ Kids Market',
  [paths.scratch]: 'Lập trình & Thuật toán — IQ Kids Market',
  [paths.leaderboard]: 'Bảng Vàng — IQ Kids Market',
  [paths.wallet]: 'Ví Xu — IQ Kids Market',
  [paths.profile]: 'Hồ sơ — IQ Kids Market',
  [paths.studio]: 'Studio Sáng Tạo — IQ Kids Market',
  [paths.teacher]: 'Quản lý Lớp học & Giao bài — IQ Kids Market',
  [paths.studentClasses]: 'Lớp học của em — IQ Kids Market',
  [paths.join]: 'Tham gia Lớp học — IQ Kids Market',
  [paths.admin.root]: 'CMS Dashboard — IQ Kids Market',
  [paths.admin.users]: 'Quản trị người dùng — IQ Kids Market',
  [paths.admin.games]: 'Kho game & kiểm duyệt — IQ Kids Market',
  [paths.admin.builder]: 'Thiết kế màn chơi — IQ Kids Market',
  [paths.admin.scratch]: 'Quản trị Lập Trình Scratch — IQ Kids Market',
  [paths.admin.categories]: 'Quản lý thể loại game — IQ Kids Market',
};

export function titleForPath(pathname: string): string {
  if (pathname.startsWith('/choi/')) return 'Chơi game — IQ Kids Market';
  return pageTitles[pathname] || 'IQ Kids Market — Sàn Đấu Trí Tuệ & Lập Trình Cho Bé';
}
