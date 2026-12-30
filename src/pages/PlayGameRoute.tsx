import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams, useOutletContext } from 'react-router-dom';
import GamePlayPage from './GamePlayPage';
import { useAppData } from '../layouts/AppShell';
import { paths } from '../routes/paths';
import { Game } from '../types';
import { api } from '../services/api';
import { SeoHead } from '../components/common/SeoHead';

const LIBRARY_RETURN_KEY = 'iqkids_library_return';

function returnToLibrary(navigate: ReturnType<typeof useNavigate>, fallback: string) {
  try {
    const raw = sessionStorage.getItem(LIBRARY_RETURN_KEY);
    if (raw) {
      sessionStorage.removeItem(LIBRARY_RETURN_KEY);
      const parsed = JSON.parse(raw) as { search?: string; scrollY?: number; ts?: number };
      const isFresh = typeof parsed?.ts === 'number' && Date.now() - parsed.ts < 10 * 60 * 1000;
      if (isFresh) {
        const savedSearch = typeof parsed.search === 'string' ? parsed.search : '';
        const target = savedSearch && savedSearch.startsWith('?')
          ? `${fallback}${savedSearch}`
          : fallback;
        navigate(target, {
          state: typeof parsed.scrollY === 'number' ? { restoreScroll: parsed.scrollY } : undefined,
        });
        return;
      }
    }
  } catch {
    // Bỏ qua lỗi đọc sessionStorage
  }
  navigate(fallback);
}

export default function PlayGameRoute() {
  const { gameId } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { games, setUnlockGame } = useAppData();
  const outlet = useOutletContext<{ setHideChrome?: (v: boolean) => void } | null>();
  const [fetched, setFetched] = useState<Game | null>(null);
  const [loading, setLoading] = useState(true);

  const gameFromList = useMemo(
    () => games.find((g) => g.id === gameId) || null,
    [games, gameId],
  );

  // Nếu gameFromList đã có sẵn levels thật (có ít nhất 1 câu hỏi)
  const hasFullLevels = Boolean(
    gameFromList?.levels &&
    gameFromList.levels.length > 0 &&
    gameFromList.levels[0]?.questions?.length
  );

  // Ưu tiên bản fetched (tải đầy đủ levels/questions từ /api/games/:id)
  const game = fetched || (hasFullLevels ? gameFromList : null);
  const levelNum = Math.max(1, parseInt(search.get('man') || '1', 10) || 1);
  const activityId = search.get('activityId') || undefined;

  useEffect(() => {
    outlet?.setHideChrome?.(true);
    return () => outlet?.setHideChrome?.(false);
  }, [outlet]);

  useEffect(() => {
    if (!gameId) return;
    if (!activityId && hasFullLevels && gameFromList) {
      setFetched(gameFromList);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    api.games.getGameById(gameId, activityId)
      .then((g) => {
        if (!cancelled) setFetched(g);
      })
      .catch((err) => {
        console.error('Lỗi khi tải chi tiết màn chơi:', err);
        if (!cancelled) setFetched(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gameId, activityId, hasFullLevels, gameFromList]);

  if (!gameId) return <Navigate to={paths.marketplace} replace />;
  if (gameId === 'g_scratch_studio' || game?.category === 'scratch' || gameFromList?.category === 'scratch') {
    return <Navigate to={paths.scratch} replace />;
  }

  if (loading) {
    return (
      <div className="py-24 text-center max-w-sm mx-auto px-4">
        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm text-slate-600 font-bold">Đang nạp các thử thách trí tuệ…</p>
        <p className="text-xs text-slate-400 mt-1">Hệ thống đang chuẩn bị màn chơi phù hợp cho bạn nhỏ.</p>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm my-12">
        <p className="text-sm text-slate-500 mb-4">Không tìm thấy hoặc không tải được game <code>{gameId}</code>.</p>
        <button
          type="button"
          onClick={() => returnToLibrary(navigate, paths.marketplace)}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          Về chợ game
        </button>
      </div>
    );
  }

  return (
    <>
      <SeoHead
        title={`Chơi ${game.title} (Màn ${levelNum})`}
        description={game.description || `Trải nghiệm trò chơi trí tuệ ${game.title} trên IQ Kids.`}
        ogType="game"
      />
      <GamePlayPage
        game={game}
        initialLevelNum={levelNum}
        activityId={activityId}
        onBack={() => returnToLibrary(navigate, paths.marketplace)}
        onRequestUnlock={(g) => setUnlockGame(g)}
      />
    </>
  );
}
