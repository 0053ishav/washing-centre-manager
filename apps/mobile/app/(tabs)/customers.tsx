import { useQuery } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
type Customer = { id: string; name: string; phone: string | null };
export default function CustomersScreen() {
  const supabase = useSupabase(); const { activeMembership } = useWorkspace(); const { colors } = useAppTheme(); const workspaceId = activeMembership?.workspace_id;
  const query = useQuery({ queryKey: ['customers', workspaceId], enabled: Boolean(workspaceId), queryFn: async () => {
    const { data, error } = await supabase.from('customers').select('id, name, phone').eq('workspace_id', workspaceId!).is('archived_at', null).order('name').limit(100);
    if (error) throw error; return (data ?? []) as Customer[];
  }});
  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
    <Text style={[styles.title, { color: colors.text }]}>Customers</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>Saved customer details, when you need them.</Text>
    {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
    {query.error ? <Text style={{ color: colors.danger }}>Couldn't load customers. Please try again.</Text> : null}
    {!query.isPending && !query.error && !query.data?.length ? <View style={[styles.empty, { borderColor: colors.border }]}><Text style={[styles.name, { color: colors.text }]}>No saved customers</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>You can record a wash without creating a customer profile. Save customer details only when useful.</Text></View> : null}
    {query.data?.map(c => <View key={c.id} style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}><View style={[styles.avatar, { backgroundColor: colors.muted }]}><Text style={{ color: colors.primary, fontWeight: '800', fontSize: 17 }}>{c.name.slice(0,1).toUpperCase()}</Text></View><View style={{ flex: 1 }}><Text style={[styles.name, { color: colors.text }]}>{c.name}</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>{c.phone || 'No phone number'}</Text></View></View>)}
  </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({ container: { flexGrow: 1, padding: 20, gap: 12 }, title: { fontSize: 25, fontWeight: '800' }, subtitle: { fontSize: 13, lineHeight: 19 }, empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 18, gap: 7, marginTop: 8 }, row: { borderWidth: 1, borderRadius: 13, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }, avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }, name: { fontSize: 15, fontWeight: '700' } });