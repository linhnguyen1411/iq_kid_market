export type Role = 'parent' | 'student' | 'teacher' | 'creator' | 'admin';

export interface User {
  id: string;
  username: string;
  name: string;
  role: Role;
  grade: number | null;
  avatar: string;
  xp: number;
  level: number;
  streak: number;
  is_guest?: boolean;
  last_active_date?: string | null;
  parent_id?: string | null;
  email?: string | null;
  phone?: string | null;
  consent_accepted_at?: string | null;
  consent_version?: string | null;
  leaderboard_opt_in?: boolean;
  leaderboard_nickname?: string | null;
}

export interface ChildProfile {
  id: string;
  nickname: string;
  grade: number | null;
  avatar: string;
  xp: number;
  level: number;
  streak: number;
  leaderboard_opt_in: boolean;
  leaderboard_nickname: string | null;
  parent_id: string;
}

export interface SessionFeatures {
  paymentsEnabled?: boolean;
  unlockAll?: boolean;
}

export interface PublicFeatures extends SessionFeatures {
  hotline?: string;
  brandName?: string;
  brandOwner?: string;
}

export interface WalletTransaction {
  id: string;
  amount: number;
  type: string;
  detail: string;
  date?: string;
  created_at?: string;
}

export interface Wallet {
  user_id?: string;
  balance: number;
  transactions: WalletTransaction[];
}

export interface TopupOrderEvent {
  id: number;
  action: string;
  actor_id?: string | null;
  actor_name?: string | null;
  note?: string | null;
  created_at?: string | null;
}

export interface TopupOrder {
  tx_id: string;
  order_code: string;
  user_id: string;
  user_username?: string | null;
  user_name?: string | null;
  user_role?: string | null;
  amount: number;
  cash_amount: number;
  iq_star_amount: number;
  bonus_amount: number;
  total_stars: number;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED' | string;
  payment_reference?: string | null;
  transfer_content?: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at?: string | null;
  completed_at?: string | null;
  confirmed_by?: string | null;
  reviewed_by?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  bank_configured?: boolean;
  qr_url?: string;
  bank_name?: string;
  bank_account?: string;
  account_holder?: string;
  events?: TopupOrderEvent[];
}

export interface TopupTier {
  amount: number;
  stars: number;
  bonus: number;
  total: number;
}

export interface FamilyWallet {
  user_id: string;
  name: string;
  username: string;
  role: string;
  is_child: boolean;
  balance: number;
  transactions: WalletTransaction[];
}

export interface WalletOverview {
  payments_enabled: boolean;
  bank_configured: boolean;
  bank_missing_message?: string | null;
  tiers: TopupTier[];
  wallets: FamilyWallet[];
}

export interface ParentTopupOrdersResponse {
  bank_configured: boolean;
  orders: TopupOrder[];
}

export interface AdminTopupListResponse {
  items: TopupOrder[];
  total: number;
  limit: number;
  offset: number;
  counts: Record<string, number>;
  statuses: string[];
  bank_configured: boolean;
}

export interface UserSession {
  user: User;
  wallet: Wallet;
  purchases: string[];
  children?: ChildProfile[];
  features?: SessionFeatures;
}

export interface Question {
  id: string;
  question_type: string;
  prompt: string;
  points: number;
  data: any;
}

export interface Level {
  id: string;
  level_num: number;
  title: string;
  xp_reward: number;
  coin_reward: number;
  is_free?: boolean;
  isFree?: boolean;
  questions: Question[];
}

export interface Game {
  id: string;
  title: string;
  description: string;
  detailed_description?: string;
  thumbnail: string;
  price: number;
  grade_from: number;
  grade_to: number;
  template_code: string;
  category: string;
  creator_id?: string | null;
  creator_name?: string | null;
  review_status: 'draft' | 'pending_review' | 'approved' | 'rejected';
  review_feedback?: string | null;
  quality_score?: number | null;
  quality_grade?: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR' | null;
  is_published: boolean;
  rating_avg: number;
  plays_count: number;
  is_seed?: boolean;
  level_count?: number;
  total_xp?: number;
  all_levels_free?: boolean;
  free_level_count?: number;
  locked_level_count?: number;
  levels: Level[];
}

