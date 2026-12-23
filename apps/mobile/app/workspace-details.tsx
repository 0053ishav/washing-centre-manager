import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

export default function WorkspaceDetailsScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { activeMembership, refresh } = useWorkspace();
  const { colors } = useAppTheme();
  const [name, setName] = useState(activeMembership?.workspace.name ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const isOwner = activeMembership?.role === 'owner';
  const workspace = activeMembership?.workspace;

  useEffect(() => {
    setName(workspace?.name ?? '');
  }, [workspace?.id, workspace?.name]);

  const onRefresh = async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };

  const save = async () => {
    const nextName = name.trim();
    if (!workspace || !isOwner || isSaving) return;
    if (!nextName || nextName.length > 120) {
      Alert.alert('Check workspace name', 'Enter a name between 1 and 120 characters.');
      return;
    }
    if (nextName === workspace.name) {
      router.back();
      return;
    }

    setIsSaving(true);
    const { data, error } = await supabase
      .from('workspaces')
      .update({ name: nextName })
      .eq('id', workspace.id)
      .select('id')
      .maybeSingle();
    setIsSaving(false);

    if (error || !data) {
      Alert.alert('Could not save changes', error?.message ?? 'You do not have permission to edit this workspace.');
      return;
    }

    await refresh();
    Alert.alert('Workspace updated', 'The workspace name has been saved.');
    router.back();
  };

  if (!workspace) {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Workspace unavailable</Text>
          <Text style={{ color: colors.mutedText }}>No active workspace is selected.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
        <View style={styles.navigationHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}
            style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{"Workspace"}</Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>Business details and workspace access.</Text>

        <View style={[styles.identity, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.icon, { backgroundColor: colors.background }]}>
            <Text style={{ fontSize: 26 }}>🏢</Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.workspaceName, { color: colors.text }]}>{workspace.name}</Text>
            <Text style={[styles.meta, { color: colors.mutedText }]}>{activeMembership.role.toUpperCase()} · {workspace.business_currency}</Text>
          </View>
        </View>

        {isOwner ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/team-members')}
            style={[styles.teamCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={[styles.teamIcon, { backgroundColor: colors.background }]}>
              <Text style={{ fontSize: 20 }}>👥</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.teamTitle, { color: colors.text }]}>Team Members</Text>
              <Text style={[styles.hint, { color: colors.mutedText }]}>Invite managers and viewers, or manage workspace access.</Text>
            </View>
            <Text style={{ color: colors.mutedText, fontSize: 24 }}>›</Text>
          </Pressable>
        ) : null}

        <Text style={[styles.label, { color: colors.text }]}>WORKSPACE NAME</Text>
        <TextInput
          accessibilityLabel="Workspace name"
          autoCapitalize="words"
          editable={isOwner}
          maxLength={120}
          onChangeText={setName}
          value={name}
          placeholder="Business name"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, opacity: isOwner ? 1 : 0.65 }]}
        />
        {!isOwner ? <Text style={[styles.hint, { color: colors.mutedText }]}>Only a workspace owner can change these details.</Text> : null}

        <View style={[styles.infoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.mutedText }]}>Your role</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>{activeMembership.role}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.mutedText }]}>Business currency</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>{workspace.business_currency}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.mutedText }]}>Workspace access</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>Private to members</Text>
          </View>
        </View>

        {isOwner ? (
          <Pressable accessibilityRole="button" disabled={isSaving} onPress={() => void save()} style={[styles.save, { backgroundColor: colors.primary, opacity: isSaving ? 0.65 : 1 }]}>
            {isSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '900' }}>Save changes</Text>}
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, gap: 12, paddingBottom: 36 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 21, fontWeight: '800' },
  subtitle: { fontSize: 13, lineHeight: 19 },
  identity: { minHeight: 82, borderWidth: 1, borderRadius: 14, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 8 },
  icon: { width: 48, height: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  workspaceName: { fontSize: 16, fontWeight: '900' },
  meta: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  label: { fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  input: { minHeight: 50, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, fontSize: 15 },
  hint: { fontSize: 12, lineHeight: 17 },
  teamCard: { minHeight: 76, borderWidth: 1, borderRadius: 13, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  teamIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  teamTitle: { fontSize: 14, fontWeight: '900' },
  infoCard: { borderWidth: 1, borderRadius: 13, overflow: 'hidden', marginTop: 8 },
  infoRow: { minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  infoLabel: { fontSize: 12 },
  infoValue: { fontSize: 13, fontWeight: '700', textTransform: 'capitalize' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  save: { minHeight: 50, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
});
