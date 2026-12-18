import React, { useState } from 'react';
import { 
  HelpCircle, CheckCircle2, XCircle, Award, 
  Sparkles, ArrowRight, ArrowLeft, BrainCircuit 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Mascot, PixelIcon } from '@ngochoinct/ui-builder/react';
import { playSynthSound } from '../game-engines/soundUtils';
import { PlayFullscreenButton } from '../play/PlayModeShell';

export interface BlockQuizExerciseProps {
  lesson: {
    lesson_num: number;
    title: string;
    content: string;
    target_block_sequence: string | string[];
    start_scene_json: string | any;
    xp_reward: number;
  };
  onLessonComplete: (submittedChoice: string[]) => void;
  onBack: () => void;
}

interface QuizOption {
  code: string;
  label: string;
  blockCategory?: 'motion' | 'looks' | 'sound' | 'events' | 'control' | 'sensing' | 'operators' | 'variables';
}

export default function BlockQuizExercise({
  lesson,
  onLessonComplete,
  onBack,
}: BlockQuizExerciseProps) {
  let sceneData: any = {};
  try {
    if (typeof lesson.start_scene_json === 'string') {
      sceneData = JSON.parse(lesson.start_scene_json);
    } else if (lesson.start_scene_json) {
      sceneData = lesson.start_scene_json;
    }
  } catch (e) {
    sceneData = {};
  }

  // Answer can be in sceneData.answer or lesson.target_block_sequence
  const correctAnswer: string = String(
    sceneData.answer || lesson.target_block_sequence || 'A'
  ).trim().toLowerCase();

  const options: QuizOption[] = (() => {
    if (Array.isArray(sceneData.options)) {
      return sceneData.options.map((opt: any) => {
        if (typeof opt === 'string') {
          return { code: opt, label: opt };
        }
        return opt;
      });
    }
    return [
      { code: 'move_10_steps', label: 'Di chuyển 10 bước', blockCategory: 'motion' },
      { code: 'turn_right_15', label: 'Quay phải 15 độ', blockCategory: 'motion' },
      { code: 'say_hello', label: 'Nói "Xin chào!" trong 2 giây', blockCategory: 'looks' },
      { code: 'play_sound_meow', label: 'Phát âm thanh vui nhộn', blockCategory: 'sound' },
    ];
  })();

  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  const getCategoryColor = (cat?: string) => {
    switch (cat) {
      case 'motion': return 'bg-blue-600 border-blue-700 text-white';
      case 'looks': return 'bg-purple-600 border-purple-700 text-white';
      case 'sound': return 'bg-pink-600 border-pink-700 text-white';
      case 'events': return 'bg-amber-500 border-amber-600 text-white';
      case 'control': return 'bg-orange-500 border-orange-600 text-white';
      case 'sensing': return 'bg-sky-500 border-sky-600 text-white';
      case 'operators': return 'bg-emerald-600 border-emerald-700 text-white';
      case 'variables': return 'bg-rose-600 border-rose-700 text-white';
      default: return 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-400';
    }
  };

  const handleSelectChoice = (code: string) => {
    if (isSubmitted && isCorrect) return;
    playSynthSound('click');
    setSelectedChoice(code);
  };

  const handleVerify = () => {
    if (!selectedChoice) return;

    const match = selectedChoice.trim().toLowerCase() === correctAnswer ||
                  correctAnswer.split(';').includes(selectedChoice.trim().toLowerCase());

    setIsSubmitted(true);
    setIsCorrect(match);

    if (match) {
      playSynthSound('correct');
      playSynthSound('victory');
    } else {
      playSynthSound('incorrect');
    }
  };

  const handleClaim = () => {
    playSynthSound('victory');
    if (selectedChoice) {
      onLessonComplete([selectedChoice]);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-3 sm:p-5 md:p-8 shadow-xl border border-slate-200/80 max-w-4xl mx-auto w-full min-w-0 text-left">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center pb-3 sm:pb-4 mb-4 sm:mb-5 border-b border-slate-100 gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            onClick={onBack}
            className="min-h-[44px] px-3 sm:px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trở Lại</span>
          </button>
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-sky-600 uppercase tracking-wider flex items-center gap-1">
              <BrainCircuit className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">TRẮC NGHIỆM KHỐI LỆNH TRỰC QUAN</span>
            </span>
            <h3 className="text-base sm:text-lg md:text-xl font-black text-slate-800 break-words">
              Bài {lesson.lesson_num}: {lesson.title}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {Boolean(lesson.xp_reward) && (
            <div className="flex items-center gap-1.5 min-h-[44px] bg-amber-50 border border-amber-200 text-amber-700 px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>+{lesson.xp_reward} XP</span>
            </div>
          )}
          <PlayFullscreenButton />
        </div>
      </div>

      {/* Question Prompt */}
      <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-3 sm:p-4 mb-4 sm:mb-6">
        <h4 className="text-xs font-black text-sky-900 uppercase tracking-wider mb-1">
          CÂU HỎI TRẮC NGHIỆM
        </h4>
        <p className="text-sm font-bold text-slate-800 leading-relaxed break-words">
          {lesson.content || 'Hãy chọn khối lệnh tương ứng để hoàn thành hành vi mong muốn bên dưới:'}
        </p>
      </div>

      {/* Code Options Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mb-4 sm:mb-6">
        {options.map((opt, idx) => {
          const isSelected = selectedChoice === opt.code;
          const isRightAnswer = isSubmitted && opt.code.trim().toLowerCase() === correctAnswer.trim().toLowerCase();
          const isWrongChosen = isSubmitted && isSelected && !isRightAnswer;

          return (
            <button
              key={opt.code + idx}
              type="button"
              disabled={isSubmitted && isCorrect}
              onClick={() => handleSelectChoice(opt.code)}
              className={`p-3 sm:p-4 min-h-[52px] min-w-0 rounded-2xl border-2 text-left font-bold text-xs sm:text-sm flex items-center justify-between gap-2 transition-all cursor-pointer shadow-xs active:scale-98 ${
                isRightAnswer
                  ? 'bg-emerald-500 border-emerald-600 text-white ring-2 ring-emerald-300'
                  : isWrongChosen
                  ? 'bg-rose-500 border-rose-600 text-white'
                  : isSelected
                  ? 'bg-indigo-50 border-indigo-500 text-indigo-900 ring-2 ring-indigo-200'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-black shrink-0 ${
                  isSelected || isRightAnswer || isWrongChosen ? 'bg-black/20 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="min-w-0 break-words">{opt.label}</span>
              </div>

              {isRightAnswer && <CheckCircle2 className="w-5 h-5 text-white shrink-0" />}
              {isWrongChosen && <XCircle className="w-5 h-5 text-white shrink-0" />}
            </button>
          );
        })}
      </div>

      {/* Explanation Banner when answered */}
      {isSubmitted && (
        <div className={`p-3 sm:p-4 rounded-2xl border mb-4 sm:mb-6 text-xs leading-relaxed flex items-center gap-3 ${
          isCorrect ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          <Mascot pose={isCorrect ? 'celebrate' : 'cry'} size={40} className="shrink-0" />
          <div className="min-w-0">
            <p className="font-bold mb-0.5">
              {isCorrect ? 'CHÍNH XÁC!' : 'CHƯA ĐÚNG RỒI!'}
            </p>
            <p className="break-words">
              {sceneData.explanation || (isCorrect ? 'Bạn đã phân tích đúng chức năng của khối lệnh!' : 'Hãy thử lại với một phương án khác nhé!')}
            </p>
          </div>
        </div>
      )}

      {/* Action Button */}
      {!isCorrect ? (
        <button
          type="button"
          onClick={handleVerify}
          disabled={!selectedChoice}
          className="w-full min-h-[52px] py-3 px-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-95 text-white font-black text-xs md:text-sm rounded-xl flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50 transition-all active:scale-98"
        >
          <span>KIỂM TRA ĐÁP ÁN</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClaim}
          className="w-full min-h-[52px] py-3 px-3 bg-gradient-to-r from-amber-400 to-yellow-500 hover:opacity-95 text-slate-950 font-black text-xs md:text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all active:scale-98 animate-bounce"
        >
          <Award className="w-5 h-5 shrink-0" />
          <span>{lesson.xp_reward ? `XUẤT SẮC! NHẬN +${lesson.xp_reward} XP & HOÀN THÀNH` : 'XUẤT SẮC! HOÀN THÀNH BÀI HỌC'}</span>
        </button>
      )}
    </div>
  );
}
