import { 
  Game, UserSession, LeaderboardItem, Achievement, 
  ScratchCourse, ScratchLesson, ScratchProject, ScratchProjectSummary,
  ScratchAnalytics, AdminStats, GameCategory, QualityReportOut,
  DuplicateCandidateOut, DuplicateCheckOut,
  AiBatchGenerateQuestionsIn, AiBatchGenerateQuestionsOut,
  Classroom, ClassroomMember, ClassroomDetail,
  ClassroomActivity, ActivityParticipant, ClassroomActivityDetail,
  ActivityProgressMatrix, ActivityProgressItem,
  JoinClassPreview, JoinActivityPreview,
  LiveSession, LiveSnapshot, LiveTicketOut,
  ChildProfile, SessionFeatures, PublicFeatures, User, Wallet,
  TopupOrder, WalletOverview, ParentTopupOrdersResponse, AdminTopupListResponse,
  Exam, ExamDetail, ExamBankList, ExamBankItem,
  ExamCreatePayload, ExamUpdatePayload,
  ExamAssignPayload, ExamAssignOut, ExamClassroom, ExamAssignment,
  ExamAttemptState, ExamAttemptResult, ExamActivityResults,
} from '../types';

export interface AuthResponse {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  user: User;
  wallet: Wallet;
  purchases: string[];
  children?: ChildProfile[];
  features?: SessionFeatures;
  entered_child?: ChildProfile;
}


