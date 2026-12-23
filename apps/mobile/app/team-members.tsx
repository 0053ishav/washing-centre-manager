import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';

import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace, type WorkspaceRole } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

type MemberRow = {
  id: string;
  user_id: string;
  role: WorkspaceRole;
  created_at: string;
  profile: { email: string | null; display_name: string | null } | null;
};
type InvitationRow = {
  id: string;
  email: string;
  role: 'manager' | 'viewer';
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  created_at: string;
};
type InviteChannel = 'email' | 'whatsapp';

function invitationStatus(item: InvitationRow) {
  if (item.accepted_at) return 'Accepted';
  if (item.revoked_at) return 'Revoked';
  if (new Date(item.expires_at).getTime() <= Date.now()) return 'Expired';
  return 'Pending';
}

export default function TeamMembersScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const isOwner = activeMembership?.role === 'owner';
  const [modalVisible, setModalVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'manager' | 'viewer'>('manager');
  const [busy, setBusy] = useState(false);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['workspace-team', workspaceId],
    enabled: Boolean(workspaceId && isOwner),
    queryFn: async () => {
      const [membersResult, invitationsResult] = await Promise.all([
        supabase.from('workspace_members')
          .select('id, user_id, role, created_at, profile:profiles(email, display_name)')
          .eq('workspace_id', workspaceId!)
          .order('created_at', { ascending: true }),
        supabase.from('workspace_invitations')
          .select('id, email, role, expires_at, accepted_at, revoked_at, created_at')
          .eq('workspace_id', workspaceId!)
          .order('created_at', { ascending: false }),
      ]);
      if (membersResult.error) throw membersResult.error;
      if (invitationsResult.error) throw invitationsResult.error;
      return {
        members: (membersResult.data ?? []) as unknown as MemberRow[],
        invitations: (invitationsResult.data ?? []) as InvitationRow[],
      };
    },
  });

  const pendingCount = useMemo(
    () => (query.data?.invitations ?? []).filter((item) => invitationStatus(item) === 'Pending').length,
    [query.data?.invitations],
  );

  async function runInvitationAction(action: 'create' | 'resend', channel: InviteChannel, invitationId?: string) {
    if (!workspaceId || busy) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (action === 'create' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      Alert.alert('Check email address', 'Enter a valid email address for the person you want to invite.');
      return;
    }
    setBusy(true);
    if (invitationId) setBusyInvitationId(invitationId);
    try {
      const { data, error } = await supabase.functions.invoke('workspace-invitations', {
        body: action === 'create'
          ? { action, workspaceId, email: normalizedEmail, role, channel }
          : { action, invitationId, channel },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.invitationUrl) throw new Error('The invitation link was not returned.');
      if (channel === 'whatsapp') {
        await Share.share({
          message: 'You have been invited to join ' + (activeMembership?.workspace.name ?? 'a washing centre workspace') +
            ' as a ' + (action === 'create' ? role : 'workspace member') +
            '. Open this link in Washing Centre Manager: ' + data.invitationUrl,
        });
      } else {
        setSuccessMessage('An invitation email was sent to ' + (action === 'create' ? normalizedEmail : 'the invited member') + '.');
      }
      setModalVisible(false);
      setEmail('');
      await queryClient.invalidateQueries({ queryKey: ['workspace-team', workspaceId] });
    } catch (error) {
      Alert.alert('Could not process invitation', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
      setBusyInvitationId(null);
    }
  }

  function confirmRevoke(invitation: InvitationRow) {
    Alert.alert('Revoke invitation?', 'The invitation sent to ' + invitation.email + ' will stop working.', [
      { text: 'Keep invitation', style: 'cancel' },
      {
        text: 'Revoke',
        style: 'destructive',
        onPress: () => void (async () => {
          setBusyInvitationId(invitation.id);
          const { error } = await supabase.functions.invoke('workspace-invitations', {
            body: { action: 'revoke', invitationId: invitation.id },
          });
          setBusyInvitationId(null);
          if (error) Alert.alert('Could not revoke invitation', error.message);
          else await queryClient.invalidateQueries({ queryKey: ['workspace-team', workspaceId] });
        })(),
      },
    ]);
  }

  function confirmRemove(member: MemberRow) {
    const label = member.profile?.display_name || member.profile?.email || 'this member';
    Alert.alert('Remove team member?', label + ' will immediately lose access to this workspace. Historical business records will remain.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove member',
        style: 'destructive',
        onPress: () => void (async () => {
          const { error } = await supabase.rpc('remove_workspace_member', { p_membership_id: member.id });
          if (error) Alert.alert('Could not remove member', error.message);
          else await queryClient.invalidateQueries({ queryKey: ['workspace-team', workspaceId] });
        })(),
      },
    ]);
  }

  if (!isOwner) {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={styles.container}>
          <Text style={[styles.title, { color: colors.text }]}>Team Members</Text>
          <Text style={{ color: colors.mutedText }}>Only the workspace owner can manage team members.</Text>
          <Pressable onPress={() => router.back()} style={[styles.secondaryButton, { borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>Go back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={[styles.back, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontSize: 27, lineHeight: 30 }}>‹</Text>
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.title, { color: colors.text }]}>Team Members</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>{activeMembership?.workspace.name}</Text>
          </View>
          <Pressable onPress={() => setModalVisible(true)} style={[styles.addButton, { backgroundColor: colors.primary }]}>
            <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>＋ Invite</Text>
          </Pressable>
        </View>

        <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.summaryValue, { color: colors.text }]}>{query.data?.members.length ?? 0}</Text>
            <Text style={[styles.summaryLabel, { color: colors.mutedText }]}>Members</Text>
          </View>
          <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.summaryValue, { color: colors.text }]}>{pendingCount}</Text>
            <Text style={[styles.summaryLabel, { color: colors.mutedText }]}>Pending invites</Text>
          </View>
        </View>

        {query.isPending ? <ActivityIndicator color={colors.primary} style={{ marginTop: 18 }} /> : null}
        {query.error ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.danger, fontWeight: '700' }}>Couldn't load team members.</Text>
            <Pressable onPress={() => void query.refetch()}><Text style={{ color: colors.primary, fontWeight: '800' }}>Try again</Text></Pressable>
          </View>
        ) : null}

        <Text style={[styles.sectionTitle, { color: colors.text }]}>Current members</Text>
        {query.data?.members.map((member) => {
          const isOwnerMember = member.role === 'owner';
          const memberName = member.profile?.display_name || member.profile?.email || 'Workspace member';
          return (
            <View key={member.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.memberTop}>
                <View style={[styles.avatar, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={{ color: colors.primary, fontWeight: '900' }}>{memberName.slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.memberName, { color: colors.text }]}>{memberName}</Text>
                  <Text style={[styles.subtitle, { color: colors.mutedText }]}>{member.profile?.email || 'Email unavailable'}</Text>
                </View>
                <View style={[styles.roleBadge, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '900' }}>{member.role.toUpperCase()}</Text>
                </View>
              </View>
              {!isOwnerMember ? (
                <Pressable onPress={() => confirmRemove(member)} style={styles.removeButton}>
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '800' }}>Remove access</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Invitations</Text>
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>{query.data?.invitations.length ?? 0} total</Text>
        </View>
        {!query.data?.invitations.length && !query.isPending ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.memberName, { color: colors.text }]}>No invitations yet</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Invite a manager or viewer to share this workspace.</Text>
          </View>
        ) : null}
        {query.data?.invitations.map((invitation) => {
          const status = invitationStatus(invitation);
          const canResend = status === 'Pending' || status === 'Expired';
          return (
            <View key={invitation.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.memberTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.memberName, { color: colors.text }]}>{invitation.email}</Text>
                  <Text style={[styles.subtitle, { color: colors.mutedText }]}>{invitation.role.toUpperCase()} · Expires {new Date(invitation.expires_at).toLocaleDateString()}</Text>
                </View>
                <View style={[styles.roleBadge, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={{ color: status === 'Pending' ? colors.primary : colors.mutedText, fontSize: 10, fontWeight: '900' }}>{status.toUpperCase()}</Text>
                </View>
              </View>
              {canResend ? (
                <View style={styles.invitationActions}>
                  <Pressable disabled={busy} onPress={() => void runInvitationAction('resend', 'email', invitation.id)} style={[styles.smallButton, { borderColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{busyInvitationId === invitation.id ? 'Working…' : 'Resend email'}</Text>
                  </Pressable>
                  <Pressable disabled={busy} onPress={() => void runInvitationAction('resend', 'whatsapp', invitation.id)} style={[styles.smallButton, { borderColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>Share link</Text>
                  </Pressable>
                  {status === 'Pending' ? (
                    <Pressable disabled={busy} onPress={() => confirmRevoke(invitation)} style={[styles.smallButton, { borderColor: colors.danger }]}>
                      <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '800' }}>Revoke</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="slide" statusBarTranslucent onRequestClose={() => { if (!busy) setModalVisible(false); }}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <Pressable
            accessibilityLabel="Dismiss keyboard"
            accessible={false}
            onPress={Keyboard.dismiss}
            style={StyleSheet.absoluteFill}
          />
          <View style={[styles.modal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Invite a member</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close invitation dialog" disabled={busy} onPress={() => { Keyboard.dismiss(); setModalVisible(false); }}>
                  <Text style={{ color: colors.mutedText, fontSize: 25 }}>×</Text>
                </Pressable>
              </View>
              <Text style={[styles.fieldLabel, { color: colors.text }]}>EMAIL ADDRESS</Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="done"
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={Keyboard.dismiss}
                placeholder="person@example.com"
                placeholderTextColor={colors.mutedText}
                style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
              />
              <Text style={[styles.fieldLabel, { color: colors.text }]}>WORKSPACE ROLE</Text>
              <View style={styles.roleOptions}>
                {(['manager', 'viewer'] as const).map((item) => (
                  <Pressable key={item} onPress={() => { Keyboard.dismiss(); setRole(item); }} style={[styles.roleOption, { backgroundColor: role === item ? colors.primary + '18' : colors.background, borderColor: role === item ? colors.primary : colors.border }]}>
                    <Text style={{ color: role === item ? colors.primary : colors.text, fontWeight: '800', fontSize: 12 }}>{item === 'manager' ? 'Manager' : 'Viewer'}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>The invitation expires in 7 days. The invited person must verify and sign in with this email address.</Text>
              <Pressable disabled={busy} onPress={() => void runInvitationAction('create', 'email')} style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 }]}>
                {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '900' }}>Send email invitation</Text>}
              </Pressable>
              <Pressable disabled={busy} onPress={() => void runInvitationAction('create', 'whatsapp')} style={[styles.secondaryButton, { borderColor: colors.border, opacity: busy ? 0.6 : 1 }]}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>Create WhatsApp share link</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={Boolean(successMessage)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSuccessMessage(null)}
      >
        <View style={styles.alertBackdrop}>
          <View style={[styles.alertCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.alertIcon, { backgroundColor: colors.primary + '18' }]}>
              <Text style={{ color: colors.primary, fontSize: 24, fontWeight: '900' }}>✓</Text>
            </View>
            <Text style={[styles.alertTitle, { color: colors.text }]}>Invitation sent</Text>
            <Text style={[styles.alertMessage, { color: colors.mutedText }]}>{successMessage}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSuccessMessage(null)}
              style={[styles.alertButton, { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: colors.onPrimary, fontWeight: '900' }}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, paddingBottom: 40, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  back: { width: 40, height: 40, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 23, fontWeight: '900' },
  subtitle: { fontSize: 11, lineHeight: 16 },
  addButton: { minHeight: 40, borderRadius: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  summary: { minHeight: 80, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', padding: 14 },
  summaryValue: { fontSize: 23, fontWeight: '900' },
  summaryLabel: { fontSize: 11, marginTop: 2 },
  summaryDivider: { width: 1, height: 40, marginHorizontal: 14 },
  sectionTitle: { fontSize: 15, fontWeight: '900' },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 11 },
  memberTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  memberName: { fontSize: 13, fontWeight: '800' },
  roleBadge: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 6 },
  removeButton: { alignSelf: 'flex-start', paddingTop: 4 },
  invitationActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  smallButton: { minHeight: 34, borderWidth: 1, borderRadius: 9, paddingHorizontal: 9, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { minHeight: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  secondaryButton: { minHeight: 44, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end', padding: 12 },
  alertBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  alertCard: { width: '100%', maxWidth: 360, borderWidth: 1, borderRadius: 20, padding: 22, alignItems: 'center', gap: 12 },
  alertIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  alertTitle: { fontSize: 18, fontWeight: '900', textAlign: 'center' },
  alertMessage: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  alertButton: { minHeight: 44, width: '100%', borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  modal: { width: '100%', maxHeight: '90%', flexShrink: 1, borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  modalScroll: { flexGrow: 0 },
  modalContent: { padding: 18, gap: 12 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 18, fontWeight: '900' },
  fieldLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  roleOptions: { flexDirection: 'row', gap: 8 },
  roleOption: { flex: 1, minHeight: 42, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
