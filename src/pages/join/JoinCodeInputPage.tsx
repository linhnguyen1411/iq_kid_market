import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles, GraduationCap } from 'lucide-react';
import { paths } from '../../routes/paths';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { playSynthSound } from '../../components/game-engines/soundUtils';


export const JoinCodeInputPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      setError('Vui lòng nhập mã lớp hoặc mã bài tập!');
      return;
    }

    playSynthSound('click');
    if (cleanCode.startsWith('ACT')) {
      navigate(paths.joinActivity(cleanCode));
    } else if (cleanCode.startsWith('L') && cleanCode.length === 6) {
      // Look up live session by code
      api.live.lookupByCode(cleanCode)
        .then((res) => {
          navigate(paths.studentLiveRoom(res.session_id));
        })
        .catch(() => {
          setError('Mã PIN phiên Live không tồn tại hoặc đã kết thúc!');
        });
    } else {
      navigate(paths.joinClass(cleanCode));
    }
  };


  return (
    <div className="max-w-md mx-auto my-12 p-6 sm:p-8 bg-white rounded-3xl border border-slate-200/80 shadow-xl text-center relative overflow-hidden">
      <div className="w-16 h-16 rounded-3xl bg-indigo-100 text-indigo-600 flex items-center justify-center text-3xl mx-auto mb-4 shadow-xs">
        🔑
      </div>

      <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
        Nhập Mã Tham Gia
      </h1>
      <p className="text-xs text-slate-500 mt-1 mb-6">
        Nhập mã 6 ký tự do thầy cô cung cấp để vào lớp hoặc làm bài tập ngay.
      </p>

      {user?.role === 'teacher' ? (
        <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-center animate-in zoom-in-95 duration-200">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center text-2xl mx-auto mb-2">
            👩‍🏫
          </div>
          <h3 className="text-sm font-black text-amber-900 mb-1">
            Bạn đang đăng nhập tài khoản Giáo viên
          </h3>
          <p className="text-xs text-amber-700 mb-4 leading-relaxed">
            Tính năng nhập mã vào lớp dành riêng cho học sinh. Để tạo và quản lý lớp học, xem mã mời hoặc giao bài tập, vui lòng chuyển đến Không gian Giáo viên.
          </p>
          <button
            type="button"
            onClick={() => navigate(paths.teacher)}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
          >
            <GraduationCap className="w-4 h-4" />
            <span>Đến Không Gian Quản Lý Lớp Học</span>
          </button>
        </div>
      ) : (
        <>
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-600">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <input
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              setError(null);
            }}
            placeholder="VD: 3AHUNG hoặc ACT9KL"
            maxLength={10}
            className="w-full text-center tracking-widest text-xl font-mono font-black uppercase px-4 py-3.5 rounded-2xl border-2 border-indigo-200 focus:border-indigo-600 focus:outline-none bg-slate-50 focus:bg-white text-indigo-950"
            autoFocus
          />
        </div>

        <button
          type="submit"
          className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-black text-sm rounded-2xl transition-all shadow-md shadow-indigo-200 flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Tiếp tục</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
      </>
      )}
    </div>
  );
};
export default JoinCodeInputPage;
