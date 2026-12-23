import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { SymbolView } from 'expo-symbols';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { defaultVehicleIcon, getIconEmoji } from '@/constants/icons';

type WashStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
type PaymentMethod = 'cash' | 'upi' | 'card' | 'other';

type Wash = {
  id: string;
  vehicle_id: string | null;
  customer_id: string | null;
  service_name: string;
  price: number | string;
  status: WashStatus;
  notes: string | null;
  created_at: string;
  completed_at: string | null;
  vehicle_category: string | null;
};

type Vehicle = {
  id: string;
  registration_number: string | null;
  vehicle_type: string | null;
  make_model: string | null;
  customer_id: string | null;
};

type Customer = { id: string; name: string; phone: string | null };
type Payment = {
  id: string;
  amount: number | string;
  payment_method: PaymentMethod;
  created_at: string;
  reference_note: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
};

const statusLabels: Record<WashStatus, string> = {
  pending: 'Pending',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const methodLabels: Record<PaymentMethod, string> = {
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  other: 'Other',
};

function money(value: number) {
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function label(value: string | null | undefined) {
  if (!value) return 'Not added';
  return value.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

export default function WashDetailsScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const canManage = activeMembership?.role !== 'viewer';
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

  const [paymentExpanded, setPaymentExpanded] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentNote, setPaymentNote] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [reversingPaymentId, setReversingPaymentId] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [editingWash, setEditingWash] = useState(false);
  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [editServiceName, setEditServiceName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editNotes, setEditNotes] = useState('');


  const query = useQuery({
    queryKey: ['wash-detail', workspaceId, id],
    enabled: Boolean(workspaceId && id),
    queryFn: async () => {
      const { data: washData, error: washError } = await supabase
        .from('wash_records')
        .select('id, vehicle_id, customer_id, service_name, price, status, notes, created_at, completed_at, vehicle_category')
        .eq('id', id)
        .eq('workspace_id', workspaceId!)
        .maybeSingle();
      if (washError) throw washError;
      if (!washData) throw new Error('This wash record could not be found.');

      let vehicle: Vehicle | null = null;
      if (washData.vehicle_id) {
        const { data, error } = await supabase
          .from('vehicles')
          .select('id, registration_number, vehicle_type, make_model, customer_id')
          .eq('id', washData.vehicle_id)
          .eq('workspace_id', workspaceId!)
          .maybeSingle();
        if (error) throw error;
        vehicle = data as Vehicle | null;
      }

      const customerId = washData.customer_id ?? vehicle?.customer_id ?? null;
      let customer: Customer | null = null;
      if (customerId) {
        const { data, error } = await supabase
          .from('customers')
          .select('id, name, phone')
          .eq('id', customerId)
          .eq('workspace_id', workspaceId!)
          .maybeSingle();
        if (error) throw error;
        customer = data as Customer | null;
      }

      const { data: paymentData, error: paymentError } = await supabase
        .from('payments')
        .select('id, amount, payment_method, created_at, reference_note, reversed_at, reversal_reason')
        .eq('wash_record_id', id)
        .eq('workspace_id', workspaceId!)
        .order('created_at', { ascending: false });
      if (paymentError) throw paymentError;

      return {
        wash: washData as Wash,
        vehicle,
        customer,
        payments: (paymentData ?? []) as Payment[],
      };
    },
  });

  const invalidateWashData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['wash-detail', workspaceId, id] }),
      queryClient.invalidateQueries({ queryKey: ['wash-history', workspaceId] }),
      queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
      queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
    ]);
  };

  const statusMutation = useMutation({
    mutationFn: async (nextStatus: WashStatus) => {
      if (!workspaceId || !id) throw new Error('Wash record is unavailable.');
      const { error } = await supabase
        .from('wash_records')
        .update({
          status: nextStatus,
          completed_at: nextStatus === 'completed' ? new Date().toISOString() : null,
        })
        .eq('id', id)
        .eq('workspace_id', workspaceId);
      if (error) throw error;
    },
    onSuccess: invalidateWashData,
    onError: (error) => Alert.alert('Could not update wash', error instanceof Error ? error.message : 'Please try again.'),
  });

  const paymentMutation = useMutation({
    mutationFn: async () => {
      const currentDetails = query.data;
      if (!workspaceId || !id || !currentDetails) throw new Error('Wash record is unavailable.');
      const amount = Number(paymentAmount);
      const currentPaidTotal = currentDetails.payments.reduce((sum, payment) => sum + (payment.reversed_at ? 0 : Number(payment.amount)), 0);
      const outstanding = Math.max(Number(currentDetails.wash.price) - currentPaidTotal, 0);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a valid payment amount.');
      if (amount > outstanding + 0.001) throw new Error('Payment cannot be greater than the outstanding balance.');

      const { error } = await supabase.from('payments').insert({
        workspace_id: workspaceId,
        wash_record_id: id,
        amount,
        payment_method: paymentMethod,
        reference_note: paymentNote.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setPaymentExpanded(false);
      setPaymentAmount('');
      setPaymentNote('');
      setPaymentError(null);
      await invalidateWashData();
    },
    onError: (error) => setPaymentError(error instanceof Error ? error.message : 'Could not record payment. Please try again.'),
  });


  const reversalMutation = useMutation({
    mutationFn: async () => {
      if (!reversingPaymentId || !reversalReason.trim()) throw new Error('Enter a reason for this reversal.');
      const { error } = await supabase.rpc('reverse_payment', {
        p_payment_id: reversingPaymentId,
        p_reason: reversalReason.trim(),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setReversingPaymentId(null);
      setReversalReason('');
      await invalidateWashData();
    },
    onError: error => Alert.alert('Could not reverse payment', error instanceof Error ? error.message : 'Please try again.'),
  });

  const details = query.data;
  const payments = details?.payments ?? [];
  const paidTotal = payments.reduce((sum, payment) => sum + (payment.reversed_at ? 0 : Number(payment.amount)), 0);
  const washPrice = details ? Number(details.wash.price) : 0;
  const outstanding = Math.max(washPrice - paidTotal, 0);
  const paidPercent = washPrice > 0 ? Math.min((paidTotal / washPrice) * 100, 100) : 0;

  const editWashMutation = useMutation({
    mutationFn: async () => {
      if (!workspaceId || !id || !details) throw new Error('Wash record is unavailable.');
      const serviceName = editServiceName.trim();
      const price = Number(editPrice);
      if (!serviceName) throw new Error('Service name cannot be empty.');
      if (!Number.isFinite(price) || price < 0) throw new Error('Enter a valid wash amount.');
      if (price + 0.001 < paidTotal) throw new Error('Wash amount cannot be lower than payments already recorded.');
      const { error } = await supabase.from('wash_records').update({
        service_name: serviceName, price, notes: editNotes.trim() || null,
      }).eq('id', id).eq('workspace_id', workspaceId);
      if (error) throw error;
    },
    onSuccess: async () => { setEditingWash(false); await invalidateWashData(); },
    onError: error => Alert.alert('Could not update wash', error instanceof Error ? error.message : 'Please try again.'),
  });


  const receiptText = () => {
    if (!details) return '';
    return [
      'WASH RECEIPT', 'Customer: ' + (details.customer?.name ?? 'Walk-in'),
      details.customer?.phone ? 'Phone: ' + details.customer.phone : null,
      'Service: ' + details.wash.service_name,
      'Vehicle: ' + (details.vehicle?.registration_number || label(details.wash.vehicle_category)),
      'Date: ' + formatDate(details.wash.created_at), 'Amount: ' + money(washPrice),
      'Paid: ' + money(paidTotal), 'Balance: ' + money(outstanding),
      'Status: ' + statusLabels[details.wash.status],
      details.wash.notes ? 'Notes: ' + details.wash.notes : null,
    ].filter(Boolean).join('\n');
  };
  const shareReceipt = () => { if (details) void Share.share({ title: 'Wash receipt', message: receiptText() }); };
  const exportWash = (format: 'txt' | 'csv') => {
    if (!details) return;
    if (format === 'txt') {
      const history = payments.length ? payments.map(p => [formatDate(p.created_at), methodLabels[p.payment_method], money(Number(p.amount)), p.reversed_at ? 'Reversed: ' + (p.reversal_reason || '') : 'Recorded'].join(' · ')).join('\n') : 'No payments recorded.';
      void Share.share({ title: 'Wash details · TXT', message: receiptText() + '\n\nPAYMENT HISTORY\n' + history });
      return;
    }
    const cell = (value: string | number | null | undefined) => '"' + String(value ?? '').replaceAll('"', '""') + '"';
    const rows: (string | number | null)[][] = [
      ['Record type','Field','Value'], ['Wash','Wash ID',details.wash.id],
      ['Wash','Customer',details.customer?.name ?? 'Walk-in'], ['Wash','Phone',details.customer?.phone ?? ''],
      ['Wash','Service',details.wash.service_name], ['Wash','Vehicle registration',details.vehicle?.registration_number ?? ''],
      ['Wash','Vehicle category',details.wash.vehicle_category], ['Wash','Date',formatDate(details.wash.created_at)],
      ['Wash','Status',statusLabels[details.wash.status]], ['Wash','Amount',washPrice],
      ['Wash','Paid',paidTotal], ['Wash','Balance',outstanding], ['Wash','Notes',details.wash.notes],
      ...payments.map(p => ['Payment',formatDate(p.created_at) + ' · ' + methodLabels[p.payment_method] + (p.reversed_at ? ' · Reversed' : ''),Number(p.amount)] as (string | number | null)[]),
    ];
    void Share.share({ title: 'Wash details · CSV', message: rows.map(row => row.map(cell).join(',')).join('\n') });
  };
  const showExportOptions = () => setExportModalVisible(true);
  const openEditWash = () => {
    if (!details) return;
    setEditServiceName(details.wash.service_name);
    setEditPrice(String(details.wash.price));
    setEditNotes(details.wash.notes ?? '');
    setEditingWash(true);
  };

  const confirmCancel = () => {
    Alert.alert('Cancel this wash?', 'This wash will remain in your history, but it will no longer count as an active job.', [
      { text: 'Keep wash', style: 'cancel' },
      { text: 'Cancel wash', style: 'destructive', onPress: () => statusMutation.mutate('cancelled') },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={(query.isRefetching || categoryIconsQuery.isRefetching) && !query.isPending} onRefresh={() => void Promise.all([query.refetch(), categoryIconsQuery.refetch()])} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/washes')}
            style={[styles.backButton, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Wash details</Text>
            {details ? <Text style={[styles.headerSubtitle, { color: colors.mutedText }]}>{formatDate(details.wash.created_at)}</Text> : null}
          </View>
          {details ? <View style={styles.headerActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Share wash receipt" onPress={shareReceipt}
              style={[styles.iconButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <SymbolView name="square.and.arrow.up" size={20} tintColor={colors.primary} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Export wash details" onPress={showExportOptions}
              style={[styles.exportButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>Export</Text>
            </Pressable>
          </View> : null}
        </View>

        {query.isPending ? <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View> : null}
        {query.error ? (
          <View style={[styles.messageCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Couldn't load this wash</Text>
            <Text style={[styles.muted, { color: colors.mutedText }]}>{query.error instanceof Error ? query.error.message : 'Please check your connection and try again.'}</Text>
            <Pressable onPress={() => void query.refetch()} style={[styles.primaryButton, { backgroundColor: colors.primary }]}>
              <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {details ? (
          <>
            <View style={[styles.statusCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.statusTop}>
                <View style={[styles.vehicleIcon, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={styles.vehicleEmoji}>{getIconEmoji(categoryIcons[details.wash.vehicle_category ?? ''] ?? defaultVehicleIcon(details.wash.vehicle_category ?? ''))}</Text>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.serviceName, { color: colors.text }]}>{details.wash.service_name}</Text>
                  <Text style={[styles.muted, { color: colors.mutedText }]}>{label(details.wash.vehicle_category)}</Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: details.wash.status === 'completed' ? colors.primary : colors.background, borderColor: colors.border }]}>
                  <Text style={{ color: details.wash.status === 'completed' ? colors.onPrimary : colors.text, fontSize: 11, fontWeight: '800' }}>{statusLabels[details.wash.status]}</Text>
                </View>
              </View>

              {details.wash.status !== 'cancelled' ? (
                <View style={styles.progressRow}>
                  {(['pending', 'in_progress', 'completed'] as const).map((step, index) => {
                    const currentIndex = details.wash.status === 'pending' ? 0 : details.wash.status === 'in_progress' ? 1 : 2;
                    const active = index <= currentIndex;
                    return (
                      <View key={step} style={styles.progressStep}>
                        <View style={[styles.progressDot, { backgroundColor: active ? colors.primary : colors.border }]} />
                        <Text style={[styles.progressLabel, { color: active ? colors.text : colors.mutedText }]}>{statusLabels[step]}</Text>
                        {index < 2 ? <View style={[styles.progressLine, { backgroundColor: index < currentIndex ? colors.primary : colors.border }]} /> : null}
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={[styles.muted, { color: colors.mutedText }]}>This wash was cancelled and is kept for your records.</Text>
              )}

              {canManage && details.wash.status === 'pending' ? (
                <View style={styles.actionRow}>
                  <Pressable disabled={statusMutation.isPending} onPress={() => statusMutation.mutate('in_progress')} style={[styles.primaryButton, { backgroundColor: colors.primary, flex: 1 }]}>
                    <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Start wash</Text>
                  </Pressable>
                  <Pressable disabled={statusMutation.isPending} onPress={() => statusMutation.mutate('completed')} style={[styles.secondaryButton, { borderColor: colors.border, flex: 1 }]}>
                    <Text style={{ color: colors.text, fontWeight: '800' }}>Complete</Text>
                  </Pressable>
                </View>
              ) : null}
              {canManage && details.wash.status === 'in_progress' ? (
                <Pressable disabled={statusMutation.isPending} onPress={() => statusMutation.mutate('completed')} style={[styles.primaryButton, { backgroundColor: colors.primary }]}>
                  <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>✓  Mark as completed</Text>
                </Pressable>
              ) : null}
              {canManage && (details.wash.status === 'pending' || details.wash.status === 'in_progress') ? (
                <Pressable disabled={statusMutation.isPending} onPress={confirmCancel} style={styles.cancelAction}>
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700' }}>Cancel this wash</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={[styles.moneyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Payment summary</Text>
              <View style={styles.moneyLine}>
                <Text style={[styles.muted, { color: colors.mutedText }]}>Wash amount</Text>
                <Text style={[styles.moneyValue, { color: colors.text }]}>{money(washPrice)}</Text>
              </View>
              <View style={styles.moneyLine}>
                <Text style={[styles.muted, { color: colors.mutedText }]}>Paid</Text>
                <Text style={[styles.moneyValue, { color: colors.text }]}>{money(paidTotal)}</Text>
              </View>
              <View style={[styles.moneyDivider, { backgroundColor: colors.border }]} />
              <View style={styles.balanceLine}>
                <View style={{ gap: 3 }}>
                  <Text style={[styles.balanceLabel, { color: colors.mutedText }]}>Outstanding balance</Text>
                  <Text style={[styles.balanceValue, { color: outstanding > 0 ? colors.danger : colors.primary }]}>{money(outstanding)}</Text>
                </View>
                <View style={[styles.paidBadge, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>{outstanding <= 0 ? 'Paid in full' : paidTotal > 0 ? 'Partially paid' : 'Unpaid'}</Text>
                </View>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: colors.background }]}>
                <View style={[styles.progressFill, { backgroundColor: colors.primary, width: `${paidPercent}%` }]} />
              </View>
              {canManage && outstanding > 0 && details.wash.status !== 'cancelled' ? (
                <Pressable
                  onPress={() => {
                    setPaymentAmount(outstanding.toFixed(2));
                    setPaymentExpanded((value) => !value);
                    setPaymentError(null);
                  }}
                  style={[styles.primaryButton, { backgroundColor: colors.primary }]}
                >
                  <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>{paymentExpanded ? 'Close payment form' : '＋  Record payment'}</Text>
                </Pressable>
              ) : null}

              {canManage && paymentExpanded ? (
                <View style={[styles.paymentForm, { borderColor: colors.border, backgroundColor: colors.background }]}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Amount received (₹)</Text>
                  <TextInput
                    value={paymentAmount}
                    onChangeText={setPaymentAmount}
                    keyboardType="decimal-pad"
                    placeholder="Enter amount"
                    placeholderTextColor={colors.mutedText}
                    style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                  />
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Payment method</Text>
                  <View style={styles.methodRow}>
                    {(['cash', 'upi', 'card', 'other'] as const).map((method) => {
                      const selected = paymentMethod === method;
                      return (
                        <Pressable key={method} onPress={() => setPaymentMethod(method)} style={[styles.methodButton, { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border }]}>
                          <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700', fontSize: 12 }}>{methodLabels[method]}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Reference / note (optional)</Text>
                  <TextInput
                    value={paymentNote}
                    onChangeText={setPaymentNote}
                    placeholder="e.g. UPI reference"
                    placeholderTextColor={colors.mutedText}
                    style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                  />
                  {paymentError ? <Text style={{ color: colors.danger, fontSize: 12 }}>{paymentError}</Text> : null}
                  <Pressable disabled={paymentMutation.isPending} onPress={() => paymentMutation.mutate()} style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: paymentMutation.isPending ? 0.6 : 1 }]}>
                    {paymentMutation.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Save payment</Text>}
                  </Pressable>
                  <Text style={[styles.muted, { color: colors.mutedText, fontSize: 10 }]}>The balance updates after the payment is confirmed by the server.</Text>
                </View>
              ) : null}
            </View>

            <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Vehicle & customer</Text>
              <InfoLine label="Vehicle category" value={label(details.wash.vehicle_category)} colors={colors} />
              <InfoLine label="Registration" value={details.vehicle?.registration_number || 'Not registered'} colors={colors} />
              <InfoLine label="Vehicle" value={details.vehicle?.make_model || details.vehicle?.vehicle_type || 'Not added'} colors={colors} />
              <InfoLine label="Customer" value={details.customer?.name || 'Walk-in / not linked'} colors={colors} />
              {details.customer?.phone ? <InfoLine label="Phone" value={details.customer.phone} colors={colors} /> : null}
            </View>

            <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Wash information</Text>
                {canManage ? <Pressable accessibilityRole="button" accessibilityLabel="Edit wash details" onPress={editingWash ? () => setEditingWash(false) : openEditWash}
                  style={[styles.iconButton, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Text style={{ color: colors.primary, fontSize: 17, fontWeight: '800' }}>{editingWash ? '×' : '✎'}</Text>
                </Pressable> : null}
              </View>
              {editingWash ? <View style={[styles.paymentForm, { borderColor: colors.border, backgroundColor: colors.background }]}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Service name</Text>
                <TextInput value={editServiceName} onChangeText={setEditServiceName} placeholder="Service name" placeholderTextColor={colors.mutedText}
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]} />
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Wash amount (₹)</Text>
                <TextInput value={editPrice} onChangeText={setEditPrice} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={colors.mutedText}
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]} />
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Notes</Text>
                <TextInput value={editNotes} onChangeText={setEditNotes} multiline textAlignVertical="top" placeholder="Optional notes" placeholderTextColor={colors.mutedText}
                  style={[styles.input, { minHeight: 84, paddingTop: 11, color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]} />
                <Text style={[styles.muted, { color: colors.mutedText }]}>Wash amount cannot be reduced below payments already recorded.</Text>
                <Pressable disabled={editWashMutation.isPending} onPress={() => editWashMutation.mutate()}
                  style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: editWashMutation.isPending ? 0.6 : 1 }]}>
                  {editWashMutation.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Save changes</Text>}
                </Pressable>
              </View> : null}
              <InfoLine label="Recorded" value={formatDate(details.wash.created_at)} colors={colors} />
              {details.wash.completed_at ? <InfoLine label="Completed" value={formatDate(details.wash.completed_at)} colors={colors} /> : null}
              <InfoLine label="Service" value={details.wash.service_name} colors={colors} />
              <InfoLine label="Status" value={statusLabels[details.wash.status]} colors={colors} />
              {details.wash.notes ? (
                <View style={{ gap: 5, paddingTop: 5 }}>
                  <Text style={[styles.fieldLabel, { color: colors.mutedText }]}>Notes</Text>
                  <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19 }}>{details.wash.notes}</Text>
                </View>
              ) : null}
            </View>

            <View style={[styles.sectionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Payment history</Text>
                <Text style={[styles.muted, { color: colors.mutedText }]}>{payments.length} {payments.length === 1 ? 'entry' : 'entries'}</Text>
              </View>
              {!payments.length ? <Text style={[styles.muted, { color: colors.mutedText }]}>No payments recorded yet.</Text> : null}
              {payments.map((payment) => (
                <View key={payment.id} style={[styles.paymentRow, { borderTopColor: colors.border }]}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.paymentMethod, { color: colors.text }]}>{methodLabels[payment.payment_method]}</Text>
                    <Text style={[styles.muted, { color: colors.mutedText }]}>{formatDate(payment.created_at)}</Text>
                    {payment.reference_note ? <Text style={[styles.muted, { color: colors.mutedText }]}>{payment.reference_note}</Text> : null}
                    {payment.reversed_at ? <Text style={{ color: colors.danger, fontSize: 11 }}>Reversed · {payment.reversal_reason || 'No reason supplied'}</Text> : null}
                    {canManage && !payment.reversed_at ? <Pressable onPress={() => { setReversingPaymentId(reversingPaymentId === payment.id ? null : payment.id); setReversalReason(''); }}>
                      <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '800' }}>{reversingPaymentId === payment.id ? 'Close reversal' : 'Reverse payment'}</Text>
                    </Pressable> : null}
                    {reversingPaymentId === payment.id ? <View style={{ gap: 6 }}>
                      <TextInput value={reversalReason} onChangeText={setReversalReason} placeholder="Reason for correction (required)"
                        placeholderTextColor={colors.mutedText} style={[styles.input,{color:colors.text,borderColor:colors.border,backgroundColor:colors.background}]} />
                      <Pressable disabled={reversalMutation.isPending || !reversalReason.trim()} onPress={() => reversalMutation.mutate()}
                        style={[styles.secondaryButton,{borderColor:colors.danger,opacity:reversalMutation.isPending?0.5:1}]}>
                        <Text style={{color:colors.danger,fontWeight:'800'}}>Confirm reversal</Text>
                      </Pressable>
                    </View> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={[styles.paymentAmount, { color: payment.reversed_at ? colors.mutedText : colors.text }]}>{money(Number(payment.amount))}</Text>
                    {payment.reversed_at ? <Text style={{ color: colors.danger, fontSize: 10, fontWeight: '700' }}>Reversed</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>

      <Modal
        visible={exportModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setExportModalVisible(false)}
      >
        <View style={styles.exportOverlay}>
          <View style={[styles.exportModal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.exportModalHeader}>
              <View style={[styles.exportModalIcon, { backgroundColor: colors.primary + '18' }]}>
                <SymbolView name="square.and.arrow.down" size={22} tintColor={colors.primary} />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close export options"
                onPress={() => setExportModalVisible(false)}
                hitSlop={10}
                style={styles.exportClose}
              >
                <Text style={{ color: colors.mutedText, fontSize: 23, lineHeight: 25 }}>×</Text>
              </Pressable>
            </View>
            <Text style={[styles.exportTitle, { color: colors.text }]}>Export wash details</Text>
            <Text style={[styles.exportSubtitle, { color: colors.mutedText }]}>Choose a format to share this wash record.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => { setExportModalVisible(false); exportWash('csv'); }}
              style={[styles.exportOption, { backgroundColor: colors.background, borderColor: colors.border }]}
            >
              <View style={[styles.exportOptionIcon, { backgroundColor: colors.primary + '18' }]}>
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '900' }}>CSV</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.exportOptionTitle, { color: colors.text }]}>Spreadsheet</Text>
                <Text style={[styles.exportOptionDescription, { color: colors.mutedText }]}>Wash details and payment history</Text>
              </View>
              <Text style={{ color: colors.mutedText, fontSize: 22 }}>›</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => { setExportModalVisible(false); exportWash('txt'); }}
              style={[styles.exportOption, { backgroundColor: colors.background, borderColor: colors.border }]}
            >
              <View style={[styles.exportOptionIcon, { backgroundColor: colors.primary + '18' }]}>
                <Text style={{ color: colors.primary, fontSize: 16, fontWeight: '900' }}>TXT</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.exportOptionTitle, { color: colors.text }]}>Text document</Text>
                <Text style={[styles.exportOptionDescription, { color: colors.mutedText }]}>Readable receipt and payment history</Text>
              </View>
              <Text style={{ color: colors.mutedText, fontSize: 22 }}>›</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setExportModalVisible(false)}
              style={[styles.exportCancel, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text, fontWeight: '800' }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function InfoLine({ label: title, value, colors }: { label: string; value: string; colors: ReturnType<typeof useAppTheme>['colors'] }) {
  return (
    <View style={styles.infoLine}>
      <Text style={[styles.muted, { color: colors.mutedText }]}>{title}</Text>
      <Text style={[styles.infoValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 18, gap: 14, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 21, fontWeight: '800' },
  headerSubtitle: { fontSize: 11, marginTop: 3 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  iconButton: { width: 40, height: 40, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  exportButton: { minHeight: 40, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  exportOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', justifyContent: 'center', alignItems: 'center', padding: 22 },
  exportModal: { width: '100%', maxWidth: 380, borderWidth: 1, borderRadius: 20, padding: 18, gap: 12 },
  exportModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  exportModalIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  exportClose: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  exportTitle: { fontSize: 19, fontWeight: '900' },
  exportSubtitle: { fontSize: 13, lineHeight: 19, marginTop: -7 },
  exportOption: { minHeight: 68, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  exportOptionIcon: { width: 42, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  exportOptionTitle: { fontSize: 14, fontWeight: '800' },
  exportOptionDescription: { fontSize: 11 },
  exportCancel: { minHeight: 44, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  loading: { paddingVertical: 45 },
  messageCard: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 10 },
  statusCard: { borderWidth: 1, borderRadius: 16, padding: 15, gap: 15 },
  statusTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  vehicleIcon: { width: 48, height: 48, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  vehicleEmoji: { fontSize: 25 },
  serviceName: { fontSize: 17, fontWeight: '800' },
  statusPill: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  progressStep: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  progressDot: { width: 9, height: 9, borderRadius: 5 },
  progressLabel: { fontSize: 9, fontWeight: '700' },
  progressLine: { flex: 1, height: 2, minWidth: 8 },
  actionRow: { flexDirection: 'row', gap: 9 },
  primaryButton: { minHeight: 46, borderRadius: 11, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  secondaryButton: { minHeight: 46, borderWidth: 1, borderRadius: 11, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  cancelAction: { minHeight: 34, alignItems: 'center', justifyContent: 'center' },
  moneyCard: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  moneyLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moneyValue: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  moneyDivider: { height: 1 },
  balanceLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { fontSize: 11, fontWeight: '600' },
  balanceValue: { fontSize: 25, fontWeight: '900', marginTop: 2 },
  paidBadge: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7 },
  progressTrack: { height: 7, borderRadius: 8, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 8 },
  paymentForm: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  fieldLabel: { fontSize: 12, fontWeight: '800' },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  methodButton: { minHeight: 38, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  sectionCard: { borderWidth: 1, borderRadius: 15, padding: 15, gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  infoLine: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  infoValue: { flex: 1, textAlign: 'right', fontSize: 13, fontWeight: '700' },
  muted: { fontSize: 12, lineHeight: 18 },
  paymentRow: { borderTopWidth: 1, paddingTop: 11, flexDirection: 'row', alignItems: 'center', gap: 10 },
  paymentMethod: { fontSize: 13, fontWeight: '800' },
  paymentAmount: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
