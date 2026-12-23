import { useUser } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

export default function AccountScreen() {
  const router = useRouter();
  const { user, isLoaded } = useUser();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();

  const name = user?.fullName?.trim() || user?.firstName?.trim() || 'Name not provided';
  const email = user?.primaryEmailAddress?.emailAddress || 'No email address';
  const role = activeMembership?.role
    ? activeMembership.role.charAt(0).toUpperCase() + activeMembership.role.slice(1)
    : 'Not assigned';

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.navigationHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}
            style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{"Account"}</Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>Your sign-in identity and workspace access.</Text>

        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          {isLoaded && user?.imageUrl ? (
            <Image
              accessibilityLabel="Profile photo"
              source={{ uri: user.imageUrl }}
              style={styles.avatarImage}
            />
          ) : (
            <Text style={[styles.avatarText, { color: colors.onPrimary }]}>{name.slice(0, 1).toUpperCase()}</Text>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.mutedText }]}>FULL NAME</Text>
            <Text style={[styles.value, { color: colors.text }]}>{isLoaded ? name : 'Loading…'}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.mutedText }]}>EMAIL ADDRESS</Text>
            <Text style={[styles.value, { color: colors.text }]}>{isLoaded ? email : 'Loading…'}</Text>
            {user?.primaryEmailAddress?.verification?.status !== 'verified' ? (
              <Text style={[styles.hint, { color: colors.warning }]}>Email verification may be required.</Text>
            ) : null}
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.mutedText }]}>WORKSPACE ROLE</Text>
            <Text style={[styles.value, { color: colors.text }]}>{role}</Text>
          </View>
        </View>

        <Text style={[styles.note, { color: colors.mutedText }]}>
          Your name and email are managed securely by your sign-in account. Workspace role is assigned by the workspace and cannot be changed here.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 12, paddingBottom: 32 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  avatar: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginVertical: 12 },
  avatarText: { fontSize: 28, fontWeight: '900' },
  avatarImage: { width: '100%', height: '100%', borderRadius: 34 },
  card: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  field: { padding: 16, gap: 6 },
  label: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  value: { fontSize: 15, fontWeight: '700' },
  hint: { fontSize: 11 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  note: { fontSize: 12, lineHeight: 18, marginTop: 2 },
});
