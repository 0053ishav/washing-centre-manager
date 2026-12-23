import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

export default function WorkspaceErrorScreen() {
  const { error, refresh, isLoading } = useWorkspace();
  const { colors } = useAppTheme();
  const [retrying, setRetrying] = useState(false);

  const retry = async () => {
    setRetrying(true);
    try {
      await refresh();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Couldn't load your workspace</Text>
      <Text style={[styles.message, { color: colors.mutedText }]}>
        {error ?? 'Check your connection and try again.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        disabled={retrying || isLoading}
        onPress={() => void retry()}
        style={[styles.button, { backgroundColor: colors.primary }]}
      >
        {retrying || isLoading ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Try again</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 16 },
  title: { fontSize: 24, fontWeight: '800' },
  message: { lineHeight: 22, marginTop: 12 },
  button: { minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  buttonText: { fontWeight: '700' },
});
