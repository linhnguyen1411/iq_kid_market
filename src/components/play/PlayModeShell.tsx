import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { usePlayFullscreen } from '../../hooks/usePlayFullscreen';

interface PlayFullscreenContextValue {
  isFullscreen: boolean;
  supported: boolean;
  toggleFullscreen: () => Promise<void>;
}

const PlayFullscreenContext = createContext<PlayFullscreenContextValue | null>(null);

export function usePlayFullscreenControls(): PlayFullscreenContextValue | null {
  return useContext(PlayFullscreenContext);
}

export const PlayFullscreenButton: React.FC<{ className?: string; variant?: 'icon' | 'menu' }> = ({
  className = '',
  variant = 'icon',
}) => {
  const controls = useContext(PlayFullscreenContext);
  if (!controls || !controls.supported) return null;
  const { isFullscreen, toggleFullscreen } = controls;
  const label = isFullscreen ? 'Thoát toàn màn hình' : 'Bật toàn màn hình';

  if (variant === 'menu') {
    return (
      <button
        type="button"
        onClick={() => {
          void toggleFullscreen();
        }}
        className={`flex min-h-[44px] w-full items-center gap-2 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800 text-left font-bold cursor-pointer ${className}`}
      >
        {isFullscreen ? (
          <Minimize2 className="w-4 h-4 text-emerald-400 shrink-0" />
        ) : (
          <Maximize2 className="w-4 h-4 text-emerald-400 shrink-0" />
        )}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        void toggleFullscreen();
      }}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border p-2 transition-all cursor-pointer active:scale-95 ${
        isFullscreen
          ? 'bg-indigo-600 text-white border-indigo-500 hover:bg-indigo-700'
          : 'bg-slate-700/80 text-white border-slate-600 hover:bg-slate-600 lg:bg-slate-100 lg:text-slate-700 lg:border-slate-200 lg:hover:bg-slate-200'
      } ${className}`}
    >
      {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
    </button>
  );
};

interface PlayModeShellProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export const PlayModeShell: React.FC<PlayModeShellProps> = ({
  children,
  className = '',
  contentClassName = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { isFullscreen, supported, toggleFullscreen } = usePlayFullscreen(containerRef);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <PlayFullscreenContext.Provider value={{ isFullscreen, supported, toggleFullscreen }}>
      <div
        ref={containerRef}
        data-play-shell="true"
        className={`fixed inset-0 z-[70] h-[100dvh] w-screen max-w-[100vw] overflow-y-auto overflow-x-hidden overscroll-contain bg-slate-100 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:p-4 ${className}`}
      >
        <div className={`mx-auto flex min-h-full w-full max-w-6xl flex-col ${contentClassName}`}>
          {children}
        </div>
      </div>
    </PlayFullscreenContext.Provider>
  );
};

export default PlayModeShell;
