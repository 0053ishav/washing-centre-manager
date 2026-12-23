import { useClerk, useUser } from '@clerk/expo';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppAlert, type AppAlertConfig } from '@/components/AppAlert';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

type MoreRowProps = {
  title: string;
  description?: string;
  onPress: () => void;
  icon: string;
  danger?: boolean;
};

function MoreRow({ title, description, onPress, icon, danger = false }: MoreRowProps) {
  const { colors } = useAppTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: colors.background }]}>
        <Text style={{ fontSize: 19 }}>{icon}</Text>
      </View>
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: danger ? colors.danger : colors.text }]}>{title}</Text>
        {description ? <Text style={[styles.rowDescription, { color: colors.mutedText }]}>{description}</Text> : null}
      </View>
      <Text style={{ color: colors.mutedText, fontSize: 24 }}>›</Text>
    </Pressable>
  );
}

export default function MoreScreen() {
  const router = useRouter();
  const { signOut } = useClerk();
  const { user } = useUser();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const [alert, setAlert] = useState<AppAlertConfig | null>(null);

  const displayName = user?.fullName?.trim() || user?.firstName?.trim() || 'Account';
  const email = user?.primaryEmailAddress?.emailAddress || 'No email address';
  const role = activeMembership?.role
    ? activeMembership.role.charAt(0).toUpperCase() + activeMembership.role.slice(1)
    : 'Workspace member';

  const confirmSignOut = () => {
    setAlert({
      title: 'Sign out?',
      message: 'You can sign back in at any time.',
      variant: 'warning',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
      ],
    });
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>Account, workspace and app preferences.</Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/account')}
          style={[styles.profileCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
            {user?.imageUrl ? (
              <Image
                accessibilityLabel="Profile photo"
                source={{ uri: user.imageUrl }}
                style={styles.avatarImage}
              />
            ) : (
              <Text style={[styles.avatarText, { color: colors.onPrimary }]}>
                {displayName.slice(0, 1).toUpperCase()}
              </Text>
            )}
          </View>
          <View style={styles.profileCopy}>
            <Text numberOfLines={1} style={[styles.profileName, { color: colors.text }]}>{displayName}</Text>
            <Text numberOfLines={1} style={[styles.rowDescription, { color: colors.mutedText }]}>{email}</Text>
            <Text style={[styles.role, { color: colors.primary }]}>{role}</Text>
          </View>
          <Text style={{ color: colors.mutedText, fontSize: 24 }}>›</Text>
        </Pressable>

        <Text style={[styles.sectionLabel, { color: colors.mutedText }]}>BUSINESS</Text>
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <MoreRow
            icon="🏢"
            title="Workspace"
            description={activeMembership?.workspace.name ?? 'Workspace details'}
            onPress={() => router.push('/workspace-details')}
          />
          <View style={[styles.separator, { backgroundColor: colors.border }]} />
          <MoreRow
            icon="🚗"
            title="Vehicles"
            description="Manage saved vehicles and visit history"
            onPress={() => router.push('/vehicles')}
          />
          <View style={[styles.separator, { backgroundColor: colors.border }]} />
          <MoreRow
            icon="🔀"
            title="Switch workspace"
            description="Choose another workspace"
            onPress={() => router.push('/(tabs)/workspace')}
          />

          {activeMembership?.role === 'owner' ? (
            <>
              <View style={[styles.separator, { backgroundColor: colors.border }]} />
              <MoreRow
                icon="🧼"
                title="Wash services"
                description="Manage services and prices"
                onPress={() => router.push('/services')}
              />
            </>
          ) : null}
        </View>

        <Text style={[styles.sectionLabel, { color: colors.mutedText }]}>PREFERENCES</Text>
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <MoreRow
            icon="🎨"
            title="Appearance"
            description="System, light and dark theme"
            onPress={() => router.push('/(tabs)/settings')}
          />
        </View>

        <Text style={[styles.sectionLabel, { color: colors.mutedText }]}>HELP & INFORMATION</Text>
        <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <MoreRow
            icon="💬"
            title="Help & Support"
            description="Troubleshooting and getting help"
            onPress={() => router.push({ pathname: '/about', params: { section: 'support' } })}
          />
          <View style={[styles.separator, { backgroundColor: colors.border }]} />
          <MoreRow
            icon="ℹ️"
            title="About Washing Centre Manager"
            description="App information and version"
            onPress={() => router.push('/about')}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={confirmSignOut}
          style={[styles.signOut, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={{ color: colors.danger, fontSize: 15, fontWeight: '800' }}>Sign out</Text>
        </Pressable>
        <Text style={[styles.footer, { color: colors.mutedText }]}>Washing Center Manager</Text>
      </ScrollView>
      <AppAlert alert={alert} onDismiss={() => setAlert(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 12, paddingBottom: 34 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17, marginBottom: 4 },
  profileCard: { minHeight: 88, borderWidth: 1, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 21, fontWeight: '900' },
  avatarImage: { width: '100%', height: '100%', borderRadius: 24 },
  profileCopy: { flex: 1, gap: 3 },
  profileName: { fontSize: 16, fontWeight: '800' },
  role: { fontSize: 11, fontWeight: '800', marginTop: 2 },
  sectionLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginTop: 8, marginBottom: 1 },
  group: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  row: { minHeight: 68, paddingHorizontal: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 11 },
  rowIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 13, fontWeight: '700' },
  rowDescription: { fontSize: 12, lineHeight: 17 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 61 },
  signOut: { minHeight: 50, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  footer: { textAlign: 'center', fontSize: 11, marginTop: 8 },
});
