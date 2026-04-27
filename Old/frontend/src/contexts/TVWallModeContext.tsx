import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'dobacksoft_tvwall_mode';
const STORAGE_PAGE_KEY = 'dobacksoft_tvwall_page';

interface TVWallModeContextValue {
  isTVWall: boolean;
  tvWallPage: string | null;
  setTVWall: (value: boolean, page?: string) => void;
  toggleTVWall: (page?: string) => void;
}

const TVWallModeContext = createContext<TVWallModeContextValue | null>(null);

export const TVWallModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isTVWall, setIsTVWallState] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored === 'true';
    } catch {
      return false;
    }
  });
  const [tvWallPage, setTvWallPage] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_PAGE_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(isTVWall));
      if (tvWallPage) localStorage.setItem(STORAGE_PAGE_KEY, tvWallPage);
      else localStorage.removeItem(STORAGE_PAGE_KEY);
    } catch {
      // ignore
    }
  }, [isTVWall, tvWallPage]);

  const setTVWall = useCallback((value: boolean, page?: string) => {
    setIsTVWallState(value);
    setTvWallPage(value && page ? page : null);
  }, []);

  const toggleTVWall = useCallback((page?: string) => {
    setIsTVWallState((prev) => {
      if (prev) {
        setTvWallPage(null);
        return false;
      }
      if (page) {
        setTvWallPage(page);
        return true;
      }
      return false;
    });
  }, []);

  const value: TVWallModeContextValue = {
    isTVWall,
    tvWallPage,
    setTVWall,
    toggleTVWall,
  };

  return (
    <TVWallModeContext.Provider value={value}>
      {children}
    </TVWallModeContext.Provider>
  );
};

export const useTVWallMode = (): TVWallModeContextValue => {
  const ctx = useContext(TVWallModeContext);
  if (!ctx) {
    throw new Error('useTVWallMode must be used within TVWallModeProvider');
  }
  return ctx;
};

export const useOptionalTVWallMode = (): TVWallModeContextValue | null => {
  return useContext(TVWallModeContext);
};
