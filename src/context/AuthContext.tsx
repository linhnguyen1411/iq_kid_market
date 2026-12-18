import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { ChildProfile, PublicFeatures, SessionFeatures, User, Wallet, UserSession } from '../types';
import { api } from '../services/api';
import { isPaymentsEnabled, isUnlockAllEnabled, isStoreEnabled } from '../lib/features';

const PARENT_TOKEN_KEY = 'iqkids_parent_token';
const PARENT_NAME_KEY = 'iqkids_parent_name';
const ACTIVE_CHILD_KEY = 'iqkids_active_child';

interface AuthContextType {
  authToken: string | null;
  currentUserId: string;
  session: UserSession | null;
  user: User | null;
  wallet: Wallet | null;
  purchases: string[];
  children: ChildProfile[];
  features: SessionFeatures;
  paymentsEnabled: boolean;
  unlockAll: boolean;
  storeEnabled: boolean;
  publicFeatures: PublicFeatures | null;
  refreshPublicFeatures: () => Promise<void>;
  isActiveChild: boolean;
  activeChildName: string | null;
  loadingSession: boolean;
  isAuthModalOpen: boolean;
  authModalMode: 'login' | 'register';
  openAuthModal: (mode?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (token: string, user: User) => Promise<void>;
  register: (token: string, user: User) => Promise<void>;
  loginAsGuest: (displayName: string) => Promise<any>;
  completeAccount: (data: { username: string; password?: string; name: string }) => Promise<any>;
  enterChild: (childId: string) => Promise<void>;
  exitChild: () => Promise<void>;
  logout: () => void;
  refreshSession: () => Promise<void>;
  updateUserWallet: (newBalance: number) => void;
  addPurchase: (gameId: string) => void;
  updateUserStats: (xpAwarded: number, newLevel?: number, newStreak?: number) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [authToken, setAuthToken] = useState<string | null>(() => localStorage.getItem('iqkids_auth_token'));
  const [session, setSession] = useState<UserSession | null>(null);
  const [publicFeatures, setPublicFeatures] = useState<PublicFeatures | null>(null);
  const [loadingSession, setLoadingSession] = useState(!!localStorage.getItem('iqkids_auth_token'));
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [isActiveChild, setIsActiveChild] = useState(
    () => Boolean(localStorage.getItem(PARENT_TOKEN_KEY) && localStorage.getItem(ACTIVE_CHILD_KEY)),
  );
  const [activeChildName, setActiveChildName] = useState<string | null>(
    () => localStorage.getItem(ACTIVE_CHILD_KEY),
  );

  const openAuthModal = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const clearChildSwitch = useCallback(() => {
    localStorage.removeItem(PARENT_TOKEN_KEY);
    localStorage.removeItem(PARENT_NAME_KEY);
    localStorage.removeItem(ACTIVE_CHILD_KEY);
    setIsActiveChild(false);
    setActiveChildName(null);
  }, []);

  const clearAuth = useCallback(() => {
    setAuthToken(null);
    setSession(null);
    localStorage.removeItem('iqkids_auth_token');
    localStorage.removeItem('iqkids_current_user_id');
  }, []);

  const fetchSession = useCallback(async (showLoading = true) => {
    const token = localStorage.getItem('iqkids_auth_token');
    if (!token) {
      setSession(null);
      setLoadingSession(false);
      return;
    }

    if (showLoading) setLoadingSession(true);
    try {
      const data = await api.auth.getMe();
      setSession({
        user: data.user,
        wallet: data.wallet,
        purchases: data.purchases || [],
        children: data.children || [],
        features: data.features,
      });
      if (data.user?.id) {
        localStorage.setItem('iqkids_current_user_id', data.user.id);
      }
    } catch (err) {
      console.warn('Phiên đăng nhập không hợp lệ, yêu cầu đăng nhập lại:', err);
      clearAuth();
    } finally {
      if (showLoading) setLoadingSession(false);
    }
  }, [clearAuth]);

  useEffect(() => {
    fetchSession();
  }, [authToken, fetchSession]);

  const refreshPublicFeatures = useCallback(async () => {
    try {
      setPublicFeatures(await api.getFeatures());
    } catch {
      // Bỏ qua lỗi: dùng cờ build làm fallback
    }
  }, []);

  useEffect(() => {
    void refreshPublicFeatures();
  }, [refreshPublicFeatures]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearAuth();
      clearChildSwitch();
      openAuthModal('login');
    };
    window.addEventListener('iqkids_auth_unauthorized', handleUnauthorized);
    return () => window.removeEventListener('iqkids_auth_unauthorized', handleUnauthorized);
  }, [clearAuth, clearChildSwitch, openAuthModal]);

  const login = async (token: string, loggedUser: User) => {
    clearChildSwitch();
    localStorage.setItem('iqkids_auth_token', token);
    localStorage.setItem('iqkids_current_user_id', loggedUser.id);
    setAuthToken(token);
    setIsAuthModalOpen(false);
    await fetchSession();
  };

  const register = async (token: string, registeredUser: User) => {
    await login(token, registeredUser);
  };

  const loginAsGuest = async (displayName: string) => {
    const res = await api.auth.guest({ display_name: displayName });
    await login(res.access_token, res.user);
    return res;
  };

  const completeAccount = async (data: { username: string; password?: string; name: string }) => {
    const res = await api.auth.completeAccount(data);
    await refreshSession();
    return res;
  };

  const enterChild = async (childId: string) => {
    const currentParentToken = localStorage.getItem('iqkids_auth_token');
    const parentName = session?.user?.name || '';
    const res = await api.parent.enterChild(childId);
    if (currentParentToken) {
      localStorage.setItem(PARENT_TOKEN_KEY, currentParentToken);
      localStorage.setItem(PARENT_NAME_KEY, parentName);
    }
    const childName = res.entered_child?.nickname || res.user?.name || 'Con';
    localStorage.setItem(ACTIVE_CHILD_KEY, childName);
    localStorage.setItem('iqkids_auth_token', res.access_token);
    localStorage.setItem('iqkids_current_user_id', res.user.id);
    setIsActiveChild(true);
    setActiveChildName(childName);
    setAuthToken(res.access_token);
    setSession({
      user: res.user,
      wallet: res.wallet,
      purchases: res.purchases || [],
      children: [],
      features: res.features,
    });
  };

  const exitChild = async () => {
    const parentToken = localStorage.getItem(PARENT_TOKEN_KEY);
    if (!parentToken) {
      clearChildSwitch();
      return;
    }
    clearChildSwitch();
    localStorage.setItem('iqkids_auth_token', parentToken);
    setAuthToken(parentToken);
    await fetchSession();
  };

  const logout = () => {
    clearAuth();
    clearChildSwitch();
    setLoadingSession(false);
  };

  const refreshSession = async () => {
    await fetchSession(false);
  };

  const updateUserWallet = (newBalance: number) => {
    const bal = Number(newBalance);
    if (!Number.isFinite(bal) || bal < 0) {
      console.warn('Bỏ qua cập nhật ví: số dư không hợp lệ', newBalance);
      return;
    }
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        wallet: {
          ...prev.wallet,
          balance: Math.floor(bal),
          transactions: prev.wallet?.transactions || [],
        },
      };
    });
  };

  const addPurchase = (gameId: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        purchases: [...(prev.purchases || []), gameId],
      };
    });
  };

  const updateUserStats = (xpAwarded: number, newLevel?: number, newStreak?: number) => {
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        user: {
          ...prev.user,
          xp: (prev.user.xp || 0) + xpAwarded,
          level: newLevel ?? prev.user.level,
          streak: newStreak ?? prev.user.streak,
        },
      };
    });
  };

  const user = session?.user || null;
  const wallet = session?.wallet || null;
  const purchases = session?.purchases || [];
  const childProfiles = session?.children || [];
  const features: SessionFeatures = {
    ...(publicFeatures || {}),
    ...(session?.features || {}),
  };
  const paymentsEnabled = isPaymentsEnabled(features);
  const unlockAll = isUnlockAllEnabled(features);
  const storeEnabled = isStoreEnabled(features);
  const currentUserId = user?.id || '';

  return (
    <AuthContext.Provider
      value={{
        authToken,
        currentUserId,
        session,
        user,
        wallet,
        purchases,
        children: childProfiles,
        features,
        paymentsEnabled,
        unlockAll,
        storeEnabled,
        publicFeatures,
        refreshPublicFeatures,
        isActiveChild,
        activeChildName,
        loadingSession,
        isAuthModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        login,
        register,
        loginAsGuest,
        completeAccount,
        enterChild,
        exitChild,
        logout,
        refreshSession,
        updateUserWallet,
        addPurchase,
        updateUserStats,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
