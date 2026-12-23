import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import FinancialsDateFilter from '@/components/FinancialsDateFilter';
import { inRange, money, rangeFromParams, useFinancialData } from '@/components/financials-data';

const methods = ['cash', 'upi', 'card', 'other'] as const;
const methodName: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', other: 'Other' };
const statusName: Record<string, string> = { completed: 'Completed', pending: 'Pending', in_progress: 'In progress', cancelled: 'Cancelled' };

type CountItem = { label: string; count: number };

function formatCategoryLabel(value: string) {
  return value
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, character => character.toUpperCase());
}

function countBy(values: (string | null | undefined)[], fallback: string): CountItem[] {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const label = raw?.trim() ? formatCategoryLabel(raw) : fallback;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

export default function FinancialOverviewScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ start?: string; end?: string }>();
  const initial = rangeFromParams(params.start, params.end);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const supabase = useSupabase();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const query = useFinancialData(supabase, activeMembership?.workspace_id);

  const metrics = useMemo(() => {
    const allWashes = query.data?.washes ?? [];
    const completed = allWashes.filter(w => w.status === 'completed' && inRange(w.completed_at, start, end));
    // Completed work is grouped by completion date; other statuses are grouped by creation date.
    const activity = allWashes.filter(w => w.status === 'completed'
      ? inRange(w.completed_at, start, end)
      : inRange(w.created_at, start, end));
    const payments = (query.data?.payments ?? []).filter(p => inRange(p.paid_at, start, end) && !p.reversed_at);
    const revenue = completed.reduce((sum, wash) => sum + Number(wash.price), 0);
    const expenses = (query.data?.expenses ?? []).filter(expense => inRange(expense.spent_at, start, end));
    const expenseTotal = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
    const collected = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const split = methods.map(method => ({
      label: methodName[method],
      amount: payments.filter(p => p.payment_method === method).reduce((sum, p) => sum + Number(p.amount), 0),
    }));
    const totalDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));
    const bucketCount = Math.min(7, totalDays);
    const days = Array.from({ length: bucketCount }, (_, i) => {
      const offset = Math.floor(i * totalDays / bucketCount);
      const nextOffset = Math.floor((i + 1) * totalDays / bucketCount);
      const dayStart = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
      const dayEnd = new Date(start.getFullYear(), start.getMonth(), start.getDate() + nextOffset);
      const amount = completed.filter(w => inRange(w.completed_at, dayStart, dayEnd)).reduce((sum, w) => sum + Number(w.price), 0);
      const collectedAmount = payments.filter(p => inRange(p.paid_at, dayStart, dayEnd)).reduce((sum, p) => sum + Number(p.amount), 0);
      return { label: dayStart.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), amount, collected: collectedAmount };
    });
    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekdayCounts = weekdayNames.map((label, weekday) => ({
      label,
      count: completed.filter(w => new Date(w.completed_at!).getDay() === weekday).length,
    }));
    const busiestDays = [...weekdayCounts].sort((a, b) => b.count - a.count);
    const statuses = (['completed', 'pending', 'in_progress', 'cancelled'] as const)
      .map(status => ({ label: statusName[status], count: activity.filter(w => w.status === status).length }));
    return {
      completed, activity, revenue, collected, split, days, busiestDays, expenseTotal, expenseCount: expenses.length, profit: revenue - expenseTotal,
      average: completed.length ? revenue / completed.length : 0,
      vehicles: countBy(completed.map(w => w.vehicle_category), 'Unspecified vehicle'),
      services: countBy(completed.map(w => w.service_name), 'Unspecified service'),
      statuses,
    };
  }, [query.data, start, end]);

  const maxRevenue = Math.max(...metrics.days.map(day => day.amount), 1);
  const maxCollected = Math.max(...metrics.days.map(day => day.collected), 1);
  const maxBusy = Math.max(...metrics.busiestDays.map(day => day.count), 1);
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={() => void query.refetch()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.canGoBack() ? router.back() : router.replace('/financials')} style={[styles.back, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={{ color: colors.text, fontSize: 26 }}>‹</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>Overview</Text>
            <Text style={[styles.sub, { color: colors.mutedText }]}>Business performance</Text>
          </View>
        </View>
        <FinancialsDateFilter start={start} end={end} onChange={(s, e) => { setStart(s); setEnd(e); }} />
        {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        {query.error ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.danger, fontWeight: '700' }}>Couldn't load overview data.</Text>
            <Pressable onPress={() => void query.refetch()}><Text style={{ color: colors.primary, fontWeight: '800' }}>Try again</Text></Pressable>
          </View>
        ) : null}
        {query.data ? <>
          <View style={styles.metrics}>
            <Metric label="Completed washes" value={String(metrics.completed.length)} colors={colors} />
            <Metric label="Average per wash" value={money(metrics.average)} colors={colors} />
            <Metric label="Wash revenue" value={money(metrics.revenue)} colors={colors} />
            <Metric label="Collected" value={money(metrics.collected)} colors={colors} />
            <Metric label="Expenses" value={money(metrics.expenseTotal)} colors={colors} />
            <Metric label="Estimated profit" value={metrics.expenseCount ? money(metrics.profit) : "Not recorded"} colors={colors} />
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Revenue vs collections</Text>
            <Text style={[styles.sub, { color: colors.mutedText }]}>Wash value by completion date · money received by payment date</Text>
            <View style={styles.legend}>
              <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: colors.primary }]} /><Text style={[styles.legendText, { color: colors.mutedText }]}>Revenue</Text></View>
              <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#16A36A' }]} /><Text style={[styles.legendText, { color: colors.mutedText }]}>Collected</Text></View>
            </View>
            <View style={styles.chart}>
              {metrics.days.map((day, index) => <View key={index} style={styles.barCol}>
                <View style={styles.dualBars}>
                  <View style={[styles.barTrack, { backgroundColor: colors.background }]}>
                    <View style={[styles.bar, { height: `${Math.max(day.amount / maxRevenue * 100, day.amount ? 5 : 0)}%`, backgroundColor: colors.primary }]} />
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: colors.background }]}>
                    <View style={[styles.bar, { height: `${Math.max(day.collected / maxCollected * 100, day.collected ? 5 : 0)}%`, backgroundColor: '#16A36A' }]} />
                  </View>
                </View>
                <Text style={[styles.day, { color: colors.mutedText }]}>{day.label}</Text>
              </View>)}
            </View>
            <View style={styles.chartTotals}>
              <Text style={[styles.chartTotal, { color: colors.text }]}>Revenue {money(metrics.revenue)}</Text>
              <Text style={[styles.chartTotal, { color: '#16A36A' }]}>Collected {money(metrics.collected)}</Text>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Busiest days</Text>
            <Text style={[styles.sub, { color: colors.mutedText }]}>Completed washes by day of week · selected period</Text>
            {metrics.busiestDays.map(day => <View key={day.label} style={styles.busyRow}>
              <Text style={[styles.busyLabel, { color: colors.text }]}>{day.label}</Text>
              <View style={[styles.busyTrack, { backgroundColor: colors.background }]}>
                <View style={[styles.busyBar, { width: `${day.count / maxBusy * 100}%`, backgroundColor: colors.primary }]} />
              </View>
              <Text style={[styles.busyCount, { color: colors.mutedText }]}>{day.count}</Text>
            </View>)}
            {!metrics.completed.length ? <Text style={[styles.empty, { color: colors.mutedText }]}>No completed washes in this period.</Text> : null}
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHeading}>
              <Text style={[styles.heading, { color: colors.text }]}>What did we wash?</Text>
              <Text style={[styles.sub, { color: colors.mutedText }]}>Completed washes</Text>
            </View>
            <Text style={[styles.subheading, { color: colors.mutedText }]}>By vehicle</Text>
            <Breakdown items={metrics.vehicles} colors={colors} />
            <View style={[styles.separator, { backgroundColor: colors.border }]} />
            <Text style={[styles.subheading, { color: colors.mutedText }]}>By service</Text>
            <Breakdown items={metrics.services} colors={colors} />
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Collections by payment method</Text>
            {metrics.split.map((item, index) => <View key={item.label} style={[styles.methodRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
              <Text style={[styles.method, { color: colors.text }]}>{item.label}</Text>
              <Text style={[styles.amount, { color: colors.text }]}>{money(item.amount)}</Text>
            </View>)}
          </View>

          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Wash status</Text>
            <Text style={[styles.sub, { color: colors.mutedText }]}>Completed washes use completion date; other statuses use creation date.</Text>
            <View style={styles.statusGrid}>
              {metrics.statuses.map(item => <View key={item.label} style={[styles.statusItem, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={[styles.statusCount, { color: colors.text }]}>{item.count}</Text>
                <Text style={[styles.statusLabel, { color: colors.mutedText }]}>{item.label}</Text>
              </View>)}
            </View>
          </View>
        </> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Metric({ label, value, colors }: { label: string; value: string; colors: ReturnType<typeof useAppTheme>['colors'] }) {
  return <View style={[styles.metric, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    <Text style={[styles.sub, { color: colors.mutedText }]}>{label}</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.value, { color: colors.text }]}>{value}</Text>
  </View>;
}

function Breakdown({ items, colors }: { items: CountItem[]; colors: ReturnType<typeof useAppTheme>['colors'] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (!total) return <Text style={[styles.empty, { color: colors.mutedText }]}>No completed washes in this period.</Text>;
  return <View style={styles.breakdown}>
    {items.map(item => {
      const percent = item.count / total * 100;
      return <View key={item.label} style={styles.breakdownItem}>
        <View style={styles.breakdownTop}>
          <Text numberOfLines={1} style={[styles.breakdownLabel, { color: colors.text }]}>{item.label}</Text>
          <Text style={[styles.breakdownCount, { color: colors.mutedText }]}>{item.count} · {Math.round(percent)}%</Text>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: colors.background }]}>
          <View style={[styles.progress, { width: `${percent}%`, backgroundColor: colors.primary }]} />
        </View>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  container: { padding: 18, gap: 14, paddingBottom: 35 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 21, fontWeight: '800' },
  sub: { fontSize: 11 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { width: '48%', flexGrow: 1, borderWidth: 1, borderRadius: 13, padding: 11, gap: 7 },
  value: { fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
  card: { borderWidth: 1, borderRadius: 15, padding: 14, gap: 12 },
  cardHeading: { gap: 3 },
  heading: { fontSize: 15, fontWeight: '800' },
  subheading: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  legend: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 10, fontWeight: '600' },
  chart: { height: 145, flexDirection: 'row', alignItems: 'flex-end', gap: 7 },
  barCol: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  dualBars: { height: 105, width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 3 },
  barTrack: { height: '100%', flex: 1, maxWidth: 18, borderRadius: 5, justifyContent: 'flex-end', overflow: 'hidden' },
  bar: { width: '100%', borderRadius: 5 },
  day: { fontSize: 9 },
  chartTotals: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  chartTotal: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  busyLabel: { width: 30, fontSize: 11, fontWeight: '700' },
  busyTrack: { flex: 1, height: 8, borderRadius: 8, overflow: 'hidden' },
  busyBar: { height: 8, borderRadius: 8 },
  busyCount: { width: 22, textAlign: 'right', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  breakdown: { gap: 12 },
  breakdownItem: { gap: 6 },
  breakdownTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  breakdownLabel: { flex: 1, fontSize: 12, fontWeight: '600' },
  breakdownCount: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressTrack: { height: 7, borderRadius: 10, overflow: 'hidden' },
  progress: { height: 7, borderRadius: 10 },
  separator: { height: StyleSheet.hairlineWidth, marginVertical: 2 },
  empty: { fontSize: 12, paddingVertical: 5 },
  methodRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  method: { fontSize: 12, fontWeight: '600' },
  amount: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statusGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusItem: { width: '48%', flexGrow: 1, borderWidth: 1, borderRadius: 11, padding: 11, gap: 4 },
  statusCount: { fontSize: 19, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statusLabel: { fontSize: 11, fontWeight: '600' },
});
