import React, { useState, useEffect } from 'react';
import { X, Sparkles, Copy, Check, Plus, Trash2, BookOpen, Gamepad2, RefreshCw } from 'lucide-react';
import { Classroom, ClassroomActivity, Game } from '../../types';
import { api } from '../../services/api';
import { playSynthSound } from '../../components/game-engines/soundUtils';

interface CreateActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (activity: ClassroomActivity) => void;
  classrooms: Classroom[];
  games: Game[];
  preselectedClassId?: string;
  preselectedGameId?: string;
}

// 4 Môn học chính trong chương trình giáo dục Việt Nam
type SubjectCode = 'math' | 'vietnamese' | 'english' | 'iq';

interface SubjectConfig {
  code: SubjectCode;
  label: string;
  shortLabel: string;
  icon: string;
  color: string;
  badgeBg: string;
  defaultTitle: string;
  teacherNote: string;
  formats: {
    id: string;
    engineType: 'quiz' | 'matching' | 'sequence';
    title: string;
    desc: string;
    badge: string;
  }[];
}

const SUBJECT_CONFIGS: Record<SubjectCode, SubjectConfig> = {
  math: {
    code: 'math',
    label: 'Toán Học',
    shortLabel: 'Môn Toán',
    icon: '🔢',
    color: 'from-blue-600 to-indigo-600',
    badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',
    defaultTitle: 'Bài tập Toán: Ôn tập phép tính & tính nhẩm nhanh',
    teacherNote: 'Các con tính toán cẩn thận ra nháp trước khi chọn đáp án nhé!',
    formats: [
      {
        id: 'math_quiz',
        engineType: 'quiz',
        title: 'Trắc nghiệm tính toán & đố vui',
        desc: 'Phép cộng, trừ, nhân, chia, hình học & toán đố',
        badge: 'Trắc nghiệm 4 đáp án',
      },
      {
        id: 'math_seq',
        engineType: 'sequence',
        title: 'Điền số theo quy luật dãy số',
        desc: 'Tìm số thích hợp điền vào dấu (?) trong dãy số',
        badge: 'Quy luật logic',
      },
      {
        id: 'math_match',
        engineType: 'matching',
        title: 'Nối phép tính với kết quả đúng',
        desc: 'Ghép đôi các phép tính ở cột trái với kết quả cột phải',
        badge: 'Nối cặp kết quả',
      },
    ],
  },
  vietnamese: {
    code: 'vietnamese',
    label: 'Tiếng Việt',
    shortLabel: 'Tiếng Việt',
    icon: '📖',
    color: 'from-amber-600 to-rose-600',
    badgeBg: 'bg-amber-50 text-amber-800 border-amber-200',
    defaultTitle: 'Bài tập Tiếng Việt: Luyện từ và câu & Phân biệt chính tả',
    teacherNote: 'Các em chú ý đọc kỹ câu văn và phân biệt đúng phụ âm chính tả nhé.',
    formats: [
      {
        id: 'viet_quiz',
        engineType: 'quiz',
        title: 'Trắc nghiệm chính tả & từ loại',
        desc: 'Phân biệt ch/tr, s/x, d/gi, tìm từ chỉ sự vật, hoạt động',
        badge: 'Trắc nghiệm ngôn ngữ',
      },
      {
        id: 'viet_match',
        engineType: 'matching',
        title: 'Nối từ đồng nghĩa / trái nghĩa',
        desc: 'Ghép cặp các cặp từ tương phản hoặc tương đồng ngữ nghĩa',
        badge: 'Ghép cặp từ vựng',
      },
      {
        id: 'viet_idiom',
        engineType: 'quiz',
        title: 'Điền từ vào ca dao, tục ngữ',
        desc: 'Điền từ còn thiếu vào câu thành ngữ, ca dao tục ngữ Việt Nam',
        badge: 'Ca dao tục ngữ',
      },
    ],
  },
  english: {
    code: 'english',
    label: 'Tiếng Anh',
    shortLabel: 'Tiếng Anh',
    icon: '🇬🇧',
    color: 'from-emerald-600 to-teal-600',
    badgeBg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    defaultTitle: 'Bài tập Tiếng Anh: Unit 1 - Vocabulary & Daily Phrases',
    teacherNote: 'Read the words carefully and practice saying them out loud!',
    formats: [
      {
        id: 'eng_quiz',
        engineType: 'quiz',
        title: 'Vocabulary & Grammar Quiz',
        desc: 'Trắc nghiệm từ vựng, màu sắc, động vật, ngữ pháp cơ bản',
        badge: 'Trắc nghiệm tiếng Anh',
      },
      {
        id: 'eng_vocab_match',
        engineType: 'matching',
        title: 'Nối từ vựng Anh ↔ Việt (kèm hình)',
        desc: 'Ghép từ tiếng Anh với nghĩa tiếng Việt hoặc biểu tượng tương ứng',
        badge: 'Nối từ vựng song ngữ',
      },
      {
        id: 'eng_dialogue_match',
        engineType: 'matching',
        title: 'Ghép câu hỏi & câu đáp giao tiếp',
        desc: 'Ghép câu hỏi thường gặp với câu trả lời hội thoại phù hợp',
        badge: 'Mẫu câu giao tiếp',
      },
    ],
  },
  iq: {
    code: 'iq',
    label: 'Logic & IQ Não Bộ',
    shortLabel: 'Tư duy IQ',
    icon: '🧠',
    color: 'from-purple-600 to-pink-600',
    badgeBg: 'bg-purple-50 text-purple-800 border-purple-200',
    defaultTitle: 'Bài tập IQ: Thử thách tư duy logic & suy luận thông minh',
    teacherNote: 'Hãy quan sát thật tinh mắt các quy luật trước khi đưa ra đáp án!',
    formats: [
      {
        id: 'iq_quiz',
        engineType: 'quiz',
        title: 'Trắc nghiệm tư duy & loại suy',
        desc: 'Tìm hình/vật khác biệt, suy luận logic ngày tháng & tương quan',
        badge: 'Suy luận tư duy',
      },
      {
        id: 'iq_seq',
        engineType: 'sequence',
        title: 'Quy luật chuỗi hình & ký tự logic',
        desc: 'Phát hiện quy luật biến đổi chuỗi hình ảnh hoặc dãy ký tự',
        badge: 'Dãy quy luật',
      },
      {
        id: 'iq_match',
        engineType: 'matching',
        title: 'Ghép cặp tương quan & nhân quả',
        desc: 'Ghép nối các mối quan hệ nguyên nhân - kết quả trong tự nhiên',
        badge: 'Liên tưởng nhân quả',
      },
    ],
  },
};

