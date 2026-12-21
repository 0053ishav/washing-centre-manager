import { useHostedAuth } from '@clerk/expo/hosted-auth';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

type AuthMode = 'sign-in' | 'sign-up';

export default function AuthScreen() {
  const { startHostedAuth } = useHostedAuth();
  const [activeMode, setActiveMode] = useState<AuthMode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openAuth = async (mode: AuthMode) => {
    setActiveMode(mode);
    setError(null);

    try {
      await startHostedAuth({ mode });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication could not be started.');
    } finally {
      setActiveMode(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.brandMark}>
        <Text style={styles.brandInitial}>W</Text>
      </View>
      <Text style={styles.eyebrow}>STRNGE LABS</Text>
      <Text style={styles.title}>Washing Centre Manager</Text>
      <Text style={styles.subtitle}>
        Manage your washing business with one shared, secure workspace.
      </Text>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={activeMode !== null}
          onPress={() => void openAuth('sign-in')}
          style={[styles.primaryButton, activeMode !== null && styles.disabledButton]}
        >
          {activeMode === 'sign-in' ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryButtonText}>Sign in</Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={activeMode !== null}
          onPress={() => void openAuth('sign-up')}
          style={[styles.secondaryButton, activeMode !== null && styles.disabledButton]}
        >
          {activeMode === 'sign-up' ? (
            <ActivityIndicator />
          ) : (
            <Text style={styles.secondaryButtonText}>Create an account</Text>
          )}
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.footer}>Your account. Your workspace. Your business data.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#f8fafc',
  },
  brandMark: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    marginBottom: 24,
  },
  brandInitial: {
    color: '#fff',
    fontSize: 25,
    fontWeight: '800',
  },
  eyebrow: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 8,
  },
  title: {
    color: '#0f172a',
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 36,
  },
  subtitle: {
    color: '#475569',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 12,
    maxWidth: 360,
  },
  actions: {
    gap: 12,
    marginTop: 32,
  },
  primaryButton: {
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    minHeight: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  secondaryButtonText: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.6,
  },
  error: {
    color: '#b91c1c',
    marginTop: 16,
    lineHeight: 20,
  },
  footer: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 36,
  },
});
