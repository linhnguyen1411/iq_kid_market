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
  const isMountedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    setSupported(isFullscreenSupported());

    const sync = () => {
      const fsEl = getFullscreenElement();
      setIsFullscreen(Boolean(fsEl && fsEl === containerRef.current));
    };
    sync();

    FULLSCREEN_CHANGE_EVENTS.forEach((evt) => document.addEventListener(evt, sync));
    return () => {
      isMountedRef.current = false;
      FULLSCREEN_CHANGE_EVENTS.forEach((evt) => document.removeEventListener(evt, sync));
    };
  }, [containerRef]);

  useEffect(() => {
    if (!isFullscreenSupported()) return;

    let cancelled = false;
    let retryAttached = false;

    const removeRetryListeners = () => {
      if (!retryAttached) return;
      retryAttached = false;
      window.removeEventListener('pointerdown', handleGesture, true);
      window.removeEventListener('keydown', handleGesture, true);
      window.removeEventListener('touchend', handleGesture, true);
    };

    const handleGesture = () => {
      void attemptEnter();
    };

    const attachRetryListeners = () => {
      if (retryAttached || cancelled) return;
      retryAttached = true;
      window.addEventListener('pointerdown', handleGesture, true);
      window.addEventListener('keydown', handleGesture, true);
      window.addEventListener('touchend', handleGesture, true);
    };

    const attemptEnter = async (): Promise<boolean> => {
      const el = containerRef.current;
      if (cancelled || !el) return false;
      if (getFullscreenElement() === el) return true;
      const ok = await requestElementFullscreen(el);
      if (cancelled) {
        if (ok) await exitDocumentFullscreen();
        return true;
      }
      if (ok) {
        removeRetryListeners();
        setIsFullscreen(true);
      }
      return ok;
    };

    void attemptEnter().then((ok) => {
      if (!ok && !cancelled) attachRetryListeners();
    });

    return () => {
      cancelled = true;
      removeRetryListeners();
      const el = containerRef.current;
      if (el && getFullscreenElement() === el) {
        void exitDocumentFullscreen();
      }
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
