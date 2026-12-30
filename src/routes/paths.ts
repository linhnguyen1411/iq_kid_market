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
  teacherExams: '/teacher/de-on-thi',
  examTake: (activityId: string) => `/on-thi/${encodeURIComponent(activityId)}`,
  studentClasses: '/lop-hoc',
  studentLiveRoom: (sessionId: string) => `/live/${encodeURIComponent(sessionId)}`,
  join: '/join',
  joinClass: (code: string) => `/join/class/${encodeURIComponent(code)}`,
  joinActivity: (code: string) => `/join/activity/${encodeURIComponent(code)}`,
  terms: '/dieu-khoan',
  privacy: '/quyen-rieng-tu',
  refund: '/chinh-sach-hoan-tien',
  admin: {
    root: '/admin',
    users: '/admin/nguoi-dung',
    games: '/admin/kho-game',
    builder: '/admin/thiet-ke-man',
    scratch: '/admin/scratch',
    categories: '/admin/the-loai',
    topups: '/admin/nap-vi',
    exams: '/admin/on-thi',
  },
} as const;

export const pageTitles: Record<string, string> = {
  [paths.home]: 'Học vui qua trò chơi trí tuệ — IQ Kids',
  [paths.marketplace]: 'Kho Game Trí Tuệ — IQ Kids',
  [paths.scratch]: 'Lập trình & Tư duy thuật toán — IQ Kids',
  [paths.leaderboard]: 'Bảng Vàng — IQ Kids',
  [paths.wallet]: 'Ví Sao IQ — IQ Kids',
  [paths.profile]: 'Hồ sơ — IQ Kids',
  [paths.studio]: 'Studio Sáng Tạo — IQ Kids',
  [paths.teacher]: 'Quản lý Lớp học & Giao bài — IQ Kids',
  [paths.teacherExams]: 'Đề ôn thi — IQ Kids',
  [paths.admin.exams]: 'Quản lý đề ôn thi — IQ Kids',
  [paths.studentClasses]: 'Lớp học của em — IQ Kids',
  [paths.join]: 'Tham gia Lớp học — IQ Kids',
  [paths.terms]: 'Điều khoản sử dụng — IQ Kids',
  [paths.privacy]: 'Chính sách quyền riêng tư — IQ Kids',
  [paths.refund]: 'Chính sách hoàn tiền — IQ Kids',
  [paths.admin.root]: 'CMS Dashboard — IQ Kids',
  [paths.admin.users]: 'Quản trị người dùng — IQ Kids',
  [paths.admin.games]: 'Kho game & kiểm duyệt — IQ Kids',
  [paths.admin.builder]: 'Thiết kế màn chơi — IQ Kids',
  [paths.admin.scratch]: 'Quản trị Lập Trình Scratch — IQ Kids',
  [paths.admin.categories]: 'Quản lý thể loại game — IQ Kids',
  [paths.admin.topups]: 'Duyệt nạp ví thủ công — IQ Kids',
};

export function titleForPath(pathname: string): string {
  if (pathname.startsWith('/choi/')) return 'Chơi game — IQ Kids';
  if (pathname.startsWith('/on-thi/')) return 'Làm bài ôn thi — IQ Kids';
  return pageTitles[pathname] || 'IQ Kids — Học vui qua trò chơi trí tuệ & lập trình';
}
