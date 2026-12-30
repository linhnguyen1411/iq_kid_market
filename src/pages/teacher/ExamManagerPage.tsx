import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { paths } from '../../routes/paths';
import { ExamManager } from '../../components/exams/ExamManager';
import { SeoHead } from '../../components/common/SeoHead';

export const ExamManagerPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-5 text-left pb-12">
      <SeoHead title="Đề ôn thi — Giáo viên" noindex={true} />
      <div>
        <button
          type="button"
          onClick={() => navigate(paths.teacher)}
          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về trang lớp học</span>
        </button>
      </div>
      <ExamManager role="teacher" />
    </div>
  );
};

export default ExamManagerPage;
