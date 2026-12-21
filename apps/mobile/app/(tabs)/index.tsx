import { useClerk, useUser } from '@clerk/expo';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useWorkspace } from '@/providers/workspace-provider';

export default function OverviewScreen() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const { activeMembership } = useWorkspace();

  if (!activeMembership) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>WASHING CENTRE MANAGER</Text>
      <Text style={styles.title}>Welcome{user?.firstName ? `, ${user.firstName}` : ''}</Text>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>ACTIVE WORKSPACE</Text>
        <Text style={styles.workspaceName}>{activeMembership.workspace.name}</Text>
        <Text style={styles.role}>Your role: {activeMembership.role}</Text>
      </View>
      <Text style={styles.description}>
        Your workspace is connected. Customer, vehicle, wash, and payment workflows will be
        added on top of this authenticated foundation.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void signOut()}
        style={styles.signOutButton}
      >
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    gap: 18,
    backgroundColor: '#f8fafc',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    marginTop: 12,
  },
  title: {
    color: '#0f172a',
    fontSize: 28,
    fontWeight: '800',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  cardLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  workspaceName: {
    color: '#0f172a',
    fontSize: 20,
    fontWeight: '700',
  },
  role: {
    color: '#475569',
    textTransform: 'capitalize',
  },
  description: {
    color: '#475569',
    lineHeight: 22,
  },
  signOutButton: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 16,
    paddingVertical: 11,
    marginTop: 'auto',
  },
  signOutText: {
    color: '#0f172a',
    fontWeight: '600',
  },
});
