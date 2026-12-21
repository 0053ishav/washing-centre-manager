import { useAuth } from '@clerk/expo';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createContext, useContext, useMemo, type PropsWithChildren } from 'react';

type SupabaseContextValue = {
  client: SupabaseClient;
};

const SupabaseContext = createContext<SupabaseContextValue | null>(null);

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export function SupabaseProvider({ children }: PropsWithChildren) {
  const { getToken, isSignedIn } = useAuth();

  const client = useMemo(
    () =>
      createClient(supabaseUrl, supabasePublishableKey, {
        accessToken: async () => (isSignedIn ? await getToken() : null),
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      }),
    [getToken, isSignedIn],
  );

  return <SupabaseContext.Provider value={{ client }}>{children}</SupabaseContext.Provider>;
}

export function useSupabase() {
  const context = useContext(SupabaseContext);

  if (!context) {
    throw new Error('useSupabase must be used inside SupabaseProvider');
  }

  return context.client;
}