export interface QualityDimension {
  name: string;
  dimension_key: string;
  score: number;
  max_score: number;
  status: 'pass' | 'warning' | 'fail';
  issues: string[];
}

export interface QualityReportOut {
  game_id?: string;
  title?: string;
  total_score: number;
  max_score: number;
  grade: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'POOR';
  is_publishable: boolean;
  summary: string;
  dimensions: QualityDimension[];
  recommendations: string[];
  stats?: Record<string, any>;
}

export interface DuplicateCandidateOut {
  game_id: string;
  title: string;
  creator_id?: string | null;
  creator_name?: string | null;
  similarity: number;
  similarity_percent: number;
  common_count: number;
  total_target_questions: number;
  total_candidate_questions: number;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface DuplicateCheckOut {
  game_id?: string;
  title?: string;
  has_duplicate_risk: boolean;
  max_similarity: number;
  max_similarity_percent: number;
  overall_risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  candidates: DuplicateCandidateOut[];
}

export interface AiBatchGenerateQuestionsIn {
  topic: string;
  template_code: string;
  count?: number;
  grade?: number;
  category?: string;
  save_to_bank?: boolean;
}

export interface VerifiedQuestionItem {
  index: number;
  question_type: string;
  prompt: string;
  data: Record<string, any>;
  is_verified: boolean;
  error_message?: string | null;
  content_hash?: string | null;
  normalized_hash?: string | null;
  saved_question_id?: string | null;
}

export interface AiBatchGenerateQuestionsOut {
  success: boolean;
  topic: string;
  template_code: string;
  total_requested: number;
  total_generated: number;
  total_verified: number;
  saved_to_bank_count: number;
  items: VerifiedQuestionItem[];
}


export interface GameCategory {
  code: string;
  label: string;
  icon?: string;
  description?: string | null;
  sort_order: number;
  is_active: boolean;
  game_count?: number;
}

export interface Achievement {
  id: string;
  badge_code: string;
  title: string;
  description: string;
  icon: string;
  condition_type?: string;
  condition_threshold?: number;
  coin_reward?: number;
  xp_reward?: number;
  xp_bonus?: number;
  unlocked?: boolean;
  unlocked_at?: string;
  progress_percent?: number;
}

export interface ScratchLesson {
  id: string;
  course_id?: string;
  lesson_num: number;
  title: string;
  description: string;
  mission_prompt: string;
  initial_blocks: any;
  target_block_sequence?: string[] | string | null;
  simulation_scene: any;
  xp_reward: number;
  coin_reward: number;
  hint_text?: string;
  engine_type?: 'algorithm_maze' | 'scratch_studio' | 'block_sequence' | 'block_quiz' | 'block_predict' | 'block_debug' | 'stage_story';
  content?: string;
  start_scene_json?: string;
  stage_config?: any;
  goal?: string | null;
  hints?: string[] | null;
  lesson_code?: string | null;
  status?: string;
  grade_level?: number | null;
  isLocked?: boolean;
  lockReason?: 'need_purchase' | 'need_previous' | null;
  completed?: boolean;
  stars?: number;
}

export interface ScratchCourse {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  grade_level: number;
  difficulty: string;
  course_type?: 'algorithm_maze' | 'scratch_studio' | 'stage_story';
  price?: number;
  isPurchased?: boolean;
  lessons_count?: number;
  total_lessons?: number;
  completedLessons?: number;
  progressPercent?: number;
  lessons: ScratchLesson[];
  completed_lessons_count?: number;
  is_completed?: boolean;
}

export interface LeaderboardItem {
  id?: string;
  userId?: string;
  name: string;
  username: string;
  avatar: string;
  role?: string;
  grade: number | null;
  level: number;
  xp?: number;
  score: number;
  streak: number;
  rank?: number;
  gameId?: string;
  date?: string;
}

export interface GameSalesBreakdown {
  gameId: string;
  title: string;
  thumbnail?: string;
  price: number;
  salesCount: number;
  creatorEarnings: number;
  playsCount: number;
  reviewStatus?: string;
}

export interface AdminStats {
  totalUsers: number;
  totalGames: number;
  totalRevenue: number;
  attemptsCount: number;
  customGamesCount: number;
  usersList: User[];
  isCreatorScope?: boolean;
  creatorId?: string;
  gameBreakdown?: GameSalesBreakdown[];
}

export interface ScratchProjectSummary {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  thumbnail: string;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export interface ScratchProject extends ScratchProjectSummary {
  project_data: {
    title?: string;
    sprite?: {
      x: number;
      y: number;
      direction: number;
      size: number;
      visible: boolean;
    };
    blocklyXml?: string;
    blocks?: any[];
    telemetry?: any;
    [key: string]: any;
  } | any;
}

export interface ScratchSkillMasteryItem {
  skill: string;
  title: string;
  mastery_percent: number;
  level_required: number;
}

export interface ScratchBadgeItem {
  id: string;
  title: string;
  description?: string | null;
  icon: string;
  badge_code: string;
  xp_bonus: number;
  unlocked: boolean;
  unlocked_at?: string | null;
}

export interface ScratchAnalytics {
  total_completed_lessons: number;
  total_curriculum_lessons: number;
  completion_rate: number;
  total_stars: number;
  total_projects: number;
  streak_days: number;
  xp_earned: number;
  skills_mastery: ScratchSkillMasteryItem[];
  badges: ScratchBadgeItem[];
}

export interface Classroom {
  id: string;
  teacher_id: string;
  name: string;
  description?: string | null;
  grade?: number | null;
  class_code: string;
  status: string;
  created_at: string;
  member_count?: number;
  active_activities_count?: number;
}

export interface ClassroomMember {
  id: string;
  classroom_id: string;
  user_id: string;
  display_name: string;
  role?: string;
  status: string;
  join_method?: string;
  joined_at: string;
  username?: string | null;
  is_guest?: boolean;
  user?: User | null;
}

export interface ClassroomActivity {
  id: string;
  classroom_id: string;
  creator_id?: string;
  teacher_id?: string;
  source_type: string;
  source_id: string;
  snapshot_version_id?: string | null;
  title: string;
  description?: string | null;
  activity_code: string;
  status: string;
  start_at?: string | null;
  end_at?: string | null;
  due_date?: string | null;
  allow_guest: boolean;
  leaderboard_enabled?: boolean;
  max_attempts: number;
  created_at: string;
  participant_count?: number;
  completed_count?: number;
  average_score?: number;
  game_thumbnail?: string | null;
}

export interface ActivityParticipant {
  id: string;
  activity_id: string;
  classroom_id?: string;
  user_id: string;
  display_name: string;
  status: 'joined' | 'in_progress' | 'completed' | string;
  score: number;
  best_score?: number | null;
  latest_score?: number | null;
  stars?: number;
  attempt_count: number;
  first_joined_at?: string;
  first_attempt_at?: string | null;
  last_attempt_at?: string | null;
  completed_at?: string | null;
  is_guest?: boolean;
}

export interface ActivityProgressItem {
  user_id: string;
  display_name: string;
  username?: string | null;
  is_guest: boolean;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | string;
  best_score?: number | null;
  latest_score?: number | null;
  attempt_count: number;
  first_attempt_at?: string | null;
  last_attempt_at?: string | null;
  completed_at?: string | null;
}

export interface ActivityProgressMatrix {
  activity_id: string;
  activity_title: string;
  classroom_id: string;
  classroom_name: string;
  max_attempts: number;
  total_students: number;
  completed_count: number;
  in_progress_count: number;
  not_started_count: number;
  average_score: number;
  items: ActivityProgressItem[];
}

export interface ClassroomDetail extends Classroom {
  members: ClassroomMember[];
  activities: ClassroomActivity[];
}

export interface ClassroomActivityDetail {
  activity: ClassroomActivity;
  classroom_name?: string;
  teacher_name?: string;
  participants: ActivityParticipant[];
  game_preview?: {
    id: string;
    title: string;
    template_code?: string;
    thumbnail?: string;
    total_levels?: number;
  } | null;
}

export interface JoinClassPreview {
  class_name: string;
  teacher_name: string;
  grade?: number | null;
  description?: string | null;
}

export interface JoinActivityPreview {
  activity_code?: string;
  title?: string;
  activity_title: string;
  description?: string | null;
  class_name: string;
  teacher_name: string;
  source_type: string;
  source_id: string;
  template_code?: string | null;
  game_title?: string | null;
  game_thumbnail?: string | null;
  exam_id?: string | null;
  exam_question_count?: number | null;
  exam_duration_minutes?: number | null;
  allow_guest: boolean;
  max_attempts?: number;
  end_at?: string | null;
  status: string;
}

// ==================== CLASSROOM LIVE (PHASE T12) ====================
export type LiveSessionStatus = 'waiting' | 'live' | 'paused' | 'ended';

export interface LiveSession {
  id: string;
  activity_id: string;
  classroom_id: string;
  teacher_id: string;
  session_code: string;
  status: LiveSessionStatus;
  current_level_num: number;
  settings?: Record<string, any>;
  started_at?: string | null;
  ended_at?: string | null;
  created_at: string;
  activity_title?: string | null;
  classroom_name?: string | null;
}

export interface LiveParticipantProgress {
  user_id: string;
  display_name: string;
  avatar?: string | null;
  score: number;
  current_level: number;
  last_active?: string | null;
  status: 'joined' | 'in_progress' | 'completed' | 'kicked' | string;
  online: boolean;
}

export interface LiveLeaderboardItem {
  user_id: string;
  display_name: string;
  avatar?: string | null;
  score: number;
  attempt_count: number;
  status: string;
  completed_at?: string | null;
  online?: boolean;
}

export interface LiveSnapshot {
  session: LiveSession;
  participants: LiveParticipantProgress[];
  leaderboard: LiveLeaderboardItem[];
  current_level_num: number;
  online_count: number;
  server_time: string;
}

export interface LiveTicketOut {
  ticket: string;
  expires_in: number;
  session_id: string;
  ws_url: string;
}

export interface LiveEventEnvelope<T = any> {
  type: string;
  session_id: string;
  seq: number;
  timestamp: string;
  data: T;
}

// ==================== EXAM REVIEW (ÔN THI) ====================

export type ExamSlotDraft =
  | {
      key: string;
      kind: 'manual';
      prompt: string;
      options: string[];
      answerIndex: number | null;
      explanation: string;
    }
  | {
      key: string;
      kind: 'bank';
      bankId: string;
      prompt: string;
      options: string[];
      answerIndex: number;
      explanation: string;
    };

export interface ExamQuestionInput {
  bank_question_id?: string | null;
  prompt?: string | null;
  options?: string[] | null;
  answer_index?: number | null;
  explanation?: string | null;
  points?: number;
}

export interface ExamQuestion {
  id: string;
  order_num: number;
  source: 'manual' | 'bank' | string;
  bank_question_id?: string | null;
  prompt: string;
  options: string[];
  answer_index: number;
  explanation?: string | null;
  points: number;
}

export interface Exam {
  id: string;
  title: string;
  description?: string | null;
  subject?: string | null;
  grade?: number | null;
  creator_id?: string | null;
  creator_name?: string | null;
  duration_minutes: number;
  question_count: number;
  status: string;
  assigned_count: number;
  created_at: string;
  updated_at: string;
}

export interface ExamDetail extends Exam {
  questions: ExamQuestion[];
}

export interface ExamBankItem {
  id: string;
  prompt: string;
  options: string[];
  answer_index: number;
  explanation?: string | null;
  grade?: number | null;
  subject?: string | null;
  topic?: string | null;
  difficulty: number;
  engine_code: string;
  creator_id?: string | null;
}

export interface ExamBankList {
  items: ExamBankItem[];
  total: number;
}

export interface ExamCreatePayload {
  title: string;
  description?: string | null;
  subject?: string | null;
  grade?: number | null;
  questions: ExamQuestionInput[];
  save_to_bank?: boolean;
}

export interface ExamUpdatePayload {
  title?: string;
  description?: string | null;
  subject?: string | null;
  grade?: number | null;
  questions?: ExamQuestionInput[];
  save_to_bank?: boolean;
}

export interface ExamAssignPayload {
  classroom_id: string;
  title?: string;
  description?: string;
  allow_guest?: boolean;
  max_attempts?: number;
  end_at?: string | null;
}

export interface ExamAssignOut {
  activity_id: string;
  activity_code: string;
  classroom_id: string;
  classroom_name: string;
  exam_id: string;
  title: string;
  status: string;
  allow_guest: boolean;
  max_attempts: number;
  end_at?: string | null;
}

export interface ExamClassroom {
  id: string;
  name: string;
  class_code: string;
  grade?: number | null;
  status: string;
  teacher_id: string;
  teacher_name?: string | null;
  member_count: number;
}

export interface ExamAssignment {
  activity_id: string;
  activity_code: string;
  classroom_id: string;
  classroom_name: string;
  exam_id: string;
  title: string;
  description?: string | null;
  status: string;
  allow_guest: boolean;
  max_attempts: number;
  end_at?: string | null;
  created_at: string;
  submitted_count: number;
  total_students: number;
}

export interface ExamTakeQuestion {
  id: string;
  order_num: number;
  prompt: string;
  options: string[];
  selected_index: number | null;
}

export interface ExamQuestionReview {
  id: string;
  order_num: number;
  prompt: string;
  options: string[];
  correct_index: number;
  selected_index: number | null;
  is_correct: boolean;
  explanation?: string | null;
}

export interface ExamAttemptResult {
  attempt_id: string;
  exam_id: string;
  activity_id?: string | null;
  title: string;
  status: string;
  question_count: number;
  correct_count: number;
  score: number;
  duration_minutes: number;
  started_at: string;
  expires_at: string;
  submitted_at?: string | null;
  auto_submitted: boolean;
  time_spent_sec: number;
  attempts_used: number;
  max_attempts: number;
  can_retry: boolean;
  review: ExamQuestionReview[];
}

export interface ExamAttemptState {
  attempt_id: string;
  exam_id: string;
  activity_id?: string | null;
  title: string;
  status: 'in_progress' | 'submitted' | string;
  duration_minutes: number;
  question_count: number;
  started_at: string;
  expires_at: string;
  server_time: string;
  attempts_used: number;
  max_attempts: number;
  questions: ExamTakeQuestion[];
  result?: ExamAttemptResult | null;
}

export interface ExamAttemptSummary {
  attempt_id: string;
  status: string;
  started_at: string;
  submitted_at?: string | null;
  correct_count: number;
  score: number;
  auto_submitted: boolean;
}

export interface ExamActivityResultItem {
  user_id: string;
  display_name: string;
  username?: string | null;
  is_guest: boolean;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'SUBMITTED' | string;
  best_score?: number | null;
  latest_score?: number | null;
  attempt_count: number;
  last_attempt_at?: string | null;
  submitted_at?: string | null;
  attempts: ExamAttemptSummary[];
}

export interface ExamActivityResults {
  activity_id: string;
  activity_title: string;
  activity_code: string;
  activity_status: string;
  exam_id: string;
  exam_title: string;
  question_count: number;
  duration_minutes: number;
  classroom_id: string;
  classroom_name: string;
  max_attempts: number;
  total_students: number;
  submitted_count: number;
  in_progress_count: number;
  not_started_count: number;
  average_best_score: number;
  items: ExamActivityResultItem[];
}



