import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as RouterThemeProvider,
  type Href,
  useLocalSearchParams,
  useRouter,
  useSegments,
} from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { AppState, ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import 'react-native-reanimated';

import { AppThemeProvider, useAppTheme } from '@/theme';
import { SupabaseProvider } from '@/providers/supabase-provider';
import { WorkspaceProvider, useWorkspace } from '@/providers/workspace-provider';
import { PendingInvitationProvider, usePendingInvitation } from '@/providers/pending-invitation-provider';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

const clerkPublishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      refetchOnMount: true,
    },
  },
});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) void SplashScreen.hideAsync();
  }, [loaded]);

  if (!loaded) return null;

  if (!clerkPublishableKey || !supabaseUrl || !supabasePublishableKey) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>App configuration required</Text>
        <Text style={styles.message}>
          Add EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, EXPO_PUBLIC_SUPABASE_URL, and
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to apps/mobile/.env.
        </Text>
      </View>
    );
  }

  return (
    <ClerkProvider publishableKey={clerkPublishableKey} tokenCache={tokenCache}>
      <AppThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SupabaseProvider>
            <PendingInvitationProvider>
              <WorkspaceProvider>
                <RootLayoutNav />
              </WorkspaceProvider>
            </PendingInvitationProvider>
          </SupabaseProvider>
        </QueryClientProvider>
      </AppThemeProvider>
    </ClerkProvider>
  );
}

function RootLayoutNav() {
  const { colorScheme, colors, isReady } = useAppTheme();
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  const { isLoading: workspaceLoading, memberships, error: workspaceError, refresh: refreshMemberships } = useWorkspace();
  const { token: pendingInviteToken, isReady: pendingInviteReady, setToken: setPendingInviteToken } = usePendingInvitation();
  const routeParams = useLocalSearchParams<{ token?: string }>();
  const segments = useSegments();
  const router = useRouter();
  const firstSegment = segments[0] as string | undefined;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;

      // Revalidate access before refreshing workspace-scoped data.
      void (async () => {
        await refreshMemberships();
        await queryClient.invalidateQueries({
          predicate: (query) =>
            query.queryKey[0] !== 'workspace-memberships' && query.isActive(),
          refetchType: 'active',
        });
      })();
    });

    return () => subscription.remove();
  }, [queryClient, refreshMemberships]);

  useEffect(() => {
    if (firstSegment === 'invite' && typeof routeParams.token === 'string' && routeParams.token) {
      void setPendingInviteToken(routeParams.token);
    }
  }, [firstSegment, routeParams.token, setPendingInviteToken]);

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      if (firstSegment !== '(auth)' && firstSegment !== 'invite') router.replace('/(auth)' as Href);
      return;
    }

    if (!pendingInviteReady || workspaceLoading) return;

    if (pendingInviteToken) {
      if (firstSegment !== 'invite') {
        router.replace({ pathname: '/invite/[token]', params: { token: pendingInviteToken } } as Href);
      }
      return;
    }

    if (firstSegment === 'invite') return;

    if (workspaceError) {
      if (firstSegment !== 'workspace-error') router.replace('/workspace-error' as Href);
      return;
    }

    if (memberships.length === 0) {
      if (firstSegment !== 'onboarding') router.replace('/onboarding' as Href);
      return;
    }

    if (
      firstSegment === '(auth)' ||
      firstSegment === 'onboarding' ||
      firstSegment === 'workspace-error' ||
      firstSegment === undefined
    ) {
      router.replace('/(tabs)' as Href);
    }
  }, [
    firstSegment,
    isLoaded,
    pendingInviteReady,
    pendingInviteToken,
    routeParams.token,
    setPendingInviteToken,
    isSignedIn,
    memberships.length,
    router,
    workspaceError,
    workspaceLoading,
  ]);

  // Keep the auth route from mounting for a signed-in user while Expo Router
  // applies the redirect to the authenticated area.
  const isRedirectingSignedInUser =
    isSignedIn && (firstSegment === '(auth)' || firstSegment === undefined);

  if (
    !isReady ||
    !isLoaded ||
    !pendingInviteReady ||
    (isSignedIn && workspaceLoading) ||
    isRedirectingSignedInUser
  ) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const routerTheme = {
    ...(colorScheme === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      ...(colorScheme === 'dark' ? DarkTheme.colors : DefaultTheme.colors),
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.danger,
    },
  };

  return (
    <RouterThemeProvider value={routerTheme}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="workspace-error" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="new-wash" options={{ title: "New wash" }} />
        <Stack.Screen name="wash/[id]" options={{ title: "Wash details" }} />
        <Stack.Screen name="services" options={{ title: "Manage services" }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="workspace-details" options={{ title: 'Workspace' }} />
        <Stack.Screen name="team-members" options={{ title: 'Team Members' }} />
        <Stack.Screen name="invite/[token]" options={{ title: 'Workspace invitation' }} />
        <Stack.Screen name="about" options={{ title: 'About' }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>
    </RouterThemeProvider>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 12,
    color: '#111827',
  },
  message: {
    color: '#4b5563',
    textAlign: 'center',
    lineHeight: 22,
  },
});
