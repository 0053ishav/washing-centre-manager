import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { defaultVehicleIcon, getIconEmoji } from '@/constants/icons';
import CompleteWashModal, { type CompletionPaymentMethod } from '@/components/CompleteWashModal';

type Wash = {
  id: string;
  service_name: string;
  price: number | string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  created_at: string;
  vehicle_category: string | null;
  vehicle_id: string | null;
  customer_id: string | null;
  customer_name?: string | null;
  registration_number?: string | null;
};

type Payment = {
  wash_record_id: string;
  amount: number | string;
  created_at: string;
  reversed_at: string | null;
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function statusLabel(status: Wash['status']) {
  return status.replace('_', ' ');
}

export default function HomeScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const canManage = activeMembership?.role !== 'viewer';
  const [washToComplete, setWashToComplete] = useState<Wash | null>(null);

  const categoryIconsQuery = useQuery({
    queryKey: ['workspace-vehicle-category-icons', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('workspace_vehicle_categories').select('category_key, icon_key').eq('workspace_id', workspaceId!);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((item) => [item.category_key, item.icon_key])) as Record<string, string>;
    },
  });
  const categoryIcons = categoryIconsQuery.data ?? {};

  const query = useQuery({
    queryKey: ['home-dashboard', workspaceId],
    enabled: Boolean(workspaceId),
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () => {
      // Use the device's local calendar day for the centre's daily report.
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const startIso = start.toISOString();
      const endIso = end.toISOString();

      const [washResult, todayPaymentsResult] = await Promise.all([
        supabase
          .from('wash_records')
          .select('id, service_name, price, status, created_at, vehicle_category, vehicle_id, customer_id')
          .eq('workspace_id', workspaceId!)
          .gte('created_at', startIso)
          .lt('created_at', endIso)
          .order('created_at', { ascending: false }),
        supabase
          .from('payments')
          .select('wash_record_id, amount, created_at, reversed_at')
          .eq('workspace_id', workspaceId!)
          .gte('created_at', startIso)
          .lt('created_at', endIso)
          .is('reversed_at', null),
      ]);
      if (washResult.error) throw washResult.error;
      if (todayPaymentsResult.error) throw todayPaymentsResult.error;

      const washes = (washResult.data ?? []) as Wash[];
      const vehicleIds = [...new Set(washes.map((wash) => wash.vehicle_id).filter((id): id is string => Boolean(id)))];
      const vehiclesResult = vehicleIds.length
        ? await supabase.from('vehicles').select('id, registration_number, customer_id').eq('workspace_id', workspaceId!).in('id', vehicleIds)
        : { data: [], error: null };
      if (vehiclesResult.error) throw vehiclesResult.error;
      const vehicleById = new Map((vehiclesResult.data ?? []).map((vehicle) => [vehicle.id, vehicle]));
      const customerIds = [...new Set([
        ...washes.map((wash) => wash.customer_id),
        ...(vehiclesResult.data ?? []).map((vehicle) => vehicle.customer_id),
      ].filter((id): id is string => Boolean(id)))];
      const customersResult = customerIds.length
        ? await supabase.from('customers').select('id, name').eq('workspace_id', workspaceId!).in('id', customerIds)
        : { data: [], error: null };
      if (customersResult.error) throw customersResult.error;
      const customerById = new Map((customersResult.data ?? []).map((customer) => [customer.id, customer]));
      const enrichedWashes = washes.map((wash) => {
        const vehicle = wash.vehicle_id ? vehicleById.get(wash.vehicle_id) : null;
        const customerId = wash.customer_id ?? vehicle?.customer_id ?? null;
        return {
          ...wash,
          registration_number: vehicle?.registration_number ?? null,
          customer_name: customerId ? customerById.get(customerId)?.name ?? null : null,
        };
      });
      const todayWashIds = washes
        .filter((wash) => wash.status !== 'cancelled')
        .map((wash) => wash.id);
      const washPaymentsResult = todayWashIds.length
        ? await supabase
            .from('payments')
            .select('wash_record_id, amount, created_at, reversed_at')
            .eq('workspace_id', workspaceId!)
            .in('wash_record_id', todayWashIds)
            .is('reversed_at', null)
        : { data: [], error: null };
      if (washPaymentsResult.error) throw washPaymentsResult.error;

      return {
        washes: enrichedWashes,
        todayPayments: (todayPaymentsResult.data ?? []) as Payment[],
        washPayments: (washPaymentsResult.data ?? []) as Payment[],
      };
    },
  });

  const completeMutation = useMutation({
    mutationFn: async ({ washId, paid, method }: { washId: string; paid: boolean; method: CompletionPaymentMethod }) => {
      if (!workspaceId) throw new Error('No active workspace.');
      if (paid) {
        const { data: existingPayments, error: paymentsError } = await supabase
          .from('payments').select('amount').eq('workspace_id', workspaceId).eq('wash_record_id', washId).is('reversed_at', null);
        if (paymentsError) throw paymentsError;
        const wash = query.data?.washes.find((item) => item.id === washId);
        if (!wash) throw new Error('Wash record not found. Refresh and try again.');
        const paidSoFar = (existingPayments ?? []).reduce((sum, payment) => sum + Number(payment.amount), 0);
        const due = Math.max(Number(wash.price) - paidSoFar, 0);
        if (due > 0) {
          const { error: insertError } = await supabase.from('payments').insert({
            workspace_id: workspaceId, wash_record_id: washId, amount: due, payment_method: method,
          });
          if (insertError) throw insertError;
        }
      }
      const { error } = await supabase.from('wash_records').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', washId).eq('workspace_id', workspaceId).neq('status', 'cancelled');
      if (error) throw error;
    },
    onSuccess: async () => {
      setWashToComplete(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-history', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
      ]);
    },
    onError: (error) => Alert.alert('Could not complete wash', error instanceof Error ? error.message : 'Please try again.'),
  });

  const onRefresh = useCallback(() => {
    void query.refetch();
  }, [query.refetch]);

  const washes = query.data?.washes ?? [];
  const todayPayments = query.data?.todayPayments ?? [];
  const washPayments = query.data?.washPayments ?? [];
  const paymentByWash = new Map<string, number>();
  for (const payment of washPayments) {
    paymentByWash.set(
      payment.wash_record_id,
      (paymentByWash.get(payment.wash_record_id) ?? 0) + Number(payment.amount),
    );
  }

  const activeWashes = washes.filter((wash) => wash.status !== 'cancelled');
  const totalWashCount = activeWashes.length;
  const totalWashValue = activeWashes.reduce((total, wash) => total + Number(wash.price), 0);
  // Cash received today can include payments against washes from earlier dates.
  const collectedToday = todayPayments.reduce((total, payment) => total + Number(payment.amount), 0);
  // Due today is only the unpaid balance of today's non-cancelled washes.
  const dueToday = activeWashes.reduce((total, wash) => {
    return total + Math.max(Number(wash.price) - (paymentByWash.get(wash.id) ?? 0), 0);
  }, 0);

  const pendingCount = washes.filter((wash) => wash.status === 'pending').length;
  const inProgressCount = washes.filter((wash) => wash.status === 'in_progress').length;
  const completedCount = washes.filter((wash) => wash.status === 'completed').length;
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isPending}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.eyebrow, { color: colors.mutedText }]}>{activeMembership?.workspace.name ?? 'Workspace'}</Text>
            <Text style={[styles.title, { color: colors.text }]}>Dashboard</Text>
            <Text style={[styles.date, { color: colors.mutedText }]}>{todayLabel}</Text>
          </View>
        </View>

        {query.isPending ? (
          <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View>
        ) : null}
        {query.error ? (
          <View style={[styles.errorCard, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>Couldn't load today's dashboard.</Text>
            <Pressable onPress={onRefresh}><Text style={{ color: colors.primary, fontWeight: '700' }}>Try again</Text></Pressable>
          </View>
        ) : null}

        {!query.isPending && !query.error ? (
          <>
            <View style={styles.sectionHeading}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Today's summary</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/financials')}
                hitSlop={8}
              >
                <Text style={[styles.viewAll, { color: colors.primary }]}>Full financials ›</Text>
              </Pressable>
            </View>
            <View style={styles.metricsGrid}>
              <MetricCard
                label="Total washes"
                value={String(totalWashCount)}
                hint="Today's non-cancelled jobs"
                colors={colors}
              />
              <MetricCard
                label="Today's wash value"
                value={money(totalWashValue)}
                hint="Excludes cancelled jobs"
                colors={colors}
              />
              <MetricCard
                label="Collected today"
                value={money(collectedToday)}
                hint="Payments received today"
                tone="success"
                colors={colors}
              />
              <MetricCard
                label="Balance due today"
                value={money(dueToday)}
                hint="Unpaid balance on today's washes"
                tone="danger"
                colors={colors}
              />
            </View>

            <>
              <View style={styles.sectionHeading}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick actions</Text>
              </View>
              <View style={styles.quickActions}>
                {canManage ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add new wash"
                      onPress={() => router.push('/new-wash')}
                      style={[styles.quickAction, { backgroundColor: colors.primary }]}
                    >
                      <Text style={[styles.quickActionIcon, { color: colors.onPrimary }]}>＋</Text>
                      <View style={styles.quickActionText}>
                        <Text style={[styles.quickActionTitle, { color: colors.onPrimary }]}>New Wash</Text>
                        <Text style={[styles.quickActionHint, { color: colors.onPrimary }]}>Record a wash</Text>
                      </View>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add expense"
                      onPress={() => router.push({ pathname: '/financials/expenses', params: { add: '1' } })}
                      style={[styles.quickAction, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}
                    >
                      <Text style={[styles.quickActionIcon, { color: colors.primary }]}>₹</Text>
                      <View style={styles.quickActionText}>
                        <Text style={[styles.quickActionTitle, { color: colors.text }]}>Add Expense</Text>
                        <Text style={[styles.quickActionHint, { color: colors.mutedText }]}>Record money spent</Text>
                      </View>
                    </Pressable>
                  </>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="View vehicles"
                  onPress={() => router.push('/vehicles')}
                  style={[styles.quickAction, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}
                >
                  <SymbolView
                    name={{ ios: 'car.fill', android: 'directions_car', web: 'directions_car' }}
                    size={22}
                    tintColor={colors.primary}
                  />
                  <View style={styles.quickActionText}>
                    <Text style={[styles.quickActionTitle, { color: colors.text }]}>Vehicles</Text>
                    <Text style={[styles.quickActionHint, { color: colors.mutedText }]}>Saved vehicles</Text>
                  </View>
                </Pressable>
              </View>
            </>

            <View style={styles.sectionHeading}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Wash status</Text>
            </View>
            <View style={[styles.statusPanel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <StatusItem label="Pending" count={pendingCount} tone="pending" colors={colors} />
              <View style={[styles.statusDivider, { backgroundColor: colors.border }]} />
              <StatusItem label="In progress" count={inProgressCount} tone="inProgress" colors={colors} />
              <View style={[styles.statusDivider, { backgroundColor: colors.border }]} />
              <StatusItem label="Completed" count={completedCount} tone="completed" colors={colors} />
            </View>

            <View style={styles.sectionHeading}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent washes</Text>
              <Pressable onPress={() => router.push('/(tabs)/washes')}>
                <Text style={[styles.viewAll, { color: colors.primary }]}>View all</Text>
              </Pressable>
            </View>

            {!washes.length ? (
              <View style={[styles.empty, { borderColor: colors.border }]}>
                <Text style={[styles.emptyTitle, { color: colors.text }]}>No washes recorded today</Text>
                <Text style={[styles.emptyHint, { color: colors.mutedText }]}>Your new wash records will show up here.</Text>
              </View>
            ) : (
              washes.slice(0, 5).map((wash) => (
                <View key={wash.id} style={[styles.washRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open wash details for ${wash.service_name}`}
                    onPress={() => router.push({ pathname: '/wash/[id]', params: { id: wash.id } })}
                    style={styles.washCardContent}
                  >
                    <View style={[styles.vehicleIcon, { backgroundColor: colors.background, borderColor: colors.border }]}>
                      <Text style={styles.vehicleEmoji}>{getIconEmoji(categoryIcons[wash.vehicle_category ?? ''] ?? defaultVehicleIcon(wash.vehicle_category ?? ''))}</Text>
                    </View>
                    <View style={styles.washDetails}>
                      <Text numberOfLines={1} style={[styles.washName, { color: colors.text }]}>{wash.service_name}</Text>
                      <Text style={[styles.washMeta, { color: colors.mutedText }]}>
                        {wash.customer_name ? [wash.customer_name, wash.registration_number].filter(Boolean).join(' · ') : wash.registration_number || (wash.vehicle_category ?? 'Vehicle').replace('_', ' ').toUpperCase()} · {new Date(wash.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    </View>
                    <View style={styles.washAmount}>
                      <Text style={[styles.washName, { color: colors.text }]}>{money(Number(wash.price))}</Text>
                      <Text style={[styles.washMeta, { color: colors.mutedText }]}>{statusLabel(wash.status)}</Text>
                    </View>
                  </Pressable>
                  {canManage && wash.status !== 'completed' && wash.status !== 'cancelled' ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={'Mark ' + wash.service_name + ' as completed'} disabled={completeMutation.isPending} onPress={() => setWashToComplete(wash)} hitSlop={6} style={[styles.completeButton, { backgroundColor: colors.primary, opacity: completeMutation.isPending ? 0.55 : 1 }]}>
                      <Text style={[styles.completeButtonText, { color: colors.onPrimary }]}>✓</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}
          </>
        ) : null}
        <Text style={[styles.refreshHint, { color: colors.mutedText }]}>Pull down to refresh dashboard data.</Text>
      </ScrollView>
      <CompleteWashModal
        visible={Boolean(washToComplete)}
        washLabel={washToComplete?.service_name}
        loading={completeMutation.isPending}
        onClose={() => setWashToComplete(null)}
        onConfirm={(paid, method) => {
          if (washToComplete) completeMutation.mutate({ washId: washToComplete.id, paid, method });
        }}
      />
    </SafeAreaView>
  );
}

function MetricCard({ label, value, hint, tone, colors }: { label: string; value: string; hint: string; tone?: 'success' | 'danger'; colors: ReturnType<typeof useAppTheme>['colors'] }) {
  const accentColor = tone === 'success' ? '#16A34A' : tone === 'danger' ? colors.danger : colors.text;
  return (
    <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: tone ? accentColor : colors.border }]}>
      <Text style={[styles.metricLabel, { color: colors.mutedText }]}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.metricValue, { color: accentColor }]}>{value}</Text>
      <Text style={[styles.metricHint, { color: colors.mutedText }]}>{hint}</Text>
    </View>
  );
}

function StatusItem({ label, count, tone, colors }: { label: string; count: number; tone: 'pending' | 'inProgress' | 'completed'; colors: ReturnType<typeof useAppTheme>['colors'] }) {
  const statusColor = tone === 'pending' ? '#D97706' : tone === 'inProgress' ? '#2563EB' : '#16A34A';
  return (
    <View style={styles.statusItem}>
      <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
      <Text style={[styles.statusCount, { color: statusColor }]}>{count}</Text>
      <Text style={[styles.statusLabel, { color: colors.mutedText }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 12, paddingBottom: 96 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  eyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 1.2, marginBottom: 3 },
  title: { fontSize: 24, fontWeight: '800' },
  date: { fontSize: 11, marginTop: 3 },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  quickAction: { flex: 1, minWidth: 96, minHeight: 68, borderRadius: 13, paddingHorizontal: 11, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 9 },
  quickActionIcon: { fontSize: 24, fontWeight: '800' },
  quickActionText: { flex: 1, gap: 3 },
  quickActionTitle: { fontSize: 12, fontWeight: '800' },
  quickActionHint: { fontSize: 9 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 1 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  sectionHint: { fontSize: 10 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricCard: { width: '48%', flexGrow: 1, minHeight: 92, borderWidth: 1, borderRadius: 12, padding: 10, justifyContent: 'space-between', gap: 5 },
  metricLabel: { fontSize: 10, fontWeight: '600' },
  metricValue: { fontSize: 20, fontWeight: '800' },
  metricHint: { fontSize: 9 },
  statusPanel: { borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center' },
  statusItem: { flex: 1, alignItems: 'center', gap: 4 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginBottom: 1 },
  statusCount: { fontSize: 18, fontWeight: '800' },
  statusLabel: { fontSize: 9, textAlign: 'center' },
  statusDivider: { width: 1, height: 30 },
  viewAll: { fontSize: 13, fontWeight: '700' },
  washRow: { borderWidth: 1, borderRadius: 11, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 8 },
  washCardContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  vehicleIcon: { width: 34, height: 34, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  vehicleEmoji: { fontSize: 18 },
  washDetails: { flex: 1, gap: 4 },
  washName: { fontSize: 12, fontWeight: '700' },
  washMeta: { fontSize: 9, textTransform: 'capitalize' },
  washAmount: { alignItems: 'flex-end', gap: 4, maxWidth: 92 },
  completeButton: { width: 27, height: 27, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  completeButtonText: { fontSize: 17, fontWeight: '900', lineHeight: 20 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 18, gap: 7 },
  emptyTitle: { fontSize: 14, fontWeight: '700' },
  emptyHint: { fontSize: 12 },
  loading: { paddingVertical: 24 },
  errorCard: { borderWidth: 1, borderRadius: 13, padding: 15, gap: 10 },
  errorText: { fontSize: 13, fontWeight: '600' },
  refreshHint: { fontSize: 10, textAlign: 'center', marginTop: -5 },
});
