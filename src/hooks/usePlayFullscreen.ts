import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

type VendorFullscreenElement = Element & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
};

type VendorFullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
};

const FULLSCREEN_CHANGE_EVENTS = [
  'fullscreenchange',
  'webkitfullscreenchange',
  'msfullscreenchange',
  'mozfullscreenchange',
];

export function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as VendorFullscreenDocument;
  return (
    doc.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.msFullscreenElement ||
    doc.mozFullScreenElement ||
    null
  );
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as VendorFullscreenDocument;
  if (typeof doc.fullscreenEnabled === 'boolean' && !doc.fullscreenEnabled) {
    const el = document.documentElement as VendorFullscreenElement;
    if (!el.webkitRequestFullscreen && !el.msRequestFullscreen && !el.mozRequestFullScreen) {
      return false;
    }
  }
  const root = document.documentElement as VendorFullscreenElement;
  return Boolean(
    root.requestFullscreen ||
      root.webkitRequestFullscreen ||
      root.msRequestFullscreen ||
      root.mozRequestFullScreen,
  );
}

export async function requestElementFullscreen(element: Element | null): Promise<boolean> {
  if (!element) return false;
  const target = element as VendorFullscreenElement;
  try {
    if (target.requestFullscreen) {
      await target.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      return true;
    }
    if (target.webkitRequestFullscreen) {
      await target.webkitRequestFullscreen();
      return true;
    }
    if (target.msRequestFullscreen) {
      await target.msRequestFullscreen();
      return true;
    }
    if (target.mozRequestFullScreen) {
      await target.mozRequestFullScreen();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function exitDocumentFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as VendorFullscreenDocument;
  try {
    if (doc.exitFullscreen) {
      if (doc.fullscreenElement) await doc.exitFullscreen();
      return;
    }
    if (doc.webkitExitFullscreen) {
      if (doc.webkitFullscreenElement) await doc.webkitExitFullscreen();
      return;
    }
    if (doc.msExitFullscreen) {
      if (doc.msFullscreenElement) await doc.msExitFullscreen();
      return;
    }
    if (doc.mozCancelFullScreen) {
      if (doc.mozFullScreenElement) await doc.mozCancelFullScreen();
    }
  } catch {
    // Ignore — trình duyệt có thể đã thoát fullscreen trước đó.
  }
}

export interface PlayFullscreenControls {
  isFullscreen: boolean;
  supported: boolean;
  toggleFullscreen: () => Promise<void>;
}

export function usePlayFullscreen(
  containerRef: RefObject<HTMLElement | null>,
): PlayFullscreenControls {
  const [supported, setSupported] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const mountedRef = useRef(false);
  const pendingAttemptRef = useRef<Promise<boolean> | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSupported(isFullscreenSupported());

    const sync = () => {
      const fsEl = getFullscreenElement();
      setIsFullscreen(Boolean(fsEl && fsEl === containerRef.current));
    };
    sync();

    FULLSCREEN_CHANGE_EVENTS.forEach((evt) => document.addEventListener(evt, sync));
    return () => {
      FULLSCREEN_CHANGE_EVENTS.forEach((evt) => document.removeEventListener(evt, sync));
    };
  }, [containerRef]);

  useEffect(() => {
    mountedRef.current = true;
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }

    const el = containerRef.current;
    if (!isFullscreenSupported() || !el) {
      return () => {
        mountedRef.current = false;
      };
    }

    let listenersAttached = false;

    function removeGestureListeners() {
      if (!listenersAttached) return;
      listenersAttached = false;
      window.removeEventListener('pointerup', handleGesture, true);
      window.removeEventListener('touchend', handleGesture, true);
      window.removeEventListener('click', handleGesture, true);
      window.removeEventListener('keydown', handleGesture, true);
    }

    function markFullscreen() {
      removeGestureListeners();
      setIsFullscreen(true);
    }

    function attemptEnter(): Promise<boolean> {
      if (!mountedRef.current) return Promise.resolve(false);
      if (getFullscreenElement() === el) {
        markFullscreen();
        return Promise.resolve(true);
      }
      if (pendingAttemptRef.current) return pendingAttemptRef.current;

      const attempt = requestElementFullscreen(el).then((ok) => {
        if (pendingAttemptRef.current === attempt) pendingAttemptRef.current = null;
        if (ok) {
          if (mountedRef.current) markFullscreen();
          else if (getFullscreenElement() === el) void exitDocumentFullscreen();
        }
        return ok;
      });
      pendingAttemptRef.current = attempt;
      return attempt;
    }

    function handleGesture() {
      if (getFullscreenElement() === el) {
        markFullscreen();
        return;
      }
      void attemptEnter();
    }

    function attachGestureListeners() {
      if (listenersAttached) return;
      listenersAttached = true;
      window.addEventListener('pointerup', handleGesture, true);
      window.addEventListener('touchend', handleGesture, true);
      window.addEventListener('click', handleGesture, true);
      window.addEventListener('keydown', handleGesture, true);
    }

    // Gắn listener ngay từ đầu để không bỏ lỡ cú chạm đầu tiên nếu trình duyệt
    // từ chối requestFullscreen khi chưa có user gesture.
    attachGestureListeners();
    void attemptEnter();

    return () => {
      mountedRef.current = false;
      removeGestureListeners();
      // Trì hoãn thoát fullscreen để không cắt ngang StrictMode double-effect;
      // nếu component thực sự unmount thì timer mới thoát fullscreen.
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null;
        if (mountedRef.current) return;
        if (getFullscreenElement() === el) void exitDocumentFullscreen();
      }, 120);
    };
  }, [containerRef]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    if (getFullscreenElement() === el) {
      await exitDocumentFullscreen();
      setIsFullscreen(false);
      return;
    }
    const ok = await requestElementFullscreen(el);
    if (ok) setIsFullscreen(true);
  }, [containerRef]);

  return { isFullscreen, supported, toggleFullscreen };
}
