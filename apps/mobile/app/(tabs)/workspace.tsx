import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useWorkspace } from '@/providers/workspace-provider';

export default function WorkspaceScreen() {
  const { memberships, activeMembership, setActiveWorkspaceId } = useWorkspace();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Your workspaces</Text>
      <Text style={styles.subtitle}>Switch between the workspaces you belong to.</Text>

      {memberships.map((membership) => {
        const isActive = membership.workspace_id === activeMembership?.workspace_id;

        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            key={membership.id}
            onPress={() => setActiveWorkspaceId(membership.workspace_id)}
            style={[styles.card, isActive && styles.activeCard]}
          >
            <View style={styles.cardContent}>
              <Text style={styles.workspaceName}>{membership.workspace.name}</Text>
              <Text style={styles.meta}>
                {membership.role} · {membership.workspace.business_currency}
              </Text>
            </View>
            {isActive ? <Text style={styles.activeLabel}>ACTIVE</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    gap: 14,
    backgroundColor: '#f8fafc',
  },
  title: {
    color: '#0f172a',
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    color: '#64748b',
    lineHeight: 21,
    marginBottom: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 16,
    backgroundColor: '#fff',
  },
  activeCard: {
    borderColor: '#0f172a',
  },
  cardContent: {
    flex: 1,
    gap: 5,
  },
  workspaceName: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '700',
  },
  meta: {
    color: '#64748b',
    fontSize: 13,
    textTransform: 'capitalize',
  },
  activeLabel: {
    color: '#0f172a',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
