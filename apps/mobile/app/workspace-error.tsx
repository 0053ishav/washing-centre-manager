import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useWorkspace } from '@/providers/workspace-provider';

export default function WorkspaceErrorScreen() {
  const { error, refresh, isLoading } = useWorkspace();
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
    <View style={styles.container}>
      <Text style={styles.title}>Couldn't load your workspace</Text>
      <Text style={styles.message}>{error ?? 'Check your connection and try again.'}</Text>
      <Pressable
        accessibilityRole="button"
        disabled={retrying || isLoading}
        onPress={() => void retry()}
        style={styles.button}
      >
        {retrying || isLoading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Try again</Text>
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
  title: {
    color: '#0f172a',
    fontSize: 24,
    fontWeight: '800',
  },
  message: {
    color: '#475569',
    lineHeight: 22,
    marginTop: 12,
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    marginTop: 24,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
  },
});
