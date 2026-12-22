import { useClerk, useUser } from '@clerk/expo';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

export default function OverviewScreen() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();

  if (!activeMembership) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.eyebrow, { color: colors.mutedText }]}>WASHING CENTRE MANAGER</Text>
      <Text style={[styles.title, { color: colors.text }]}>
        Welcome{user?.firstName ? `, ${user.firstName}` : ''}
      </Text>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.cardLabel, { color: colors.mutedText }]}>ACTIVE WORKSPACE</Text>
        <Text style={[styles.workspaceName, { color: colors.text }]}>{activeMembership.workspace.name}</Text>
        <Text style={[styles.role, { color: colors.mutedText }]}>Your role: {activeMembership.role}</Text>
      </View>
      <Text style={[styles.description, { color: colors.mutedText }]}>
        Your workspace is connected. Customer, vehicle, wash, and payment workflows will be
        added on top of this authenticated foundation.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void signOut()}
        style={[styles.signOutButton, { borderColor: colors.border }]}
      >
        <Text style={[styles.signOutText, { color: colors.text }]}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 18 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginTop: 12 },
  title: { fontSize: 28, fontWeight: '800' },
  card: { borderRadius: 16, padding: 20, borderWidth: 1, gap: 8 },
  cardLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  workspaceName: { fontSize: 20, fontWeight: '700' },
  role: { textTransform: 'capitalize' },
  description: { lineHeight: 22 },
  signOutButton: {
    alignSelf: 'flex-start', borderRadius: 10, borderWidth: 1,
    paddingHorizontal: 16, paddingVertical: 11, marginTop: 'auto',
  },
  signOutText: { fontWeight: '600' },
});
