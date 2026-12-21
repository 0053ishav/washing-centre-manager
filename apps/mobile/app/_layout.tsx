import { ClerkProvider, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Href, useRouter, useSegments } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import { SupabaseProvider } from '@/providers/supabase-provider';
import { WorkspaceProvider, useWorkspace } from '@/providers/workspace-provider';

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
      <QueryClientProvider client={queryClient}>
        <SupabaseProvider>
          <WorkspaceProvider>
            <RootLayoutNav />
          </WorkspaceProvider>
        </SupabaseProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  const { isLoading: workspaceLoading, memberships, error: workspaceError } = useWorkspace();
  const segments = useSegments();
  const router = useRouter();
  const firstSegment = segments[0] as string | undefined;

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      if (firstSegment !== '(auth)') router.replace('/(auth)' as Href);
      return;
    }

    if (workspaceLoading) return;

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
    isSignedIn,
    memberships.length,
    router,
    workspaceError,
    workspaceLoading,
  ]);

  if (!isLoaded || (isSignedIn && workspaceLoading)) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="workspace-error" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#fff',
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