// Dữ liệu mẫu chuẩn sư phạm Việt Nam theo từng dạng bài
interface QuizDraftItem {
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
}

interface MatchingDraftItem {
  left: string;
  right: string;
}

const PRESET_DATA: Record<string, {
  quizQuestions?: QuizDraftItem[];
  matchingPairs?: MatchingDraftItem[];
  sequenceText?: string;
  sequenceOptions?: string[];
  sequenceAnswer?: string;
  sequenceExplanation?: string;
}> = {
  // 1. TOÁN HỌC
  math_quiz: {
    quizQuestions: [
      {
        prompt: '15 + 25 = ?',
        options: ['40', '35', '50', '45'],
        answer: '40',
        explanation: '15 + 25 = 40. Học sinh cộng hàng đơn vị 5+5=10 viết 0 nhớ 1, cộng hàng chục 1+2+1=4.',
      },
      {
        prompt: 'Hình nào dưới đây có đúng 3 cạnh và 3 góc?',
        options: ['Hình tam giác', 'Hình vuông', 'Hình chữ nhật', 'Hình thoi'],
        answer: 'Hình tam giác',
        explanation: 'Hình tam giác có đúng 3 cạnh và 3 góc.',
      },
      {
        prompt: 'Số liền sau của số 49 là số nào?',
        options: ['50', '48', '51', '60'],
        answer: '50',
        explanation: 'Số liền sau của 49 là 49 + 1 = 50.',
      },
    ],
  },
  math_seq: {
    sequenceText: '2, 4, 6, 8, ?',
    sequenceOptions: ['10', '9', '12', '14'],
    sequenceAnswer: '10',
    sequenceExplanation: 'Quy luật cộng 2 liên tiếp: 2+2=4, 4+2=6, 6+2=8, 8+2=10.',
  },
  math_match: {
    matchingPairs: [
      { left: '7 + 8', right: '15' },
      { left: '9 x 3', right: '27' },
      { left: '100 - 35', right: '65' },
      { left: '6 x 4', right: '24' },
    ],
  },

  // 2. TIẾNG VIỆT
  viet_quiz: {
    quizQuestions: [
      {
        prompt: 'Từ nào sau đây viết ĐÚNG chính tả?',
        options: ['Trân trọng', 'Chân trọng', 'Trân chọng', 'Chân chọng'],
        answer: 'Trân trọng',
        explanation: '"Trân trọng" viết bằng "tr", có nghĩa là quý trọng, bày tỏ thái độ tôn kính.',
      },
      {
        prompt: 'Trong các từ sau, từ nào là từ chỉ HOẠT ĐỘNG?',
        options: ['Chạy nhảy', 'Bàn ghế', 'Xanh ngắt', 'Cây phượng'],
        answer: 'Chạy nhảy',
        explanation: '"Chạy nhảy" là từ chỉ hoạt động của con người hoặc con vật.',
      },
      {
        prompt: 'Điền âm đầu "s" hoặc "x" thích hợp vào chỗ trống: "Buổi ...áng mai"',
        options: ['s', 'x', 'c', 'k'],
        answer: 's',
        explanation: 'Viết đúng chính tả là "buổi sáng".',
      },
    ],
  },
  viet_match: {
    matchingPairs: [
      { left: 'Chăm chỉ', right: 'Lười biếng' },
      { left: 'Dũng cảm', right: 'Nhút nhát' },
      { left: 'Thật thà', right: 'Gian dối' },
      { left: 'Sáng sủa', right: 'Tối tăm' },
    ],
  },
  viet_idiom: {
    quizQuestions: [
      {
        prompt: 'Điền từ còn thiếu vào câu tục ngữ: "Học thầy không tày học ___"',
        options: ['bạn', 'anh', 'chị', 'mẹ'],
        answer: 'bạn',
        explanation: '"Học thầy không tày học bạn" khuyên chúng ta nên học hỏi thêm từ bạn bè bè bạn xung quanh.',
      },
      {
        prompt: 'Điền từ còn thiếu: "Uống nước nhớ ___"',
        options: ['nguồn', 'sông', 'biển', 'suối'],
        answer: 'nguồn',
        explanation: 'Thành ngữ "Uống nước nhớ nguồn" nhắc nhở lòng biết ơn cội nguồn, tổ tiên.',
      },
      {
        prompt: 'Điền từ còn thiếu: "Có công mài sắt, có ngày nên ___"',
        options: ['kim', 'dao', 'kéo', 'búa'],
        answer: 'kim',
        explanation: '"Có công mài sắt, có ngày nên kim" khuyên chúng ta kiên trì, nhẫn nại sẽ thành công.',
      },
    ],
  },

  // 3. TIẾNG ANH
  eng_quiz: {
    quizQuestions: [
      {
        prompt: 'What color is the sun?',
        options: ['Yellow', 'Blue', 'Green', 'Black'],
        answer: 'Yellow',
        explanation: 'The sun is yellow and shining bright in the sky!',
      },
      {
        prompt: 'Choose the correct word: "She ___ a good student."',
        options: ['is', 'are', 'am', 'be'],
        answer: 'is',
        explanation: 'With subject "She", we use the verb "is".',
      },
      {
        prompt: 'Which animal can FLY in the sky?',
        options: ['Bird', 'Dog', 'Cat', 'Fish'],
        answer: 'Bird',
        explanation: 'A bird has wings and can fly in the sky.',
      },
    ],
  },
  eng_vocab_match: {
    matchingPairs: [
      { left: 'Apple 🍎', right: 'Quả táo' },
      { left: 'Cat 🐱', right: 'Con mèo' },
      { left: 'Book 📚', right: 'Quyển sách' },
      { left: 'School 🏫', right: 'Trường học' },
    ],
  },
  eng_dialogue_match: {
    matchingPairs: [
      { left: 'How are you?', right: 'I am fine, thank you.' },
      { left: 'What is your name?', right: 'My name is Nam.' },
      { left: 'How old are you?', right: 'I am 8 years old.' },
      { left: 'Nice to meet you!', right: 'Nice to meet you, too!' },
    ],
  },

  // 4. LOGIC & IQ
  iq_quiz: {
    quizQuestions: [
      {
        prompt: 'Con vật nào dưới đây KHÔNG sống dưới nước?',
        options: ['Gà con 🐥', 'Cá heo 🐬', 'Tôm càng 🦐', 'Bạch tuộc 🐙'],
        answer: 'Gà con 🐥',
        explanation: 'Gà con là động vật sống trên cạn, các con vật còn lại đều sống dưới nước.',
      },
      {
        prompt: 'Nếu hôm nay là Thứ Tư, thì 3 ngày nữa sẽ là Thứ mấy?',
        options: ['Thứ Bảy', 'Thứ Sáu', 'Chủ Nhật', 'Thứ Năm'],
        answer: 'Thứ Bảy',
        explanation: 'Thứ Tư + 1 ngày = Thứ Năm, + 2 ngày = Thứ Sáu, + 3 ngày = Thứ Bảy.',
      },
    ],
  },
  iq_seq: {
    sequenceText: 'Hình tròn, Hình vuông, Hình tròn, ?',
    sequenceOptions: ['Hình vuông', 'Hình tròn', 'Hình tam giác', 'Hình ngôi sao'],
    sequenceAnswer: 'Hình vuông',
    sequenceExplanation: 'Quy luật lặp đan xen: Tròn -> Vuông -> Tròn -> Vuông.',
  },
  iq_match: {
    matchingPairs: [
      { left: 'Hạt mầm 🌱', right: 'Cây xanh to lớn 🌳' },
      { left: 'Con tằm 🐛', right: 'Bướm xinh rực rỡ 🦋' },
      { left: 'Mặt trời mọc ☀️', right: 'Ban ngày tươi sáng 🌅' },
      { left: 'Mặt trăng sao 🌙', right: 'Ban đêm tĩnh lặng 🌌' },
    ],
  },
};

