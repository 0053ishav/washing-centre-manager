import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

type Wash = { id: string; price: number | string; status: string };
type Payment = { wash_record_id: string; amount: number | string; payment_method: string | null; created_at: string };

function money(value: number) {
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export default function FinancialsScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  const query = useQuery({
    queryKey: ['workspace-financials', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const [washResult, paymentResult] = await Promise.all([
        supabase.from('wash_records').select('id, price, status').eq('workspace_id', workspaceId!),
        supabase.from('payments').select('wash_record_id, amount, payment_method, created_at').eq('workspace_id', workspaceId!).is('reversed_at', null),
      ]);
      if (washResult.error) throw washResult.error;
      if (paymentResult.error) throw paymentResult.error;
      return {
        washes: (washResult.data ?? []) as Wash[],
        payments: (paymentResult.data ?? []) as Payment[],
      };
    },
  });

  const refresh = useCallback(() => { void query.refetch(); }, [query.refetch]);
  const washes = query.data?.washes ?? [];
  const payments = query.data?.payments ?? [];
  const activeWashes = washes.filter((wash) => wash.status !== 'cancelled');
  const paymentByWash = new Map<string, number>();
  const methodTotals = new Map<string, number>();
  for (const payment of payments) {
    paymentByWash.set(payment.wash_record_id, (paymentByWash.get(payment.wash_record_id) ?? 0) + Number(payment.amount));
    const method = (payment.payment_method ?? 'Other').replace('_', ' ');
    methodTotals.set(method, (methodTotals.get(method) ?? 0) + Number(payment.amount));
  }
  const washValue = activeWashes.reduce((sum, wash) => sum + Number(wash.price), 0);
  const collected = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const due = activeWashes.reduce((sum, wash) => sum + Math.max(Number(wash.price) - (paymentByWash.get(wash.id) ?? 0), 0), 0);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}
            style={[styles.backButton, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>Financials</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>All-time workspace overview</Text>
          </View>
        </View>

        {query.isPending ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}
        {query.error ? <Text style={{ color: colors.danger }}>Couldn't load financial data. Pull down to retry.</Text> : null}
        {!query.isPending && !query.error ? (
          <>
            <View style={[styles.hero, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.heroLabel, { color: colors.mutedText }]}>Outstanding balance</Text>
              <Text style={[styles.heroValue, { color: colors.danger }]}>{money(due)}</Text>
              <Text style={[styles.caption, { color: colors.mutedText }]}>Unpaid amount across all non-cancelled washes</Text>
            </View>

            <View style={styles.grid}>
              <SummaryCard label="Total wash value" value={money(washValue)} hint={`${activeWashes.length} non-cancelled washes`} colors={colors} />
              <SummaryCard label="Total collected" value={money(collected)} hint="All active payments" tone="success" colors={colors} />
            </View>

            <Text style={[styles.sectionTitle, { color: colors.text }]}>Collections by payment method</Text>
            <View style={[styles.list, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {methodTotals.size ? Array.from(methodTotals.entries()).sort((a, b) => b[1] - a[1]).map(([method, amount], index) => (
                <View key={method} style={[styles.methodRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                  <Text style={[styles.methodName, { color: colors.text }]}>{method.charAt(0).toUpperCase() + method.slice(1)}</Text>
                  <Text style={[styles.methodAmount, { color: colors.text }]}>{money(amount)}</Text>
                </View>
              )) : <Text style={[styles.empty, { color: colors.mutedText }]}>No payments recorded yet.</Text>}
            </View>
            <Text style={[styles.note, { color: colors.mutedText }]}>Cancelled washes and reversed payments are excluded. Pull down to refresh.</Text>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryCard({ label, value, hint, tone, colors }: { label: string; value: string; hint: string; tone?: 'success'; colors: ReturnType<typeof useAppTheme>['colors'] }) {
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.cardLabel, { color: colors.mutedText }]}>{label}</Text>
      <Text style={[styles.cardValue, { color: tone === 'success' ? '#16A34A' : colors.text }]}>{value}</Text>
      <Text style={[styles.caption, { color: colors.mutedText }]}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 18, gap: 14, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  title: { fontSize: 21, fontWeight: '800' },
  subtitle: { fontSize: 11, marginTop: 3 },
  hero: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 7 },
  heroLabel: { fontSize: 12, fontWeight: '700' },
  heroValue: { fontSize: 29, fontWeight: '900', fontVariant: ['tabular-nums'] },
  caption: { fontSize: 11, lineHeight: 16 },
  grid: { flexDirection: 'row', gap: 10 },
  card: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 15, padding: 13, gap: 7 },
  cardLabel: { fontSize: 11, fontWeight: '700' },
  cardValue: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  list: { borderWidth: 1, borderRadius: 15, overflow: 'hidden' },
  methodRow: { minHeight: 45, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  methodName: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  methodAmount: { fontSize: 12, fontWeight: '800' },
  empty: { padding: 14, fontSize: 12 },
  note: { fontSize: 10, lineHeight: 15 },
});
