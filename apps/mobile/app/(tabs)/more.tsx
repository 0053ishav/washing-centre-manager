import { useClerk } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
export default function MoreScreen() {
  const router = useRouter(); const { signOut } = useClerk(); const { activeMembership } = useWorkspace(); const { colors } = useAppTheme();
  const items = [
    ...(activeMembership?.role === 'owner'
      ? [{ title: 'Wash services', description: 'Create and manage service prices', route: '/services' as const }]
      : []),
    { title: 'Workspace', description: activeMembership?.workspace.name ?? 'Manage your workspace', route: '/(tabs)/workspace' as const },
    { title: 'Appearance', description: 'System, light and dark theme', route: '/(tabs)/settings' as const },
  ];
  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}><View style={[styles.container, { backgroundColor: colors.background }]}><Text style={[styles.title, { color: colors.text }]}>More</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>Occasional workspace and app options.</Text>
    <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>{items.map((item, i) => <Pressable key={item.title} onPress={() => router.push(item.route)} style={[styles.item, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}><View style={{ flex: 1, gap: 4 }}><Text style={[styles.itemTitle, { color: colors.text }]}>{item.title}</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>{item.description}</Text></View><Text style={{ color: colors.mutedText, fontSize: 25 }}>›</Text></Pressable>)}</View>
    <Pressable onPress={() => void signOut()} style={[styles.signOut, { borderColor: colors.border }]}><Text style={{ color: colors.text, fontWeight: '700' }}>Sign out</Text></Pressable>
  </View></SafeAreaView>;
}
const styles = StyleSheet.create({ container: { flex: 1, padding: 20, gap: 12 }, title: { fontSize: 25, fontWeight: '800' }, subtitle: { fontSize: 13, lineHeight: 19 }, group: { borderWidth: 1, borderRadius: 14, overflow: 'hidden', marginTop: 8 }, item: { minHeight: 72, paddingHorizontal: 16, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', gap: 12 }, itemTitle: { fontSize: 15, fontWeight: '700' }, signOut: { minHeight: 48, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 12 } });