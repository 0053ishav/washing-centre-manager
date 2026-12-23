import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

export default function WorkspaceScreen() {
  const { memberships, activeMembership, setActiveWorkspaceId, refresh } = useWorkspace();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };
  const { colors } = useAppTheme();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
      <Text style={[styles.title, { color: colors.text }]}>Your workspaces</Text>
      <Text style={[styles.subtitle, { color: colors.mutedText }]}>
        Switch between the workspaces you belong to.
      </Text>

      {memberships.map((membership) => {
        const isActive = membership.workspace_id === activeMembership?.workspace_id;

        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            key={membership.id}
            onPress={() => setActiveWorkspaceId(membership.workspace_id)}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: isActive ? colors.primary : colors.border,
              },
            ]}
          >
            <View style={styles.cardContent}>
              <Text style={[styles.workspaceName, { color: colors.text }]}>
                {membership.workspace.name}
              </Text>
              <Text style={[styles.meta, { color: colors.mutedText }]}>
                {membership.role} · {membership.workspace.business_currency}
              </Text>
            </View>
            {isActive ? <Text style={[styles.activeLabel, { color: colors.primary }]}>ACTIVE</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 14 },
  title: { fontSize: 26, fontWeight: '800' },
  subtitle: { lineHeight: 21, marginBottom: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  cardContent: { flex: 1, gap: 5 },
  workspaceName: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 13, textTransform: 'capitalize' },
  activeLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
});
