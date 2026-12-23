import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@clerk/expo';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { usePendingInvitation } from '@/providers/pending-invitation-provider';
import { useAppTheme } from '@/theme';

export default function InvitationAcceptanceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token : '';
  const { isLoaded, isSignedIn, signOut } = useAuth({ treatPendingAsSignedOut: false });
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { refresh, setActiveWorkspaceId } = useWorkspace();
  const { setToken, clearToken } = usePendingInvitation();
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Preparing your invitation…');
  const [failed, setFailed] = useState(false);
  const [requiresAccountSwitch, setRequiresAccountSwitch] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    if (token) void setToken(token);
  }, [setToken, token]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !token || started.current) return;
    started.current = true;
    setBusy(true);
    setMessage('Verifying your email and joining the workspace…');
    void (async () => {
      const { data, error } = await supabase.functions.invoke('workspace-invitations', {
        body: { action: 'accept', token },
      });
      if (error || data?.error || !data?.workspaceId) {
        let responseData: { code?: string; error?: string } | null = null;
        try {
          const response = (error as { context?: Response } | null)?.context;
          if (response) responseData = await response.clone().json();
        } catch {
          // Keep the original SDK error if the response body is not JSON.
        }
        const errorCode = data?.code ?? responseData?.code;
        const errorMessage = data?.error ?? responseData?.error ?? error?.message;
        const accountMismatch = errorCode === 'INVITATION_EMAIL_MISMATCH' ||
          /invitation.*email|email.*invitation|email address.*invitation/i.test(errorMessage ?? '');
        setFailed(true);
        setRequiresAccountSwitch(accountMismatch);
        setMessage(errorMessage || 'This invitation could not be accepted. Please try again or return to the app.');
        setBusy(false);
        started.current = false;
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['workspace-memberships'] });
      await refresh();
      setActiveWorkspaceId(data.workspaceId);
      await clearToken();
      setMessage('You have joined the workspace.');
      router.replace('/(tabs)');
    })().catch((error: unknown) => {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'This invitation could not be accepted.');
      setBusy(false);
      started.current = false;
    });
  }, [attempt, clearToken, isLoaded, isSignedIn, queryClient, refresh, router, setActiveWorkspaceId, supabase, token]);

  const signIn = async () => {
    if (token) await setToken(token);
    router.replace('/(auth)');
  };

  const switchAccount = async () => {
    if (token) await setToken(token);
    await signOut();
    router.replace('/(auth)');
  };

  const returnToApp = async () => {
    // Dismiss the persisted auto-open state. The invitation itself remains
    // usable from the original email/link whenever the recipient is ready.
    await clearToken();
    router.replace('/(tabs)');
  };

  const retry = () => {
    started.current = false;
    setFailed(false);
    setRequiresAccountSwitch(false);
    setAttempt((value) => value + 1);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={styles.container}>
        <View style={[styles.icon, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 28 }}>✉️</Text>
        </View>
        <Text style={[styles.title, { color: colors.text }]}>Workspace invitation</Text>
        <Text style={[styles.message, { color: colors.mutedText }]}>{message}</Text>
        {busy ? <ActivityIndicator color={colors.primary} size="large" /> : null}
        {!isLoaded ? <ActivityIndicator color={colors.primary} /> : null}
        {isLoaded && !isSignedIn ? (
          <Pressable onPress={() => void signIn()} style={[styles.button, { backgroundColor: colors.primary }]}>
            <Text style={{ color: colors.onPrimary, fontWeight: '900' }}>Sign in or create account</Text>
          </Pressable>
        ) : null}
        {failed && requiresAccountSwitch ? (
          <Pressable onPress={() => void switchAccount()} style={[styles.button, { backgroundColor: colors.primary }]}>
            <Text style={{ color: colors.onPrimary, fontWeight: '900' }}>Switch account</Text>
          </Pressable>
        ) : null}
        {failed && !requiresAccountSwitch ? (
          <Pressable onPress={retry} style={[styles.button, { borderColor: colors.border, borderWidth: 1 }]}>
            <Text style={{ color: colors.text, fontWeight: '800' }}>Try again</Text>
          </Pressable>
        ) : null}
        {failed ? (
          <Pressable onPress={() => void returnToApp()} style={[styles.button, { borderColor: colors.border, borderWidth: 1 }]}>
            <Text style={{ color: colors.text, fontWeight: '800' }}>Back to app</Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 16 },
  icon: { width: 64, height: 64, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '900' },
  message: { fontSize: 13, lineHeight: 20, textAlign: 'center', maxWidth: 300 },
  button: { minHeight: 48, borderRadius: 11, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minWidth: 210 },
});
