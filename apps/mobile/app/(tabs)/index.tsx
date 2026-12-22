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

export default function HomeScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const query = useQuery({
    queryKey: ['home-washes', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('wash_records')
        .select('id, service_name, price, status, created_at, vehicle_category')
        .eq('workspace_id', workspaceId!).order('created_at', { ascending: false }).limit(8);
      if (error) throw error;
      return (data ?? []) as Wash[];
    },
  });
  const recentCount = query.data?.length ?? 0;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      <View>
        <Text style={[styles.eyebrow, { color: colors.mutedText }]}>TODAY AT THE CENTRE</Text>
        <Text style={[styles.title, { color: colors.text }]}>Good work starts here.</Text>
      </View>
      <View style={[styles.summary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View><Text style={[styles.meta, { color: colors.mutedText }]}>Latest wash records</Text><Text style={[styles.count, { color: colors.text }]}>{recentCount}</Text></View>
        <Text style={[styles.meta, { color: colors.mutedText }]}>Latest activity</Text>
      </View>
      <Pressable onPress={() => router.push('/new-wash')} style={[styles.primary, { backgroundColor: colors.primary }]}>
        <Text style={{ color: colors.onPrimary, fontSize: 16, fontWeight: '800' }}>＋  Record a wash</Text>
      </Pressable>
      <View style={styles.section}><Text style={[styles.sectionTitle, { color: colors.text }]}>Recent washes</Text><Pressable onPress={() => router.push('/(tabs)/washes')}><Text style={{ color: colors.primary, fontWeight: '700' }}>View all</Text></Pressable></View>
      {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
      {query.error ? <Text style={{ color: colors.danger }}>Couldn't load recent washes.</Text> : null}
      {!query.isPending && !query.error && !query.data?.length ? (
        <View style={[styles.empty, { borderColor: colors.border }]}><Text style={[styles.name, { color: colors.text }]}>No washes recorded yet</Text><Text style={[styles.meta, { color: colors.mutedText }]}>Record the first wash to start today's activity.</Text></View>
      ) : null}
      {query.data?.slice(0, 5).map(w => (
        <View key={w.id} style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.vehicleIcon, { backgroundColor: colors.background, borderColor: colors.border }]}><Text style={styles.vehicleEmoji}>{vehicleIcon(w.vehicle_category)}</Text></View>
          <View style={{ flex: 1, gap: 4 }}><Text style={[styles.name, { color: colors.text }]}>{w.service_name}</Text><Text style={[styles.meta, { color: colors.mutedText }]}>{(w.vehicle_category ?? 'Vehicle').toUpperCase()} · {new Date(w.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text></View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={[styles.name, { color: colors.text }]}>₹{Number(w.price).toFixed(0)}</Text><Text style={[styles.meta, { color: colors.mutedText }]}>{w.status.replace('_', ' ')}</Text></View>
        </View>
      ))}
    </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, gap: 18 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginBottom: 7 },
  title: { fontSize: 25, fontWeight: '800' },
  summary: { borderWidth: 1, borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  meta: { fontSize: 12 }, count: { fontSize: 34, fontWeight: '800', marginTop: 4 },
  primary: { minHeight: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '800' },
  row: { borderWidth: 1, borderRadius: 13, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  vehicleIcon: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  vehicleEmoji: { fontSize: 22 },
  name: { fontSize: 15, fontWeight: '700' },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 18, gap: 6 },
});