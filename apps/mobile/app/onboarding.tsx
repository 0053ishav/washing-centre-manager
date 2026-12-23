import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

export default function WorkspaceOnboardingScreen() {
  const { createWorkspace, isCreatingWorkspace } = useWorkspace();
  const { colors } = useAppTheme();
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
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.eyebrow, { color: colors.mutedText }]}>GET STARTED</Text>
      <Text style={[styles.title, { color: colors.text }]}>Create your workspace</Text>
      <Text style={[styles.subtitle, { color: colors.mutedText }]}>
        Your workspace keeps your business records and team members together. You will become its
        owner and can manage access later.
      </Text>

      <Text style={[styles.label, { color: colors.text }]}>Business or workspace name</Text>
      <TextInput
        accessibilityLabel="Workspace name"
        autoCapitalize="words"
        maxLength={120}
        onChangeText={setName}
        placeholder="e.g. Sunrise Car Wash"
        placeholderTextColor={colors.mutedText}
        style={[
          styles.input,
          { borderColor: colors.border, color: colors.text, backgroundColor: colors.surface },
        ]}
        value={name}
      />

      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}

      <Pressable
        accessibilityRole="button"
        disabled={isCreatingWorkspace}
        onPress={() => void submit()}
        style={[
          styles.button,
          { backgroundColor: colors.primary },
          isCreatingWorkspace && styles.disabledButton,
        ]}
      >
        {isCreatingWorkspace ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Create workspace</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 16 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.6, marginBottom: 10 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 12, marginBottom: 30 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 11, paddingHorizontal: 14, fontSize: 15 },
  button: { minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  buttonText: { fontWeight: '700', fontSize: 15 },
  disabledButton: { opacity: 0.6 },
  error: { marginTop: 10, lineHeight: 20 },
});
