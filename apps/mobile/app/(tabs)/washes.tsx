import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
type Wash = { id: string; service_name: string; price: number; status: string; created_at: string; vehicle_category: string | null };
function vehicleIcon(category: string | null | undefined) {
  const icons: Record<string, string> = {
    car: '🚗',
    bike: '🏍️',
    truck: '🚚',
    tractor: '🚜',
    auto: '🛺',
    auto_rickshaw: '🛺',
    other: '🚙',
  };
  return icons[category ?? ''] ?? '🚘';
}

export default function WashesScreen() {
  const router = useRouter(); const supabase = useSupabase(); const { activeMembership } = useWorkspace(); const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const query = useQuery({ queryKey: ['wash-history', workspaceId], enabled: Boolean(workspaceId), queryFn: async () => {
    const { data, error } = await supabase.from('wash_records').select('id, service_name, price, status, created_at, vehicle_category').eq('workspace_id', workspaceId!).order('created_at', { ascending: false }).limit(100);
    if (error) throw error; return (data ?? []) as Wash[];
  }});
  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
    <View style={styles.heading}><View><Text style={[styles.title, { color: colors.text }]}>Wash history</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>Recent activity from this workspace.</Text></View>
      <Pressable onPress={() => router.push('/new-wash')} style={[styles.button, { backgroundColor: colors.primary }]}><Text style={{ color: colors.onPrimary, fontWeight: '800' }}>＋ New</Text></Pressable></View>
    {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
    {query.error ? <Text style={{ color: colors.danger }}>Couldn't load washes. Please try again.</Text> : null}
    {!query.isPending && !query.error && !query.data?.length ? <View style={[styles.empty, { borderColor: colors.border }]}><Text style={[styles.name, { color: colors.text }]}>No washes yet</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>Your recorded washes will appear here.</Text></View> : null}
    {query.data?.map(w => <View key={w.id} style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={[styles.vehicleIcon, { backgroundColor: colors.background, borderColor: colors.border }]}><Text style={styles.vehicleEmoji}>{vehicleIcon(w.vehicle_category)}</Text></View>
      <View style={{ flex: 1, gap: 4 }}><Text style={[styles.name, { color: colors.text }]}>{w.service_name}</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>{(w.vehicle_category ?? 'Vehicle').toUpperCase()} · {new Date(w.created_at).toLocaleString()}</Text></View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={[styles.name, { color: colors.text }]}>₹{Number(w.price).toFixed(0)}</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>{w.status.replace('_', ' ')}</Text></View>
    </View>)}
  </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({ container: { flexGrow: 1, padding: 20, gap: 12 }, heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }, title: { fontSize: 25, fontWeight: '800' }, subtitle: { fontSize: 12, lineHeight: 18, marginTop: 4 }, button: { borderRadius: 11, paddingHorizontal: 14, paddingVertical: 11 }, row: { borderWidth: 1, borderRadius: 13, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }, vehicleIcon: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, vehicleEmoji: { fontSize: 22 }, name: { fontSize: 15, fontWeight: '700' }, empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 18, gap: 4 } });