import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useWorkspace } from '@/providers/workspace-provider';

export default function WorkspaceOnboardingScreen() {
  const { createWorkspace, isCreatingWorkspace } = useWorkspace();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const normalizedName = name.trim();

    if (normalizedName.length < 1 || normalizedName.length > 120) {
      setError('Workspace name must be between 1 and 120 characters.');
      return;
    }

    setError(null);

    try {
      await createWorkspace(normalizedName, 'INR');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create your workspace.');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>GET STARTED</Text>
      <Text style={styles.title}>Create your workspace</Text>
      <Text style={styles.subtitle}>
        Your workspace keeps your business records and team members together. You will become its
        owner and can manage access later.
      </Text>

      <Text style={styles.label}>Business or workspace name</Text>
      <TextInput
        accessibilityLabel="Workspace name"
        autoCapitalize="words"
        maxLength={120}
        onChangeText={setName}
        placeholder="e.g. Sunrise Car Wash"
        placeholderTextColor="#94a3b8"
        style={styles.input}
        value={name}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        accessibilityRole="button"
        disabled={isCreatingWorkspace}
        onPress={() => void submit()}
        style={[styles.button, isCreatingWorkspace && styles.disabledButton]}
      >
        {isCreatingWorkspace ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Create workspace</Text>
        )}
      </Pressable>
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
  eyebrow: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
    marginBottom: 10,
  },
  title: {
    color: '#0f172a',
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    color: '#475569',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 12,
    marginBottom: 30,
  },
  label: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    color: '#0f172a',
    backgroundColor: '#fff',
    fontSize: 15,
  },
  button: {
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    marginTop: 18,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  disabledButton: {
    opacity: 0.6,
  },
  error: {
    color: '#b91c1c',
    marginTop: 10,
    lineHeight: 20,
  },
});
