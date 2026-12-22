import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme';

function LegalLink({
  label,
  url,
  colors,
}: {
  label: string;
  url?: string;
  colors: ReturnType<typeof useAppTheme>['colors'];
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ disabled: !url }}
      disabled={!url}
      onPress={() => url && Linking.openURL(url)}
      style={styles.legalLink}
    >
      <Text style={[styles.legalLabel, { color: colors.text }]}>{label}</Text>
      <Text style={[styles.legalAction, { color: url ? colors.primary : colors.mutedText }]}>
        {url ? 'View ↗' : 'Not configured'}
      </Text>
    </Pressable>
  );
}

export default function AboutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ section?: string }>();
  const { colors } = useAppTheme();
  const version = Constants.expoConfig?.version ?? 'Development build';
  const showSupport = params.section === 'support';
  const privacyPolicyUrl = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL?.trim();
  const termsOfServiceUrl = process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL?.trim();
  const isWebUrl = (value?: string) => Boolean(value && /^https?:\/\//i.test(value));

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
          <Text style={[styles.headerTitle, { color: colors.text }]}>{showSupport ? 'Help & Support' : 'About'}</Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          {showSupport ? 'A few steps to help resolve common issues.' : 'Information about the app running your wash centre.'}
        </Text>

        {showSupport ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Business data or workspace access</Text>
            <Text style={[styles.body, { color: colors.mutedText }]}>Contact your workspace owner if a customer, vehicle, wash, payment, or workspace detail looks incorrect. Workspace owners manage member access.</Text>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Text style={[styles.heading, { color: colors.text }]}>Sign-in problems</Text>
            <Text style={[styles.body, { color: colors.mutedText }]}>Check your internet connection, then close and reopen the app. If your session has expired, sign in again from the account screen.</Text>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <Text style={[styles.heading, { color: colors.text }]}>Something did not save?</Text>
            <Text style={[styles.body, { color: colors.mutedText }]}>Do not assume a failed save was recorded. Check the relevant list before submitting again, and retry when your connection is stable.</Text>
          </View>
        ) : (
          <>
            <View style={[styles.brandCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.brandIcon, { backgroundColor: colors.primary }]}>
                <Text style={{ fontSize: 27 }}>🚿</Text>
              </View>
              <Text style={[styles.brandTitle, { color: colors.text }]}>Washing Centre Manager</Text>
              <Text style={[styles.body, { color: colors.mutedText }]}>Simple tools to manage daily wash operations, customers, and collections.</Text>
            </View>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.versionRow}>
                <Text style={[styles.body, { color: colors.mutedText }]}>App version</Text>
                <Text style={[styles.version, { color: colors.text }]}>{version}</Text>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.versionRow}>
                <Text style={[styles.body, { color: colors.mutedText }]}>Platform</Text>
                <Text style={[styles.version, { color: colors.text }]}>Android</Text>
              </View>
            </View>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <LegalLink
                label="Privacy Policy"
                url={isWebUrl(privacyPolicyUrl) ? privacyPolicyUrl : undefined}
                colors={colors}
              />
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <LegalLink
                label="Terms of Service"
                url={isWebUrl(termsOfServiceUrl) ? termsOfServiceUrl : undefined}
                colors={colors}
              />
            </View>
          </>
        )}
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
  card: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 15, marginTop: 8 },
  heading: { fontSize: 14, fontWeight: '800', marginTop: 15, marginBottom: 6 },
  body: { fontSize: 13, lineHeight: 20 },
  divider: { height: StyleSheet.hairlineWidth, marginTop: 14 },
  brandCard: { borderWidth: 1, borderRadius: 16, padding: 20, alignItems: 'center', gap: 9, marginTop: 8 },
  brandIcon: { width: 58, height: 58, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  brandTitle: { fontSize: 19, fontWeight: '900' },
  versionRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  version: { fontSize: 13, fontWeight: '800' },
  legalLink: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  legalLabel: { fontSize: 14, fontWeight: '700' },
  legalAction: { fontSize: 12, fontWeight: '700' },
});