export const CreateActivityModal: React.FC<CreateActivityModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  classrooms,
  games,
  preselectedClassId,
  preselectedGameId,
}) => {
  // Mode: browse existing games vs author new exercise directly
  const [mode, setMode] = useState<'author' | 'browse'>('author');

  const [selectedClassId, setSelectedClassId] = useState(preselectedClassId || classrooms[0]?.id || '');
  const [selectedGameId, setSelectedGameId] = useState(preselectedGameId || games[0]?.id || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [allowGuest, setAllowGuest] = useState(true);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Authoring: Subject and Format
  const [selectedSubject, setSelectedSubject] = useState<SubjectCode>('math');
  const [selectedFormatId, setSelectedFormatId] = useState<string>('math_quiz');

  // Exercise drafts state
  const [quizQuestions, setQuizQuestions] = useState<QuizDraftItem[]>(PRESET_DATA.math_quiz.quizQuestions || []);
  const [matchingPairs, setMatchingPairs] = useState<MatchingDraftItem[]>(PRESET_DATA.math_match.matchingPairs || []);
  const [sequenceText, setSequenceText] = useState(PRESET_DATA.math_seq.sequenceText || '2, 4, 6, 8, ?');
  const [sequenceOptions, setSequenceOptions] = useState<string[]>(PRESET_DATA.math_seq.sequenceOptions || ['10', '9', '12', '14']);
  const [sequenceAnswer, setSequenceAnswer] = useState(PRESET_DATA.math_seq.sequenceAnswer || '10');
  const [sequenceExplanation, setSequenceExplanation] = useState(PRESET_DATA.math_seq.sequenceExplanation || '');

  // Success state for displaying code & share link
  const [createdActivity, setCreatedActivity] = useState<ClassroomActivity | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Keep classroom selection synced
  useEffect(() => {
    if (preselectedClassId) setSelectedClassId(preselectedClassId);
    if (preselectedGameId) setSelectedGameId(preselectedGameId);
  }, [preselectedClassId, preselectedGameId]);

  // Load preset data when changing format
  const loadPreset = (formatId: string, subjectCode: SubjectCode) => {
    const preset = PRESET_DATA[formatId];
    if (preset) {
      if (preset.quizQuestions) setQuizQuestions([...preset.quizQuestions]);
      if (preset.matchingPairs) setMatchingPairs([...preset.matchingPairs]);
      if (preset.sequenceText) {
        setSequenceText(preset.sequenceText);
        setSequenceOptions([...(preset.sequenceOptions || [])]);
        setSequenceAnswer(preset.sequenceAnswer || '');
        setSequenceExplanation(preset.sequenceExplanation || '');
      }
    }
    const subConf = SUBJECT_CONFIGS[subjectCode];
    setTitle(subConf.defaultTitle);
    setDescription(subConf.teacherNote);
  };

  // When subject changes, switch to first format of that subject and load presets
  const handleSelectSubject = (subCode: SubjectCode) => {
    setSelectedSubject(subCode);
    const subConf = SUBJECT_CONFIGS[subCode];
    const firstFormat = subConf.formats[0];
    setSelectedFormatId(firstFormat.id);
    loadPreset(firstFormat.id, subCode);
  };

  // When format changes within current subject
  const handleSelectFormat = (formatId: string) => {
    setSelectedFormatId(formatId);
    loadPreset(formatId, selectedSubject);
  };

  // Sync title when browsing existing games
  useEffect(() => {
    if (mode === 'browse') {
      const game = games.find((g) => g.id === selectedGameId);
      if (game) {
        setTitle(`Bài tập: ${game.title}`);
        setDescription(game.description || '');
      }
    } else if (!title) {
      const subConf = SUBJECT_CONFIGS[selectedSubject];
      setTitle(subConf.defaultTitle);
      setDescription(subConf.teacherNote);
    }
  }, [selectedGameId, games, mode, selectedSubject]);

  if (!isOpen) return null;

  const currentClassroom = classrooms.find((c) => c.id === selectedClassId) || classrooms[0];
  const activeSubjectConf = SUBJECT_CONFIGS[selectedSubject];
  const activeFormatConf = activeSubjectConf.formats.find((f) => f.id === selectedFormatId) || activeSubjectConf.formats[0];

  // Helper functions for Quiz questions
  const handleAddQuizQuestion = () => {
    setQuizQuestions([
      ...quizQuestions,
      {
        prompt: `Câu hỏi số ${quizQuestions.length + 1}:`,
        options: ['Phương án A', 'Phương án B', 'Phương án C', 'Phương án D'],
        answer: 'Phương án A',
        explanation: 'Học sinh đọc kỹ đề bài và áp dụng kiến thức để giải.',
      },
    ]);
  };

  const handleRemoveQuizQuestion = (idx: number) => {
    if (quizQuestions.length <= 1) return;
    setQuizQuestions(quizQuestions.filter((_, i) => i !== idx));
  };

  const handleUpdateQuizQuestion = (idx: number, field: keyof QuizDraftItem, value: any) => {
    const updated = [...quizQuestions];
    updated[idx] = { ...updated[idx], [field]: value };
    setQuizQuestions(updated);
  };

  const handleUpdateQuizOption = (qIdx: number, optIdx: number, val: string) => {
    const updated = [...quizQuestions];
    const oldAnswer = updated[qIdx].answer;
    const oldOptVal = updated[qIdx].options[optIdx];
    const newOptions = [...updated[qIdx].options];
    newOptions[optIdx] = val;
    updated[qIdx].options = newOptions;
    if (oldAnswer === oldOptVal) {
      updated[qIdx].answer = val;
    }
    setQuizQuestions(updated);
  };

  // Helper functions for Matching pairs
  const handleAddMatchingPair = () => {
    setMatchingPairs([...matchingPairs, { left: '', right: '' }]);
  };

  const handleRemoveMatchingPair = (idx: number) => {
    if (matchingPairs.length <= 2) return;
    setMatchingPairs(matchingPairs.filter((_, i) => i !== idx));
  };

  const handleUpdateMatchingPair = (idx: number, side: 'left' | 'right', val: string) => {
    const updated = [...matchingPairs];
    updated[idx] = { ...updated[idx], [side]: val };
    setMatchingPairs(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId) {
      setError('Vui lòng chọn lớp học tiếp nhận bài tập.');
      return;
    }
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề bài tập.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let payload: any = {
        title: title.trim(),
        description: description.trim() || undefined,
        due_date: dueDate ? new Date(dueDate).toISOString() : null,
        allow_guest: allowGuest,
        max_attempts: maxAttempts,
      };

      if (mode === 'browse') {
        if (!selectedGameId) {
          setError('Vui lòng chọn trò chơi từ kho game.');
          setLoading(false);
          return;
        }
        payload.source_type = 'game';
        payload.source_id = selectedGameId;
      } else {
        // Author mode: map to engine type ('quiz' | 'matching' | 'sequence')
        const engineType = activeFormatConf.engineType;
        let levels: any[] = [];

        if (engineType === 'quiz') {
          for (let i = 0; i < quizQuestions.length; i++) {
            const q = quizQuestions[i];
            if (!q.prompt.trim()) {
              throw new Error(`Câu hỏi số ${i + 1} chưa có nội dung câu hỏi!`);
            }
            if (q.options.some((o) => !o.trim())) {
              throw new Error(`Câu hỏi số ${i + 1} có đáp án còn bỏ trống!`);
            }
          }

          levels = quizQuestions.map((q, idx) => ({
            id: `level_${idx + 1}`,
            level_num: idx + 1,
            title: `Câu hỏi ${idx + 1}: ${q.prompt.slice(0, 32)}...`,
            xp_reward: 50,
            coin_reward: 10,
            questions: [
              {
                id: `q_${idx + 1}`,
                question_type: 'quiz',
                prompt: q.prompt.trim(),
                points: 25,
                data: {
                  options: q.options.map((o) => o.trim()),
                  answer: q.answer.trim(),
                  explanation: q.explanation.trim() || 'Lựa chọn phương án chính xác!',
                },
              },
            ],
          }));
        } else if (engineType === 'matching') {
          for (let i = 0; i < matchingPairs.length; i++) {
            const p = matchingPairs[i];
            if (!p.left.trim() || !p.right.trim()) {
              throw new Error(`Cặp nối số ${i + 1} chưa điền đầy đủ hai vế!`);
            }
          }

          levels = [
            {
              id: 'level_1',
              level_num: 1,
              title: activeFormatConf.title,
              xp_reward: 80,
              coin_reward: 20,
              questions: [
                {
                  id: 'q_1',
                  question_type: 'matching',
                  prompt: `Bé hãy ghép nối các cặp ${activeSubjectConf.shortLabel} tương ứng dưới đây nhé:`,
                  points: 50,
                  data: {
                    pairs: matchingPairs.map((p) => ({
                      left: p.left.trim(),
                      right: p.right.trim(),
                    })),
                  },
                },
              ],
            },
          ];
        } else if (engineType === 'sequence') {
          if (!sequenceText.trim()) {
            throw new Error('Vui lòng nhập dãy số / chuỗi quy luật!');
          }
          if (sequenceOptions.some((o) => !o.trim())) {
            throw new Error('Vui lòng điền đủ các phương án lựa chọn cho dấu ?');
          }
          const seqArray = sequenceText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

          levels = [
            {
              id: 'level_1',
              level_num: 1,
              title: activeFormatConf.title,
              xp_reward: 80,
              coin_reward: 20,
              questions: [
                {
                  id: 'q_1',
                  question_type: 'sequence',
                  prompt: 'Bé hãy tìm quy luật và điền vào dấu hỏi chấm (?) nhé:',
                  points: 50,
                  data: {
                    sequence: seqArray,
                    options: sequenceOptions.map((o) => o.trim()),
                    answer: sequenceAnswer.trim(),
                    explanation: sequenceExplanation.trim() || 'Tìm quy luật logic để chọn phương án đúng!',
                  },
                },
              ],
            },
          ];
        }

        payload.new_game = {
          title: title.trim(),
          template_code: engineType,
          category: selectedSubject,
          description: description.trim() || `Bài tập tự soạn môn ${activeSubjectConf.label}`,
          levels,
        };
      }

      const act = await api.teacher.createActivity(selectedClassId, payload);

      playSynthSound('victory');
      setCreatedActivity(act);
      onSuccess(act);
    } catch (err: any) {
      playSynthSound('incorrect');
      setError(err.message || 'Lỗi khi giao bài tập cho lớp.');
    } finally {
      setLoading(false);
    }
  };

  const shareUrl = createdActivity
    ? `${window.location.origin}/join/activity/${createdActivity.activity_code}`
    : '';

  const handleCopyLink = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    playSynthSound('click');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = () => {
    if (!createdActivity) return;
    navigator.clipboard.writeText(createdActivity.activity_code);
    setCopiedCode(true);
    playSynthSound('click');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-5 sm:p-7 shadow-2xl border border-slate-100 relative max-h-[92vh] flex flex-col overflow-hidden">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer z-10"
        >
          <X className="w-4 h-4" />
        </button>

        {createdActivity ? (
          /* Success Screen with Link & Code */
          <div className="text-center py-4 my-auto">
            <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl mx-auto mb-4 shadow-sm animate-bounce">
              🎉
            </div>
            <h3 className="text-xl font-black text-slate-900">Giao bài tập thành công!</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Bài tập đã được đóng gói và khóa cố định theo bản chụp snapshot cho lớp học. Học sinh có thể làm bài ngay!
            </p>

            {/* Activity Code Box */}
            <div className="my-6 p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex flex-col items-center">
              <span className="text-[10px] uppercase font-extrabold tracking-wider text-indigo-500 mb-1">
                Mã bài tập (Activity Code)
              </span>
              <div className="flex items-center gap-3">
                <span className="text-3xl font-black font-mono tracking-widest text-indigo-900">
                  {createdActivity.activity_code}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                  title="Sao chép mã"
                >
                  {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Share URL Box */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-left mb-6">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Đường dẫn làm bài trực tiếp (Học sinh click làm ngay không cần cài đặt)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700 font-mono select-all focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-black transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Đã chép' : 'Sao chép link'}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-2xl transition-all shadow-md shadow-indigo-200 cursor-pointer text-sm"
            >
              Hoàn tất & Đóng
            </button>
          </div>
        ) : (
          /* Assignment Creation Form */
          <div className="flex flex-col h-full overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center gap-3 mb-3 shrink-0">
              <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-lg">
                📋
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900">Giao bài tập cho học sinh</h3>
                <p className="text-xs text-slate-500">Soạn bài theo môn học chuẩn SGK Việt Nam hoặc chọn từ kho game</p>
              </div>
            </div>

            {/* Mode Switch Tabs */}
            <div className="flex bg-slate-100 p-1 rounded-2xl mb-3 shrink-0">
              <button
                type="button"
                onClick={() => setMode('author')}
                className={`flex-1 py-2 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'author'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>✍️ Tự soạn bài theo môn học (Khuyên dùng)</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('browse')}
                className={`flex-1 py-2 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'browse'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
                <span>🎮 Chọn từ kho game có sẵn</span>
              </button>
            </div>

            {error && (
              <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-600 shrink-0">
                {error}
              </div>
            )}

            {/* Form Scrollable Content */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto pr-1 space-y-4 text-left">
              {/* Class Selection / Locked info */}
              {preselectedClassId && currentClassroom ? (
                /* Inside Classroom: Display locked card without asking again */
                <div className="p-3 bg-indigo-50/80 border border-indigo-100 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">🏫</span>
                    <div>
                      <div className="text-xs font-black text-slate-800">
                        {currentClassroom.name} {currentClassroom.grade ? `(Khối ${currentClassroom.grade})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Mã lớp tiếp nhận: <span className="font-bold text-indigo-600">{currentClassroom.class_code}</span>
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider rounded-lg bg-emerald-100 text-emerald-700">
                    ✓ Đang trong lớp
                  </span>
                </div>
              ) : (
                /* Global dashboard: Select classroom dropdown */
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Chọn Lớp Học Tiếp Nhận <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    required
                  >
                    <option value="" disabled>-- Chọn lớp học --</option>
                    {classrooms.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.grade ? `(Khối ${c.grade})` : ''} — Mã: {c.class_code}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Mode 1: Chọn từ Kho Game */}
              {mode === 'browse' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Chọn Game Trí Tuệ Trong Kho <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedGameId}
                    onChange={(e) => {
                      setSelectedGameId(e.target.value);
                      const g = games.find((x) => x.id === e.target.value);
                      if (g) setTitle(`Bài tập: ${g.title}`);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                    required
                  >
                    <option value="" disabled>-- Chọn trò chơi --</option>
                    {games.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.thumbnail || '🎮'} {g.title} ({g.levels?.length || 5} màn)
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                /* Mode 2: Tự soạn bài theo Môn Học chuẩn Việt Nam */
                <div className="space-y-4">
                  {/* BƯỚC 1: CHỌN MÔN HỌC */}
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2">
                      1. Chọn môn học theo chương trình:
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(Object.keys(SUBJECT_CONFIGS) as SubjectCode[])
                        .filter(
                          (subCode) =>
                            games.length === 0 ||
                            games.some((g) => (g.category || 'iq') === subCode),
                        )
                        .map((subCode) => {
                        const conf = SUBJECT_CONFIGS[subCode];
                        const isSelected = selectedSubject === subCode;
                        return (
                          <button
                            key={subCode}
                            type="button"
                            onClick={() => handleSelectSubject(subCode)}
                            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer relative overflow-hidden ${
                              isSelected
                                ? 'border-indigo-600 bg-indigo-50/50 shadow-xs ring-2 ring-indigo-200'
                                : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <div className="text-2xl mb-1">{conf.icon}</div>
                            <div className={`text-xs font-black ${isSelected ? 'text-indigo-900' : 'text-slate-800'}`}>
                              {conf.label}
                            </div>
                            <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                              {conf.shortLabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* BƯỚC 2: CHỌN DẠNG BÀI TẬP PHÙ HỢP VỚI MÔN */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                        2. Dạng bài tập môn {activeSubjectConf.label}:
                      </label>
                      <button
                        type="button"
                        onClick={() => loadPreset(selectedFormatId, selectedSubject)}
                        className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                        title="Tải lại nội dung câu hỏi mẫu chuẩn SGK"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Nạp đề mẫu SGK</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {activeSubjectConf.formats.map((fmt) => {
                        const isSelected = selectedFormatId === fmt.id;
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            onClick={() => handleSelectFormat(fmt.id)}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              isSelected
                                ? 'border-indigo-600 bg-white shadow-xs ring-2 ring-indigo-200'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                {fmt.badge}
                              </span>
                              {isSelected && <span className="text-indigo-600 text-xs">●</span>}
                            </div>
                            <div className="text-xs font-black text-slate-800 line-clamp-1">{fmt.title}</div>
                            <div className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">{fmt.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* BƯỚC 3: SOẠN CHI TIẾT CÂU HỎI THEO ENGINE TƯƠNG ỨNG */}
                  {/* ENGINE: QUIZ */}
                  {activeFormatConf.engineType === 'quiz' && (
                    <div className="space-y-4 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-800">
                          Danh sách câu hỏi trắc nghiệm ({quizQuestions.length} câu)
                        </span>
                        <span className="text-[11px] text-slate-500">Tích chọn nút tròn để đổi đáp án đúng</span>
                      </div>

                      {quizQuestions.map((q, qIdx) => (
                        <div key={qIdx} className="p-3.5 bg-white rounded-2xl border border-slate-200 shadow-2xs">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                              <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-[11px] font-bold">
                                {qIdx + 1}
                              </span>
                              Câu hỏi #{qIdx + 1}
                            </span>
                            {quizQuestions.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveQuizQuestion(qIdx)}
                                className="text-slate-400 hover:text-rose-500 p-1 transition-colors cursor-pointer"
                                title="Xóa câu hỏi này"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <input
                            type="text"
                            value={q.prompt}
                            onChange={(e) => handleUpdateQuizQuestion(qIdx, 'prompt', e.target.value)}
                            placeholder="Nhập nội dung câu hỏi..."
                            className="w-full px-3 py-2 text-xs font-bold text-slate-800 border border-slate-200 rounded-xl mb-2.5 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            required
                          />

                          <div className="space-y-1.5 mb-2.5">
                            <span className="text-[11px] font-bold text-slate-500 block">
                              4 Phương án lựa chọn (tích tròn vào đáp án đúng):
                            </span>
                            {q.options.map((opt, optIdx) => (
                              <div key={optIdx} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name={`correct_answer_${qIdx}`}
                                  checked={q.answer === opt}
                                  onChange={() => handleUpdateQuizQuestion(qIdx, 'answer', opt)}
                                  className="w-4 h-4 text-indigo-600 cursor-pointer"
                                  title="Chọn làm đáp án đúng"
                                />
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => handleUpdateQuizOption(qIdx, optIdx, e.target.value)}
                                  placeholder={`Phương án ${String.fromCharCode(65 + optIdx)}`}
                                  className={`flex-1 px-2.5 py-1.5 text-xs rounded-xl border transition-all ${
                                    q.answer === opt
                                      ? 'border-emerald-400 bg-emerald-50/40 text-emerald-900 font-bold'
                                      : 'border-slate-200 text-slate-700'
                                  }`}
                                  required
                                />
                              </div>
                            ))}
                          </div>

                          <input
                            type="text"
                            value={q.explanation}
                            onChange={(e) => handleUpdateQuizQuestion(qIdx, 'explanation', e.target.value)}
                            placeholder="Lời giải thích / Hướng dẫn giải cho học sinh (tuỳ chọn)..."
                            className="w-full px-3 py-1.5 text-[11px] text-slate-600 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 bg-slate-50/50"
                          />
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={handleAddQuizQuestion}
                        className="w-full py-2.5 border-2 border-dashed border-indigo-200 hover:border-indigo-400 text-indigo-600 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all bg-indigo-50/30 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm câu hỏi trắc nghiệm mới</span>
                      </button>
                    </div>
                  )}

                  {/* ENGINE: MATCHING */}
                  {activeFormatConf.engineType === 'matching' && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-800">
                          Các cặp ghép nối ({matchingPairs.length} cặp)
                        </span>
                        <span className="text-[11px] text-slate-500">Học sinh sẽ nối Vế trái với Vế phải tương ứng</span>
                      </div>

                      {matchingPairs.map((p, pIdx) => (
                        <div key={pIdx} className="flex items-center gap-2 p-2 bg-white rounded-xl border border-slate-200">
                          <input
                            type="text"
                            value={p.left}
                            onChange={(e) => handleUpdateMatchingPair(pIdx, 'left', e.target.value)}
                            placeholder="Vế trái (Ví dụ: Từ ngữ, phép tính...)"
                            className="flex-1 px-3 py-1.5 text-xs font-bold text-slate-800 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            required
                          />
                          <span className="text-slate-400 font-bold text-xs">↔</span>
                          <input
                            type="text"
                            value={p.right}
                            onChange={(e) => handleUpdateMatchingPair(pIdx, 'right', e.target.value)}
                            placeholder="Vế phải (Ví dụ: Kết quả, từ đồng nghĩa...)"
                            className="flex-1 px-3 py-1.5 text-xs font-bold text-slate-800 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            required
                          />
                          {matchingPairs.length > 2 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMatchingPair(pIdx)}
                              className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                              title="Xóa cặp này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={handleAddMatchingPair}
                        className="w-full py-2.5 border-2 border-dashed border-indigo-200 hover:border-indigo-400 text-indigo-600 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all bg-indigo-50/30 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm cặp ghép nối mới</span>
                      </button>
                    </div>
                  )}

                  {/* ENGINE: SEQUENCE */}
                  {activeFormatConf.engineType === 'sequence' && (
                    <div className="space-y-3 pt-1 bg-white p-3.5 rounded-2xl border border-slate-200">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Dãy số hoặc chuỗi quy luật (phân cách bằng dấu phẩy, dùng dấu ? cho vị trí khuyết):
                        </label>
                        <input
                          type="text"
                          value={sequenceText}
                          onChange={(e) => setSequenceText(e.target.value)}
                          placeholder="Ví dụ: 2, 4, 6, 8, ?"
                          className="w-full px-3 py-2 text-xs font-bold text-slate-800 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          4 Phương án lựa chọn cho dấu (?) — tích tròn vào đáp án đúng:
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {sequenceOptions.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-2">
                              <input
                                type="radio"
                                name="sequence_answer"
                                checked={sequenceAnswer === opt}
                                onChange={() => setSequenceAnswer(opt)}
                                className="w-4 h-4 text-indigo-600 cursor-pointer"
                              />
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const updated = [...sequenceOptions];
                                  const oldVal = updated[oIdx];
                                  updated[oIdx] = e.target.value;
                                  setSequenceOptions(updated);
                                  if (sequenceAnswer === oldVal) {
                                    setSequenceAnswer(e.target.value);
                                  }
                                }}
                                placeholder={`Phương án ${oIdx + 1}`}
                                className={`flex-1 px-2.5 py-1.5 text-xs rounded-xl border ${
                                  sequenceAnswer === opt
                                    ? 'border-emerald-400 bg-emerald-50/40 text-emerald-900 font-bold'
                                    : 'border-slate-200'
                                }`}
                                required
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Giải thích quy luật (khi học sinh hoàn thành):
                        </label>
                        <input
                          type="text"
                          value={sequenceExplanation}
                          onChange={(e) => setSequenceExplanation(e.target.value)}
                          placeholder="Ví dụ: Quy luật cộng 2 liên tiếp..."
                          className="w-full px-3 py-1.5 text-xs text-slate-700 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tiêu đề & Lời dặn của giáo viên */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tiêu đề bài tập <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Bài tập Toán tuần 3"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Lời nhắn / Lời dặn của giáo viên (tuỳ chọn)</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ví dụ: Các con cố gắng hoàn thành trước giờ học ngày mai nhé!"
                  rows={2}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              {/* Tuỳ chọn mở rộng: Hạn nộp & Số lần thử */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Hạn nộp (tuỳ chọn)</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Số lần làm bài tối đa</label>
                  <select
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value={1}>1 lần duy nhất</option>
                    <option value={3}>3 lần thử</option>
                    <option value={5}>5 lần thử</option>
                    <option value={0}>Không giới hạn (Luyện tập tự do)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="allowGuest"
                  checked={allowGuest}
                  onChange={(e) => setAllowGuest(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="allowGuest" className="text-xs font-medium text-slate-700 cursor-pointer">
                  Cho phép học sinh làm bài ngay bằng tài khoản Khách (1-click, không cần mật khẩu)
                </label>
              </div>

              {/* Submit Button */}
              <div className="pt-2 sticky bottom-0 bg-white pb-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-extrabold rounded-2xl transition-all shadow-md shadow-indigo-200 flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {loading
                      ? 'Đang đóng gói bài tập...'
                      : mode === 'author'
                      ? 'Hoàn tất soạn & Giao bài ngay'
                      : 'Giao bài tập ngay'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

export default CreateActivityModal;
