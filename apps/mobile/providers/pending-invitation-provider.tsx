import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

const STORAGE_KEY = 'washing-centre-pending-invitation';

type PendingInvitationContextValue = {
  token: string | null;
  isReady: boolean;
  setToken: (token: string) => Promise<void>;
  clearToken: () => Promise<void>;
};

const PendingInvitationContext = createContext<PendingInvitationContextValue | null>(null);

export function PendingInvitationProvider({ children }: PropsWithChildren) {
  const [token, setTokenState] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    void SecureStore.getItemAsync(STORAGE_KEY)
      .then((stored) => { if (mounted) setTokenState(stored); })
      .catch(() => undefined)
      .finally(() => { if (mounted) setIsReady(true); });
    return () => { mounted = false; };
  }, []);

  const setToken = useCallback(async (nextToken: string) => {
    setTokenState(nextToken);
    await SecureStore.setItemAsync(STORAGE_KEY, nextToken);
  }, []);

  const clearToken = useCallback(async () => {
    setTokenState(null);
    await SecureStore.deleteItemAsync(STORAGE_KEY);
  }, []);

  const value = useMemo(() => ({ token, isReady, setToken, clearToken }), [clearToken, isReady, setToken, token]);
  return <PendingInvitationContext.Provider value={value}>{children}</PendingInvitationContext.Provider>;
}

export function usePendingInvitation() {
  const context = useContext(PendingInvitationContext);
  if (!context) throw new Error('usePendingInvitation must be used inside PendingInvitationProvider');
  return context;
}