const BASE_URL = '/api';

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('iqkids_auth_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  let text = '';
  try {
    text = await response.text();
  } catch {
    text = '';
  }

  let data: any = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      // Thử silent refresh token qua HttpOnly Cookie nếu không phải request auth chính
      if (!endpoint.includes('/auth/refresh') && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/register')) {
        try {
          const refreshRes = await fetch(`${BASE_URL}/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
          });
          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            if (refreshData?.access_token) {
              localStorage.setItem('iqkids_auth_token', refreshData.access_token);
              headers['Authorization'] = `Bearer ${refreshData.access_token}`;
              const retryRes = await fetch(`${BASE_URL}${endpoint}`, {
                ...options,
                headers,
                credentials: 'include',
              });
              if (retryRes.ok) {
                return (await retryRes.json()) as T;
              }
            }
          }
        } catch {
          // Bỏ qua lỗi refresh để fallback vào luồng logout bên dưới
        }
      }

      localStorage.removeItem('iqkids_auth_token');
      window.dispatchEvent(new CustomEvent('iqkids_auth_unauthorized'));
    }
    const raw = data?.detail ?? data?.message;
    let message: string;
    let detailErrors: { field: string; message: string }[] | undefined;
    let detailWarnings: { field: string; message: string }[] | undefined;
    if (typeof raw === 'string') {
      message = raw;
    } else if (Array.isArray(raw)) {
      message = raw
        .map((item) => (typeof item === 'string' ? item : item?.msg || JSON.stringify(item)))
        .join('; ');
      detailErrors = raw.map((item: any) => ({
        field: Array.isArray(item?.loc) ? item.loc.filter((part: any) => part !== 'body').join('.') : '',
        message: typeof item === 'string' ? item : item?.msg || JSON.stringify(item),
      }));
    } else if (raw && typeof raw === 'object') {
      message = (raw as { message?: string; msg?: string }).message || (raw as { msg?: string }).msg || JSON.stringify(raw);
      if (Array.isArray((raw as any).errors)) detailErrors = (raw as any).errors;
      if (Array.isArray((raw as any).warnings)) detailWarnings = (raw as any).warnings;
    } else {
      message = text || `Lỗi HTTP ${response.status}: ${response.statusText}`;
    }
    const error = new Error(message || `Lỗi HTTP ${response.status}`) as Error & {
      status?: number;
      errors?: { field: string; message: string }[];
      warnings?: { field: string; message: string }[];
      detail?: any;
    };
    error.status = response.status;
    error.detail = raw;
    if (detailErrors) error.errors = detailErrors;
    if (detailWarnings) error.warnings = detailWarnings;
    throw error;
  }

  return data as T;
}

export const api = {
  // ---------- PUBLIC FEATURES ----------
  getFeatures: () => apiRequest<PublicFeatures>('/features'),

  // ---------- AUTH & USER ----------
  auth: {
    guest: (data: { display_name: string }) =>
      apiRequest<AuthResponse>('/auth/guest', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    completeAccount: (data: { username: string; password?: string; name: string }) =>
      apiRequest<{ success: boolean; user: any }>('/auth/complete-account', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    register: (data: {
      username?: string;
      password: string;
      name: string;
      role?: string;
      grade?: number | null;
      avatar?: string;
      email?: string;
      phone?: string;
      consent_accepted?: boolean;
      guardian_consent_accepted?: boolean;
      child_nickname?: string;
      child_grade?: number | null;
      child_avatar?: string;
    }) =>
      apiRequest<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    login: (data: { username: string; password?: string }) =>
      apiRequest<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    refresh: (refreshToken: string) =>
      apiRequest<{ access_token: string; refresh_token: string; token_type: string }>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
      }),

    getMe: () => apiRequest<AuthResponse>('/auth/me'),

    forgotPassword: (identifier: string) =>
      apiRequest<{
        success: boolean;
        message: string;
        dev_reset_token?: string;
        expires_in_minutes?: number;
      }>('/auth/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      }),

    resetPasswordWithToken: (data: { token: string; new_password: string }) =>
      apiRequest<{ success: boolean; message: string }>('/auth/password/reset', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updatePrivacySettings: (data: { leaderboard_opt_in: boolean; leaderboard_nickname?: string | null }) =>
      apiRequest<{
        success: boolean;
        leaderboard_opt_in: boolean;
        leaderboard_nickname: string | null;
        user: any;
      }>('/auth/privacy-settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    deleteAccount: (data?: { password?: string }) =>
      apiRequest<{ success: boolean; message: string; userId: string }>('/auth/account', {
        method: 'DELETE',
        body: JSON.stringify(data || {}),
      }),

    changePassword: (data: { userId: string; old_password: string; new_password: string }) =>
      apiRequest<{ success: boolean; message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateProfile: (data: { userId: string; name?: string; avatar?: string; grade?: number | null }) =>
      apiRequest<{ success: boolean; user: any }>('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },

  // ---------- PARENT / CHILDREN ----------
  parent: {
    listChildren: () => apiRequest<ChildProfile[]>('/parent/children'),

    addChild: (data: {
      nickname: string;
      grade?: number | null;
      avatar?: string;
      leaderboard_opt_in?: boolean;
      leaderboard_nickname?: string | null;
    }) =>
      apiRequest<ChildProfile>('/parent/children', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateChild: (
      childId: string,
      data: {
        nickname?: string;
        grade?: number | null;
        avatar?: string;
        leaderboard_opt_in?: boolean;
        leaderboard_nickname?: string | null;
      },
    ) =>
      apiRequest<ChildProfile>(`/parent/children/${encodeURIComponent(childId)}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),

    deleteChild: (childId: string) =>
      apiRequest<{ success: boolean; message: string }>(`/parent/children/${encodeURIComponent(childId)}`, {
        method: 'DELETE',
      }),

    enterChild: (childId: string) =>
      apiRequest<AuthResponse & { entered_child: ChildProfile }>(
        `/parent/children/${encodeURIComponent(childId)}/enter`,
        { method: 'POST' },
      ),
  },

  // ---------- SESSION ----------
  session: {
    getUserSession: () => apiRequest<UserSession>('/session'),
  },

  // ---------- GAMES MARKETPLACE ----------
  categories: {
    list: () => apiRequest<GameCategory[]>('/categories'),
  },

  games: {
    getGames: (params?: {
      grade?: number | string;
      category?: string;
      search?: string;
      type?: string;
      creatorId?: string;
      includePending?: string | boolean;
      sortBy?: string;
      page?: number;
      pageSize?: number;
      paginated?: boolean;
    }) => {
      const cleanParams: Record<string, string> = {};
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== 'all' && v !== '') {
            cleanParams[k] = String(v);
          }
        });
      }
      const query = new URLSearchParams(cleanParams).toString();
      return apiRequest<any>(`/games${query ? `?${query}` : ''}`);
    },

    getGameById: (gameId: string, activityId?: string) =>
      apiRequest<Game>(`/games/${gameId}${activityId ? `?activity_id=${encodeURIComponent(activityId)}` : ''}`),

    getMyGames: () => apiRequest<Game[]>('/games/mine'),

    purchaseGame: (userId: string, gameId: string) =>
      apiRequest<{
        success: boolean;
        balance: number;
        newBalance?: number;
        purchases?: string[];
        message: string;
      }>('/games/purchase', {
        method: 'POST',
        body: JSON.stringify({ userId, gameId }),
      }),
  },

  // ---------- ATTEMPTS & GAMIFICATION ----------
  attempts: {
    submit: (data: {
      userId?: string;
      gameId: string;
      levelNum: number;
      activityId?: string;
      liveSessionId?: string;
      score?: number;
      completed?: boolean;
      duration?: number;
      submittedAnswer?: any;
      questionIndex?: number;
      clientAttemptId?: string;
      preview?: boolean;
    }) =>

      apiRequest<{
        success: boolean;
        score?: number;
        isCorrect?: boolean;
        starsEarned?: number;
        feedback?: string;
        hint?: string | null;
        xpAwarded: number;
        newXp?: number;
        newXP?: number;
        newLevel: number;
        levelUp: boolean;
        coinReward: number;
        newBalance?: number;
        newStreak: number;
        unlockedAchievements: any[];
        message?: string;
        gameCleared?: boolean;
        alreadyRewarded?: boolean;
        guest?: boolean;
        retryAllowed?: boolean;
        requiresAccount?: boolean;
        questionIndex?: number;
        totalQuestions?: number;
        levelCompleted?: boolean;
        levelScore?: number;
      }>('/attempts/submit', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    getHistory: (userId: string, limit = 20) =>
      apiRequest<any[]>(`/attempts/history?userId=${userId}&limit=${limit}`),
  },

  // ---------- SCORES, LEADERBOARD & ACHIEVEMENTS ----------
  scores: {
    getLeaderboard: (params?: { gameId?: string; grade?: number | string; timeframe?: string; limit?: number }) => {
      const cleanParams: Record<string, string> = {};
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== 'all' && v !== '') {
            cleanParams[k] = String(v);
          }
        });
      }
      const query = new URLSearchParams(cleanParams).toString();
      return apiRequest<LeaderboardItem[]>(`/scores/leaderboard${query ? `?${query}` : ''}`);
    },

    getUserAchievements: (userId: string) =>
      apiRequest<Achievement[]>(`/achievements/user/${userId}`),
  },

  // ---------- WALLET & PAYMENT ----------
  wallet: {
    getWalletOverview: () => apiRequest<WalletOverview>('/wallet/overview'),

    listTopupOrders: () => apiRequest<ParentTopupOrdersResponse>('/wallet/topup-orders'),

    createTopupOrder: (data: { userId?: string; amount: number }, idempotencyKey?: string) =>
      apiRequest<TopupOrder>('/wallet/topup-orders', {
        method: 'POST',
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        body: JSON.stringify(data),
      }),

    cancelTopupOrder: (txId: string) =>
      apiRequest<{ success: boolean; message: string; order: TopupOrder }>(
        `/wallet/topup-orders/${encodeURIComponent(txId)}/cancel`,
        { method: 'POST' },
      ),

    getCreatorEarnings: () => apiRequest<any>('/wallet/creator-earnings'),
  },

  // ---------- SCRATCH ENGINE ----------
  scratch: {
    getCourses: (userId?: string, courseType?: string) => {
      const params = new URLSearchParams();
      if (userId) params.append('userId', userId);
      if (courseType) params.append('type', courseType);
      const query = params.toString() ? `?${params.toString()}` : '';
      return apiRequest<ScratchCourse[]>(`/scratch/courses${query}`);
    },

    getLessonDetail: (courseId: string, lessonNum: number, userId?: string) =>
      apiRequest<ScratchLesson>(`/scratch/courses/${courseId}/lessons/${lessonNum}${userId ? `?userId=${userId}` : ''}`),

    submitLesson: (data: {
      userId?: string;
      courseId: string;
      lessonNum: number;
      submittedSequence: any;
    }) =>
      apiRequest<{
        success: boolean;
        xpAwarded: number;
        coinAwarded: number;
        starBonus?: number;
        newBalance?: number;
        newXP: number;
        newLevel: number;
        levelUp: boolean;
        nextLessonNum: number | null;
        message: string;
        hint?: string;
        alreadyRewarded?: boolean;
        starsEarned?: number;
        checklistResults?: { id: string; passed: boolean; label?: string }[];
        isGuest?: boolean;
      }>('/scratch/lessons/submit', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    purchaseCourse: (courseId: string) =>
      apiRequest<{
        success: boolean;
        balance: number;
        newBalance?: number;
        courseId: string;
        isPurchased: boolean;
        message: string;
      }>(`/scratch/courses/${courseId}/purchase`, {
        method: 'POST',
      }),

    createAdminLesson: (data: {
      course_id: string;
      lesson_num?: number;
      title: string;
      content?: string;
      target_block_sequence: string;
      start_scene_json?: string;
      xp_reward?: number;
      engine_type?: string;
    }) =>
      apiRequest<{ success: boolean; lesson: any }>('/admin/scratch/lessons', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // ---------- SCRATCH PROJECTS (PHASE 6) ----------
    getProjects: (isPublic?: boolean) => {
      const q = isPublic !== undefined ? `?is_public=${isPublic}` : '';
      return apiRequest<ScratchProjectSummary[]>(`/scratch/projects${q}`);
    },

    getProject: (projectId: string) =>
      apiRequest<ScratchProject>(`/scratch/projects/${projectId}`),

    createProject: (data: {
      title?: string;
      description?: string;
      thumbnail?: string;
      project_data: any;
      is_public?: boolean;
    }) =>
      apiRequest<ScratchProject>('/scratch/projects', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateProject: (
      projectId: string,
      data: {
        title?: string;
        description?: string;
        thumbnail?: string;
        project_data?: any;
        is_public?: boolean;
      }
    ) =>
      apiRequest<ScratchProject>(`/scratch/projects/${projectId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    deleteProject: (projectId: string) =>
      apiRequest<{ success: boolean; message: string }>(`/scratch/projects/${projectId}`, {
        method: 'DELETE',
      }),

    duplicateProject: (projectId: string) =>
      apiRequest<ScratchProject>(`/scratch/projects/${projectId}/duplicate`, {
        method: 'POST',
      }),

    exportSb3: async (data: { title?: string; project_data: any }, projectId?: string) => {
      const token = localStorage.getItem('iqkids_auth_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const qs = projectId ? `?project_id=${projectId}` : '';
      const res = await fetch(`${BASE_URL}/scratch/projects/export-sb3${qs}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error('Lỗi khi xuất file Scratch .sb3');
      }
      return res.blob();
    },

    importSb3: async (file: File, saveToAccount: boolean = false) => {
      const token = localStorage.getItem('iqkids_auth_token');
      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${BASE_URL}/scratch/projects/import-sb3?save_to_account=${saveToAccount}`, {
        method: 'POST',
        headers,
        body: formData,
        credentials: 'include',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Lỗi khi nhập file .sb3' }));
        throw new Error(err.detail || 'Lỗi khi nhập file .sb3');
      }
      return res.json() as Promise<{
        success: boolean;
        message: string;
        project: any;
        saved_project_id?: string;
      }>;
    },

    getAnalytics: () =>
      apiRequest<ScratchAnalytics>('/scratch/analytics'),

    createCourse: (data: {
      id?: string;
      title: string;
      description?: string;
      thumbnail?: string;
      difficulty?: string;
      course_type?: string;
    }) =>
      apiRequest<{ success: boolean; course: any }>('/admin/scratch/courses', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    deleteCourse: (courseId: string) =>
      apiRequest<{ success: boolean; message: string }>(`/admin/scratch/courses/${courseId}`, {
        method: 'DELETE',
      }),

    createLesson: (data: {
      course_id: string;
      lesson_num?: number;
      title: string;
      content?: string;
      target_block_sequence?: string;
      start_scene_json?: string;
      xp_reward?: number;
      engine_type?: string;
      lesson_code?: string | null;
      status?: 'draft' | 'published';
      grade_level?: number | null;
      goal?: string | null;
      hints?: string[];
      stage_config?: any;
    }) =>
      apiRequest<{
        success: boolean;
        lesson: any;
        warnings?: { field: string; message: string }[];
      }>('/admin/scratch/lessons', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateLesson: (
      lessonId: number,
      data: {
        title?: string;
        content?: string;
        target_block_sequence?: string;
        start_scene_json?: string;
        xp_reward?: number;
        engine_type?: string;
        lesson_num?: number;
        lesson_code?: string | null;
        status?: 'draft' | 'published';
        grade_level?: number | null;
        goal?: string | null;
        hints?: string[];
        stage_config?: any;
      },
    ) =>
      apiRequest<{
        success: boolean;
        lesson: any;
        warnings?: { field: string; message: string }[];
      }>(`/admin/scratch/lessons/${lessonId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    validateStageLesson: (data: {
      course_id?: string;
      lesson_id?: number;
      lesson_num?: number;
      title?: string;
      goal?: string | null;
      hints?: string[];
      status?: 'draft' | 'published';
      stage_config?: any;
    }) =>
      apiRequest<{
        valid: boolean;
        errors: { field: string; message: string }[];
        warnings: { field: string; message: string }[];
      }>('/admin/scratch/stage/validate', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    deleteLesson: (lessonId: number) =>
      apiRequest<{ success: boolean; message: string }>(`/admin/scratch/lessons/${lessonId}`, {
        method: 'DELETE',
      }),
  },

  // ---------- QUESTION BANK (PHASE 2 & 4) ----------
  questions: {
    list: (params?: {
      page?: number;
      page_size?: number;
      grade?: number;
      subject?: string;
      topic?: string;
      difficulty?: number;
      engine_code?: string;
      status?: string;
      visibility?: string;
      search?: string;
    }) => {
      const q = new URLSearchParams();
      if (params?.page) q.set('page', String(params.page));
      if (params?.page_size) q.set('page_size', String(params.page_size));
      if (params?.grade != null) q.set('grade', String(params.grade));
      if (params?.subject) q.set('subject', params.subject);
      if (params?.topic) q.set('topic', params.topic);
      if (params?.difficulty != null) q.set('difficulty', String(params.difficulty));
      if (params?.engine_code) q.set('engine_code', params.engine_code);
      if (params?.status) q.set('status', params.status);
      if (params?.visibility) q.set('visibility', params.visibility);
      if (params?.search) q.set('search', params.search);
      const qs = q.toString();
      return apiRequest<{
        items: any[];
        total: number;
        page: number;
        page_size: number;
        total_pages: number;
      }>(`/questions${qs ? `?${qs}` : ''}`);
    },

    get: (id: string) => apiRequest<any>(`/questions/${encodeURIComponent(id)}`),

    create: (data: any) =>
      apiRequest<any>('/questions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (id: string, data: any) =>
      apiRequest<any>(`/questions/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      apiRequest<{ success: boolean; message: string; soft_deleted?: boolean }>(
        `/questions/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
  },

  // ---------- GAME BLUEPRINTS (PHASE 5) ----------
  blueprints: {
    list: (params?: {
      page?: number;
      page_size?: number;
      grade?: number;
      subject?: string;
      target_engine?: string;
      search?: string;
      is_active?: boolean;
    }) => {
      const q = new URLSearchParams();
      if (params?.page) q.set('page', String(params.page));
      if (params?.page_size) q.set('page_size', String(params.page_size));
      if (params?.grade != null) q.set('grade', String(params.grade));
      if (params?.subject) q.set('subject', params.subject);
      if (params?.target_engine) q.set('target_engine', params.target_engine);
      if (params?.search) q.set('search', params.search);
      if (params?.is_active != null) q.set('is_active', String(params.is_active));
      const qs = q.toString();
      return apiRequest<{
        items: any[];
        total: number;
        page: number;
        page_size: number;
        total_pages: number;
      }>(`/blueprints${qs ? `?${qs}` : ''}`);
    },

    get: (id: string) => apiRequest<any>(`/blueprints/${encodeURIComponent(id)}`),

    create: (data: any) =>
      apiRequest<any>('/admin/blueprints', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (id: string, data: any) =>
      apiRequest<any>(`/admin/blueprints/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      apiRequest<{ success: boolean; message: string }>(
        `/admin/blueprints/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      ),
  },

  // ---------- ADMIN & CREATOR STUDIO ----------
  admin: {
    getStats: (creatorId?: string) =>
      apiRequest<AdminStats>(`/admin/stats${creatorId ? `?creatorId=${encodeURIComponent(creatorId)}` : ''}`),

    getSettings: () => apiRequest<Record<string, string>>('/admin/settings'),

    updateBetaUnlockAll: (enabled: boolean) =>
      apiRequest<{ success: boolean; beta_unlock_all: boolean; unlockAll: boolean; message: string }>(
        '/admin/settings/beta-unlock-all',
        {
          method: 'PUT',
          body: JSON.stringify({ enabled }),
        },
      ),

    createGame: (data: {
      title: string;
      description: string;
      detailed_description?: string;
      price?: number;
      grade_from?: number;
      grade_to?: number;
      template_code: string;
      category?: string;
      creatorId?: string;
      customFirstLevel?: any;
    }) =>
      apiRequest<{ success: boolean; game: Game; message?: string }>('/admin/games', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateGame: (
      gameId: string,
      data: {
        title?: string;
        description?: string;
        detailed_description?: string;
        price?: number;
        grade_from?: number;
        grade_to?: number;
        category?: string;
        thumbnail?: string;
        levels?: any[];
      },
    ) =>
      apiRequest<{ success: boolean; game: Game; message?: string }>(
        `/admin/games/${encodeURIComponent(gameId)}/update`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),

    addLevel: (data: {
      gameId: string;
      title: string;
      level_num?: number;
      xp_reward?: number;
      coin_reward?: number;
      question?: {
        id?: string;
        question_type?: string;
        prompt: string;
        points?: number;
        data: any;
      };
      questions?: Array<{
        id?: string;
        question_type?: string;
        prompt: string;
        points?: number;
        data: any;
      }>;
      creatorId?: string;
    }) =>
      apiRequest<{ success: boolean; game: Game }>('/admin/levels/add', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateLevel: (
      gameId: string,
      levelNum: number,
      data: {
        title?: string;
        xp_reward?: number;
        coin_reward?: number;
        questionIndex?: number;
        question?: {
          question_type?: string;
          prompt: string;
          points?: number;
          data: any;
        };
        questions?: Array<{
          question_type?: string;
          prompt: string;
          points?: number;
          data: any;
        }>;
      },
    ) =>
      apiRequest<{ success: boolean; game: Game }>(`/admin/levels/${gameId}/${levelNum}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    bulkImportLevels: (data: {
      gameId: string;
      levels: any[];
      mode?: 'append' | 'replace';
      dryRun?: boolean;
    }) =>
      apiRequest<{
        valid: boolean;
        dryRun: boolean;
        mode: string;
        gameId: string;
        levelsCount: number;
        questionsCount: number;
        totalXp: number;
        startLevelNum?: number | null;
        endLevelNum?: number | null;
        errors: string[];
        warnings: string[];
        message: string;
        game?: Game | null;
      }>('/admin/levels/bulk-import', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    submitReview: (gameId: string) =>
      apiRequest<{ success: boolean; game: Game; message: string }>(
        `/admin/games/${encodeURIComponent(gameId)}/submit-review`,
        { method: 'POST' },
      ),

    deleteGame: (gameId: string) =>
      apiRequest<{ success: boolean; message: string }>(`/admin/games/${gameId}`, {
        method: 'DELETE',
      }),

    resetGames: () =>
      apiRequest<{ success: boolean; message: string }>('/admin/games/reset', {
        method: 'POST',
      }),

    getReviewQueue: (status: string = 'pending_review') => {
      const qs = status ? `?status=${encodeURIComponent(status)}` : '';
      return apiRequest<Game[]>(`/admin/review/queue${qs}`);
    },

    getGameQualityReport: (gameId: string) =>
      apiRequest<QualityReportOut>(`/admin/games/${gameId}/quality-report`),

    checkGameDuplicates: (gameId: string, threshold: number = 0.6) =>
      apiRequest<DuplicateCheckOut>(`/admin/games/${gameId}/duplicate-check?threshold=${threshold}`),

    decideReview: (data: { gameId: string; action: 'approve' | 'reject'; feedback?: string }) =>
      apiRequest<{ success: boolean; game: Game; message: string }>('/admin/review/decide', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    aiGenerateGame: (data: {
      topic: string;
      template_code: string;
      grade_from?: number;
      grade_to?: number;
      creator_id?: string;
      creator_name?: string;
    }) =>
      apiRequest<{ success: boolean; game: Game; message: string }>('/admin/games/ai-generate', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    batchGenerateAiQuestions: (data: AiBatchGenerateQuestionsIn) =>
      apiRequest<AiBatchGenerateQuestionsOut>('/admin/ai/batch-generate-questions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),


    exportSamplePack: (params: {
      template_code: string;
      topic?: string;
      grade_from?: number;
      grade_to?: number;
      category?: string;
    }) => {
      const q = new URLSearchParams();
      q.set('template_code', params.template_code);
      if (params.topic) q.set('topic', params.topic);
      if (params.grade_from != null) q.set('grade_from', String(params.grade_from));
      if (params.grade_to != null) q.set('grade_to', String(params.grade_to));
      if (params.category) q.set('category', params.category);
      return apiRequest<any>(`/admin/games/sample-export?${q.toString()}`);
    },

    uploadGamePack: (gameObject: any) =>
      apiRequest<{ success: boolean; count: number; gameIds?: string[]; message?: string }>(
        '/admin/games/upload',
        {
          method: 'POST',
          body: JSON.stringify({ gameObject }),
        },
      ),

    previewGamePack: (gameObject: any) =>
      apiRequest<{
        valid: boolean;
        errors: string[];
        warnings: string[];
        game?: any;
        stats?: {
          total_levels: number;
          total_questions: number;
          unique_questions: number;
          safe_for_kids: boolean;
        };
      }>('/admin/games/import-preview', {
        method: 'POST',
        body: JSON.stringify({ gameObject }),
      }),

    getImportTemplates: () =>
      apiRequest<{
        templates: Record<string, any>;
        promptGuidelines: string;
      }>('/admin/games/import-templates'),

    buildGameFromBank: (payload: {
      title: string;
      description: string;
      detailed_description?: string;
      template_code: string;
      category?: string;
      grade_from?: number;
      grade_to?: number;
      price?: number;
      question_ids: string[];
    }) =>
      apiRequest<{ success: boolean; game: Game; version: any; message: string }>(
        '/admin/games/build-from-bank',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      ),

    addQuestionsFromBank: (gameId: string, questionIds: string[]) =>
      apiRequest<{
        success: boolean;
        added_count: number;
        total_levels: number;
        message: string;
      }>(`/admin/games/${encodeURIComponent(gameId)}/add-from-bank`, {
        method: 'POST',
        body: JSON.stringify({ question_ids: questionIds }),
      }),

    extractQuestionsToBank: (gameId: string) =>
      apiRequest<{
        success: boolean;
        game_id: string;
        total_game_questions: number;
        extracted_count: number;
        skipped_duplicate_count: number;
        question_ids: string[];
        message: string;
      }>(`/admin/games/${encodeURIComponent(gameId)}/extract-to-bank`, {
        method: 'POST',
      }),

    buildGameFromBlueprint: (
      blueprintId: string,
      overrides?: {
        custom_title?: string;
        description?: string;
        category?: string;
        price?: number;
        grade_from?: number;
        grade_to?: number;
      },
    ) =>
      apiRequest<{
        success: boolean;
        game_id: string;
        title: string;
        levels_count: number;
        version_num: number;
        blueprint_id: string;
        target_engine: string;
        message: string;
      }>(`/admin/games/build-from-blueprint/${encodeURIComponent(blueprintId)}`, {
        method: 'POST',
        body: JSON.stringify(overrides || {}),
      }),

    listUsers: (params?: { role?: string; search?: string }) => {
      const q = new URLSearchParams();
      if (params?.role && params.role !== 'all') q.set('role', params.role);
      if (params?.search) q.set('search', params.search);
      const qs = q.toString();
      return apiRequest<Array<any>>(`/admin/users${qs ? `?${qs}` : ''}`);
    },

    createUser: (data: {
      username: string;
      password: string;
      name: string;
      role?: string;
      grade?: number;
      avatar?: string;
      initial_balance?: number;
    }) =>
      apiRequest<{ success: boolean; message: string; user: any }>('/admin/users', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateUser: (
      userId: string,
      data: {
        name?: string;
        role?: string;
        grade?: number;
        avatar?: string;
        password?: string;
        wallet_balance?: number;
      },
    ) =>
      apiRequest<{ success: boolean; message: string; user: any }>(
        `/admin/users/${encodeURIComponent(userId)}`,
        { method: 'PUT', body: JSON.stringify(data) },
      ),

    deleteUser: (userId: string) =>
      apiRequest<{ success: boolean; message: string }>(
        `/admin/users/${encodeURIComponent(userId)}`,
        { method: 'DELETE' },
      ),

    getGameInventory: (status?: string) => {
      const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
      return apiRequest<Game[]>(`/admin/games/inventory${qs}`);
    },

    listCategories: () => apiRequest<GameCategory[]>('/admin/categories'),

    createCategory: (data: {
      code: string;
      label: string;
      icon?: string;
      description?: string;
      sort_order?: number;
      is_active?: boolean;
    }) =>
      apiRequest<{ success: boolean; message: string; category: GameCategory }>(
        '/admin/categories',
        { method: 'POST', body: JSON.stringify(data) },
      ),

    updateCategory: (
      code: string,
      data: {
        label?: string;
        icon?: string;
        description?: string;
        sort_order?: number;
        is_active?: boolean;
      },
    ) =>
      apiRequest<{ success: boolean; message: string; category: GameCategory }>(
        `/admin/categories/${encodeURIComponent(code)}`,
        { method: 'PUT', body: JSON.stringify(data) },
      ),

    deleteCategory: (code: string) =>
      apiRequest<{ success: boolean; message: string; deactivated?: boolean }>(
        `/admin/categories/${encodeURIComponent(code)}`,
        { method: 'DELETE' },
      ),

    listTopups: (params?: { status?: string; search?: string; limit?: number; offset?: number }) => {
      const q = new URLSearchParams();
      if (params?.status) q.set('status', params.status);
      if (params?.search) q.set('search', params.search);
      if (params?.limit) q.set('limit', String(params.limit));
      if (params?.offset) q.set('offset', String(params.offset));
      const qs = q.toString();
      return apiRequest<AdminTopupListResponse>(`/admin/topups${qs ? `?${qs}` : ''}`);
    },

    approveTopup: (txId: string, note?: string, idempotencyKey?: string) =>
      apiRequest<{
        success: boolean;
        balance: number;
        starsCredited: number;
        bonusCredited: number;
        message: string;
        order: TopupOrder;
      }>(`/admin/topups/${encodeURIComponent(txId)}/approve`, {
        method: 'POST',
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        body: JSON.stringify(note ? { note } : {}),
      }),

    rejectTopup: (txId: string, reason: string) =>
      apiRequest<{ success: boolean; message: string; order: TopupOrder }>(
        `/admin/topups/${encodeURIComponent(txId)}/reject`,
        { method: 'POST', body: JSON.stringify({ reason }) },
      ),
  },

  // ---------- TEACHER & CLASSROOM ----------
  teacher: {
    createClass: (data: { name: string; description?: string; grade?: number | null }) =>
      apiRequest<Classroom>('/teacher/classes', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    listClasses: () =>
      apiRequest<Classroom[]>('/teacher/classes'),

    getClass: (classId: string) =>
      apiRequest<ClassroomDetail>(`/teacher/classes/${encodeURIComponent(classId)}`),

    updateClass: (classId: string, data: { name?: string; description?: string; grade?: number | null; status?: string }) =>
      apiRequest<Classroom>(`/teacher/classes/${encodeURIComponent(classId)}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),

    regenerateClassCode: (classId: string) =>
      apiRequest<{ success: boolean; class_code: string; message: string }>(`/teacher/classes/${encodeURIComponent(classId)}/regenerate-code`, {
        method: 'POST',
      }),

    removeMember: (classId: string, userId: string) =>
      apiRequest<{ success: boolean; message: string }>(`/teacher/classes/${encodeURIComponent(classId)}/members/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      }),

    updateMemberDisplayName: (classId: string, userId: string, displayName: string) =>
      apiRequest<ClassroomMember>(`/teacher/classes/${encodeURIComponent(classId)}/members/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ display_name: displayName }),
      }),

    deleteClass: (classId: string) =>
      apiRequest<{ success: boolean; message: string }>(`/teacher/classes/${encodeURIComponent(classId)}`, {
        method: 'DELETE',
      }),

    getClassMatrix: (classId: string) =>
      apiRequest<any>(`/teacher/classes/${encodeURIComponent(classId)}/matrix`),

    exportClassMatrixCsvUrl: (classId: string) =>
      `${BASE_URL}/teacher/classes/${encodeURIComponent(classId)}/export-matrix`,

    createActivity: (classId: string, data: {
      source_type?: string;
      source_id?: string | null;
      title: string;
      description?: string;
      due_date?: string | null;
      allow_guest?: boolean;
      max_attempts?: number;
      new_game?: any;
    }) =>
      apiRequest<ClassroomActivity>(`/teacher/classes/${encodeURIComponent(classId)}/activities`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    listActivities: (classId: string) =>
      apiRequest<ClassroomActivity[]>(`/teacher/classes/${encodeURIComponent(classId)}/activities`),

    getActivity: (activityId: string) =>
      apiRequest<ClassroomActivityDetail>(`/teacher/activities/${encodeURIComponent(activityId)}`),

    updateActivity: (activityId: string, data: {
      title?: string;
      description?: string;
      due_date?: string | null;
      status?: string;
    }) =>
      apiRequest<ClassroomActivity>(`/teacher/activities/${encodeURIComponent(activityId)}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),

    closeActivity: (activityId: string) =>
      apiRequest<{ success: boolean; message: string }>(`/teacher/activities/${encodeURIComponent(activityId)}/close`, {
        method: 'POST',
      }),

    reopenActivity: (activityId: string) =>
      apiRequest<{ success: boolean; status?: string; message: string }>(`/teacher/activities/${encodeURIComponent(activityId)}/reopen`, {
        method: 'POST',
      }),

    archiveActivity: (activityId: string) =>
      apiRequest<{ success: boolean; status: string; message: string }>(`/teacher/activities/${encodeURIComponent(activityId)}/archive`, {
        method: 'POST',
      }),

    getProgressMatrix: (activityId: string) =>
      apiRequest<ActivityProgressMatrix>(`/teacher/activities/${encodeURIComponent(activityId)}/progress-matrix`),

    gradeParticipant: (activityId: string, userId: string, data: { score?: number; teacher_feedback?: string }) =>
      apiRequest<{ success: boolean; message: string; participant: any }>(
        `/teacher/activities/${encodeURIComponent(activityId)}/grade/${encodeURIComponent(userId)}`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
  },

  // ---------- STUDENT JOIN & ACTIVITIES ----------
  join: {
    previewClass: (code: string) =>
      apiRequest<JoinClassPreview>(`/join/class/${encodeURIComponent(code)}`),

    previewActivity: (code: string) =>
      apiRequest<JoinActivityPreview>(`/join/activity/${encodeURIComponent(code)}`),

    joinClass: (code: string, data?: { display_name?: string }) =>
      apiRequest<{ success: boolean; already_joined: boolean; classroom: any }>(`/join/class/${encodeURIComponent(code)}`, {
        method: 'POST',
        body: JSON.stringify(data || {}),
      }),

    joinActivity: (code: string) =>
      apiRequest<{
        activity_id: string;
        classroom_id: string;
        source_type: string;
        source_id: string;
        title: string;
        template_code?: string;
        levels: any[];
        exam_id?: string | null;
        exam_question_count?: number | null;
        exam_duration_minutes?: number | null;
        participant_id?: string;
        attempt_count?: number;
        max_attempts?: number;
        score?: number;
      }>(`/join/activity/${encodeURIComponent(code)}`, {
        method: 'POST',
      }),

    myClasses: () =>
      apiRequest<any[]>('/student/classrooms'),

    myActivities: () =>
      apiRequest<any[]>('/student/activities'),
  },

  // ---------- STUDENT CLASSROOMS & ACTIVITIES ----------
  student: {
    myClassrooms: () =>
      apiRequest<Array<{
        classroom_id: string;
        class_name: string;
        description?: string;
        grade?: number;
        class_code: string;
        teacher_name: string;
        joined_at: string;
        active_activities_count: number;
      }>>('/student/classrooms'),

    myActivities: () =>
      apiRequest<Array<{
        activity_id: string;
        activity_code: string;
        title: string;
        description?: string;
        source_type: string;
        source_id: string;
        classroom_id: string;
        classroom_name: string;
        teacher_name: string;
        status: string;
        end_at?: string | null;
        my_status: 'not_started' | 'in_progress' | 'completed';
        my_score: number;
        my_attempt_count: number;
        max_attempts?: number | null;
        completed_at?: string | null;
        teacher_feedback?: string | null;
        teacher_graded_at?: string | null;
        exam_id?: string | null;
        exam_question_count?: number | null;
        exam_duration_minutes?: number | null;
        exam_best_score?: number | null;
        exam_latest_score?: number | null;
      }>>('/student/activities'),
  },

  // ---------- EXAM REVIEW (ÔN THI) ----------
  exams: {
    list: (includeArchived = false) =>
      apiRequest<Exam[]>(`/exams${includeArchived ? '?include_archived=true' : ''}`),

    create: (payload: ExamCreatePayload) =>
      apiRequest<ExamDetail>('/exams', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    get: (examId: string) =>
      apiRequest<ExamDetail>(`/exams/${encodeURIComponent(examId)}`),

    update: (examId: string, payload: ExamUpdatePayload) =>
      apiRequest<ExamDetail>(`/exams/${encodeURIComponent(examId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),

    remove: (examId: string) =>
      apiRequest<{ message: string; id: string; status: string }>(`/exams/${encodeURIComponent(examId)}`, {
        method: 'DELETE',
      }),

    bank: (params?: { grade?: number; subject?: string; search?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.grade) qs.set('grade', String(params.grade));
      if (params?.subject) qs.set('subject', params.subject);
      if (params?.search) qs.set('search', params.search);
      if (params?.limit) qs.set('limit', String(params.limit));
      const query = qs.toString();
      return apiRequest<ExamBankList>(`/exams/bank${query ? `?${query}` : ''}`);
    },

    randomBank: (params: {
      count?: number;
      grade?: number;
      subject?: string;
      search?: string;
      exclude_ids?: string[];
    }) => {
      const qs = new URLSearchParams();
      if (params.count) qs.set('count', String(params.count));
      if (params.grade) qs.set('grade', String(params.grade));
      if (params.subject) qs.set('subject', params.subject);
      if (params.search) qs.set('search', params.search);
      if (params.exclude_ids && params.exclude_ids.length > 0) {
        qs.set('exclude_ids', params.exclude_ids.join(','));
      }
      const query = qs.toString();
      return apiRequest<ExamBankList>(`/exams/bank/random${query ? `?${query}` : ''}`);
    },

    classrooms: () =>
      apiRequest<ExamClassroom[]>('/exams/classrooms'),

    assign: (examId: string, payload: ExamAssignPayload) =>
      apiRequest<ExamAssignOut>(`/exams/${encodeURIComponent(examId)}/assign`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),

    assignments: (examId: string) =>
      apiRequest<ExamAssignment[]>(`/exams/${encodeURIComponent(examId)}/assignments`),

    startAttempt: (activityId: string) =>
      apiRequest<ExamAttemptState>(`/exams/activities/${encodeURIComponent(activityId)}/start`, {
        method: 'POST',
      }),

    saveAnswer: (attemptId: string, examQuestionId: string, selectedIndex: number | null) =>
      apiRequest<{ success: boolean; exam_question_id: string; selected_index: number | null; saved_at: string }>(
        `/exams/attempts/${encodeURIComponent(attemptId)}/answer`,
        {
          method: 'PUT',
          body: JSON.stringify({ exam_question_id: examQuestionId, selected_index: selectedIndex }),
        },
      ),

    submitAttempt: (attemptId: string) =>
      apiRequest<ExamAttemptResult>(`/exams/attempts/${encodeURIComponent(attemptId)}/submit`, {
        method: 'POST',
      }),

    getAttempt: (attemptId: string) =>
      apiRequest<ExamAttemptResult>(`/exams/attempts/${encodeURIComponent(attemptId)}`),

    activityResults: (activityId: string) =>
      apiRequest<ExamActivityResults>(`/exams/activities/${encodeURIComponent(activityId)}/results`),
  },

  // ---------- CLASSROOM LIVE (PHASE T12) ----------
  live: {
    createOrGetSession: (activityId: string) =>
      apiRequest<LiveSession>(`/teacher/activities/${encodeURIComponent(activityId)}/live`, {
        method: 'POST',
      }),

    getSession: (sessionId: string) =>
      apiRequest<LiveSession>(`/teacher/live/sessions/${encodeURIComponent(sessionId)}`),

    lookupByCode: (code: string) =>
      apiRequest<{
        session_id: string;
        session_code: string;
        activity_id: string;
        activity_code: string;
        classroom_id: string;
        activity_title: string;
        status: string;
      }>(`/live/lookup/${encodeURIComponent(code)}`),

    getTicket: (sessionId: string) =>
      apiRequest<LiveTicketOut>(`/live/sessions/${encodeURIComponent(sessionId)}/ticket`, {
        method: 'POST',
      }),

    getSnapshot: (sessionId: string) =>
      apiRequest<LiveSnapshot>(`/live/sessions/${encodeURIComponent(sessionId)}/snapshot`),

    startSession: (sessionId: string) =>
      apiRequest<{ success: boolean; status: string }>(`/teacher/live/sessions/${encodeURIComponent(sessionId)}/start`, {
        method: 'POST',
      }),

    pauseSession: (sessionId: string) =>
      apiRequest<{ success: boolean; status: string }>(`/teacher/live/sessions/${encodeURIComponent(sessionId)}/pause`, {
        method: 'POST',
      }),

    resumeSession: (sessionId: string) =>
      apiRequest<{ success: boolean; status: string }>(`/teacher/live/sessions/${encodeURIComponent(sessionId)}/resume`, {
        method: 'POST',
      }),

    endSession: (sessionId: string) =>
      apiRequest<{ success: boolean; status: string; leaderboard: any[] }>(`/teacher/live/sessions/${encodeURIComponent(sessionId)}/end`, {
        method: 'POST',
      }),

    kickStudent: (sessionId: string, userId: string, reason?: string) =>
      apiRequest<{ success: boolean; kicked_user_id: string }>(`/teacher/live/sessions/${encodeURIComponent(sessionId)}/kick`, {
        method: 'POST',
        body: JSON.stringify({ user_id: userId, reason }),
      }),

    broadcast: (sessionId: string, message: string) =>
      apiRequest<{ success: boolean }>(`/teacher/live/sessions/${encodeURIComponent(sessionId)}/broadcast`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      }),
  },

  notifications: {
    list: (limit = 30) =>
      apiRequest<{
        unread_count: number;
        items: Array<{
          id: string;
          type: string;
          title: string;
          message: string;
          link?: string | null;
          reference_type?: string | null;
          reference_id?: string | null;
          is_read: boolean;
          created_at?: string | null;
          read_at?: string | null;
        }>;
      }>(`/notifications?limit=${limit}`),

    markRead: (id: string) =>
      apiRequest<{ success: boolean; unread_count: number }>(
        `/notifications/${encodeURIComponent(id)}/read`,
        { method: 'POST' },
      ),

    markAllRead: () =>
      apiRequest<{ success: boolean; unread_count: number }>('/notifications/read-all', {
        method: 'POST',
      }),
  },
};


