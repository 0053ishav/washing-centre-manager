import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@clerk/expo';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import FinancialsDateFilter from '@/components/FinancialsDateFilter';
import { expenseCategories, inRange, money, rangeFromParams, useFinancialData, type ExpenseCategory, type FinancialExpense } from '@/components/financials-data';

function localDate(value = new Date()) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function categoryLabel(value: string) {
  return expenseCategories.find(item => item.value === value)?.label ?? 'Other';
}
function expenseDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ExpensesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ start?: string; end?: string; add?: string }>();
  const initial = rangeFromParams(params.start, params.end);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<FinancialExpense | null>(null);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('cleaning_supplies');
  const [date, setDate] = useState(localDate());
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    destructive?: boolean;
    onConfirm?: () => Promise<void>;
  } | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const supabase = useSupabase();
  const { userId } = useAuth();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const workspaceId = activeMembership?.workspace_id;
  const canManage = activeMembership?.role !== 'viewer';
  const query = useFinancialData(supabase, workspaceId);

  const expenses = useMemo(
    () => (query.data?.expenses ?? []).filter(item => inRange(item.spent_at, start, end)),
    [query.data, start, end],
  );
  const total = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const categoryTotals = useMemo(() => expenseCategories.map(item => ({
    ...item,
    total: expenses.filter(expense => expense.category === item.value).reduce((sum, expense) => sum + Number(expense.amount), 0),
  })).filter(item => item.total > 0).sort((a, b) => b.total - a.total), [expenses]);

  function openNew() {
    setEditing(null);
    setAmount('');
    setCategory('cleaning_supplies');
    setDate(localDate());
    setDescription('');
    setModalVisible(true);
  }
  useEffect(() => {
    if (params.add === '1' && canManage) {
      setEditing(null);
      setAmount('');
      setCategory('cleaning_supplies');
      setDate(localDate());
      setDescription('');
      setModalVisible(true);
      router.setParams({ add: undefined });
    }
  }, [canManage, params.add, router]);

  function openEdit(item: FinancialExpense) {
    setEditing(item);
    setAmount(String(item.amount));
    setCategory(item.category);
    setDate(localDate(new Date(item.spent_at)));
    setDescription(item.description ?? '');
    setModalVisible(true);
  }
  async function saveExpense() {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setDialog({ title: 'Enter a valid amount', message: 'Expense amount must be greater than zero.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T12:00:00`).getTime())) {
      setDialog({ title: 'Check the date', message: 'Use the YYYY-MM-DD format.' });
      return;
    }
    if (!workspaceId || !userId) {
      setDialog({ title: 'Unable to save', message: 'Your workspace or account is not ready. Try again.' });
      return;
    }
    setSaving(true);
    const payload = {
      category,
      amount: Math.round(numericAmount * 100) / 100,
      spent_at: new Date(`${date}T12:00:00`).toISOString(),
      description: description.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const result = editing
      ? await supabase.from('expenses').update(payload).eq('id', editing.id).eq('workspace_id', workspaceId)
      : await supabase.from('expenses').insert({ ...payload, workspace_id: workspaceId, created_by: userId });
    setSaving(false);
    if (result.error) {
      setDialog({ title: 'Could not save expense', message: result.error.message });
      return;
    }
    setModalVisible(false);
    await queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] });
  }
  function confirmDelete(item: FinancialExpense) {
    setDialog({
      title: 'Delete expense?',
      message: `${categoryLabel(item.category)} · ${money(Number(item.amount))} will be removed from your expense records.`,
      confirmLabel: 'Delete expense',
      destructive: true,
      onConfirm: async () => {
        if (!workspaceId) return;
        const { error } = await supabase.from('expenses').delete().eq('id', item.id).eq('workspace_id', workspaceId);
        if (error) {
          setDialog({ title: 'Could not delete expense', message: error.message });
          return;
        }
        setDialog(null);
        await queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] });
      },
    });
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={() => void query.refetch()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.canGoBack() ? router.back() : router.replace('/financials')} style={[styles.back, { borderColor: colors.border, backgroundColor: colors.surface }]}><Text style={{ color: colors.text, fontSize: 26 }}>‹</Text></Pressable>
          <View style={{ flex: 1, gap: 2 }}><Text style={[styles.title, { color: colors.text }]}>Expenses</Text><Text style={[styles.sub, { color: colors.mutedText }]}>Track money spent by the washing centre</Text></View>
          {canManage ? <Pressable accessibilityRole="button" onPress={openNew} style={[styles.addButton, { backgroundColor: colors.primary }]}><Text style={styles.addButtonText}>＋ Add</Text></Pressable> : null}
        </View>
        <FinancialsDateFilter start={start} end={end} onChange={(s, e) => { setStart(s); setEnd(e); }} />
        {query.isPending ? <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} /> : null}
        {query.error ? <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={{ color: colors.danger, fontWeight: '700' }}>Couldn't load expenses.</Text><Pressable onPress={() => void query.refetch()}><Text style={{ color: colors.primary, fontWeight: '800' }}>Try again</Text></Pressable></View> : null}
        {query.data ? <>
          <View style={[styles.totalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.sub, { color: colors.mutedText }]}>Total expenses · selected period</Text>
            <Text style={[styles.totalValue, { color: colors.text }]}>{money(total)}</Text>
            <Text style={[styles.sub, { color: colors.mutedText }]}>{expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}</Text>
          </View>
          {categoryTotals.length ? <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.section, { color: colors.text }]}>By category</Text>
            {categoryTotals.map(item => <View key={item.value} style={styles.categoryRow}><Text style={[styles.rowTitle, { color: colors.text }]}>{item.label}</Text><Text style={[styles.rowAmount, { color: colors.text }]}>{money(item.total)}</Text></View>)}
          </View> : null}
          <Text style={[styles.section, { color: colors.text }]}>Expense history</Text>
          {!expenses.length ? <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.emptyTitle, { color: colors.text }]}>No expenses recorded</Text><Text style={[styles.sub, { color: colors.mutedText }]}>Add electricity, water, supplies, wages and other business costs here.</Text>{canManage ? <Pressable onPress={openNew} style={[styles.emptyAction, { backgroundColor: colors.primary }]}><Text style={styles.addButtonText}>＋ Add first expense</Text></Pressable> : null}</View> : null}
          {expenses.map(item => <View key={item.id} style={[styles.expenseRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Pressable onPress={canManage ? () => openEdit(item) : undefined} style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{categoryLabel(item.category)}</Text>
              <Text style={[styles.sub, { color: colors.mutedText }]}>{expenseDate(item.spent_at)}</Text>
              {item.description ? <Text style={[styles.note, { color: colors.mutedText }]}>{item.description}</Text> : null}
            </Pressable>
            <View style={{ alignItems: 'flex-end', gap: 7 }}>
              <Text style={[styles.rowAmount, { color: colors.text }]}>{money(Number(item.amount))}</Text>
              {canManage ? <View style={styles.actions}><Pressable accessibilityRole="button" onPress={() => openEdit(item)}><Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>Edit</Text></Pressable><Pressable accessibilityRole="button" onPress={() => confirmDelete(item)}><Text style={{ color: colors.danger, fontSize: 11, fontWeight: '800' }}>Delete</Text></Pressable></View> : null}
            </View>
          </View>)}
        </> : null}
      </ScrollView>
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => { if (!saving) setModalVisible(false); }}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <Pressable accessibilityLabel="Dismiss keyboard" accessible={false} onPress={Keyboard.dismiss} style={StyleSheet.absoluteFill} />
          <View style={[styles.modal, { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 18) }]}>
            <View style={styles.modalHeader}><Text style={[styles.modalTitle, { color: colors.text }]}>{editing ? 'Edit expense' : 'Add expense'}</Text><Pressable disabled={saving} onPress={() => setModalVisible(false)}><Text style={{ color: colors.mutedText, fontSize: 25 }}>×</Text></Pressable></View>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 13 }}>
              <View style={styles.field}><Text style={[styles.label, { color: colors.text }]}>Amount (₹)</Text><TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.mutedText} style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} /></View>
              <View style={styles.field}><Text style={[styles.label, { color: colors.text }]}>Category</Text><View style={styles.chips}>{expenseCategories.map(item => <Pressable key={item.value} onPress={() => setCategory(item.value)} style={[styles.chip, { borderColor: category === item.value ? colors.primary : colors.border, backgroundColor: category === item.value ? colors.primary + '18' : colors.background }]}><Text style={{ color: category === item.value ? colors.primary : colors.text, fontSize: 11, fontWeight: '700' }}>{item.label}</Text></Pressable>)}</View></View>
              <View style={styles.field}><Text style={[styles.label, { color: colors.text }]}>Expense date</Text><TextInput value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={colors.mutedText} autoCapitalize="none" style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} /></View>
              <View style={styles.field}><Text style={[styles.label, { color: colors.text }]}>Note (optional)</Text><TextInput value={description} onChangeText={setDescription} placeholder="What was this expense for?" placeholderTextColor={colors.mutedText} multiline maxLength={240} style={[styles.input, styles.noteInput, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} /></View>
            </ScrollView>
            <Pressable disabled={saving} onPress={() => void saveExpense()} style={[styles.saveButton, { backgroundColor: colors.primary, opacity: saving ? 0.65 : 1 }]}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addButtonText}>{editing ? 'Save changes' : 'Save expense'}</Text>}</Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        visible={Boolean(dialog)}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!dialogBusy) setDialog(null); }}
      >
        <View style={styles.dialogBackdrop}>
          <View style={[styles.dialogCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.dialogIcon, { backgroundColor: dialog?.destructive ? colors.danger + '18' : colors.primary + '18' }]}>
              <Text style={{ color: dialog?.destructive ? colors.danger : colors.primary, fontSize: 24, fontWeight: '800' }}>
                {dialog?.destructive ? '!' : 'i'}
              </Text>
            </View>
            <Text style={[styles.dialogTitle, { color: colors.text }]}>{dialog?.title}</Text>
            <Text style={[styles.dialogMessage, { color: colors.mutedText }]}>{dialog?.message}</Text>
            <View style={styles.dialogActions}>
              {dialog?.onConfirm ? (
                <Pressable
                  disabled={dialogBusy}
                  onPress={() => setDialog(null)}
                  style={[styles.dialogButton, { backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }]}
                >
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>Cancel</Text>
                </Pressable>
              ) : null}
              <Pressable
                disabled={dialogBusy}
                onPress={() => {
                  if (!dialog?.onConfirm) {
                    setDialog(null);
                    return;
                  }
                  setDialogBusy(true);
                  void dialog.onConfirm()
                    .catch((error) => setDialog({ title: 'Something went wrong', message: error instanceof Error ? error.message : 'Please try again.' }))
                    .finally(() => setDialogBusy(false));
                }}
                style={[styles.dialogButton, { backgroundColor: dialog?.destructive ? colors.danger : colors.primary, opacity: dialogBusy ? 0.7 : 1 }]}
              >
                {dialogBusy
                  ? <ActivityIndicator color="#FFFFFF" />
                  : <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>{dialog?.confirmLabel ?? 'Okay'}</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 13, paddingBottom: 38 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  back: { width: 40, height: 40, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800' }, sub: { fontSize: 11, lineHeight: 16 },
  addButton: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 11 }, addButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  totalCard: { borderWidth: 1, borderRadius: 12, padding: 15, gap: 5 }, totalValue: { fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 10 }, section: { fontSize: 15, fontWeight: '800', marginTop: 2 },
  categoryRow: { minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, rowTitle: { fontSize: 12, fontWeight: '700' }, rowAmount: { fontSize: 13, fontWeight: '900', fontVariant: ['tabular-nums'] },
  expenseRow: { borderWidth: 1, borderRadius: 11, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10 }, note: { fontSize: 11, lineHeight: 15 }, actions: { flexDirection: 'row', gap: 12 },
  emptyCard: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 9 }, emptyTitle: { fontSize: 14, fontWeight: '800' }, emptyAction: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }, modal: { maxHeight: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 16, gap: 15 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, modalTitle: { fontSize: 18, fontWeight: '900' }, field: { gap: 7 }, label: { fontSize: 12, fontWeight: '800' },
  dialogBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialogCard: { width: '100%', maxWidth: 360, borderWidth: 1, borderRadius: 20, padding: 16, alignItems: 'center', gap: 11 },
  dialogIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  dialogTitle: { fontSize: 17, fontWeight: '900', textAlign: 'center' },
  dialogMessage: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  dialogActions: { flexDirection: 'row', width: '100%', gap: 9, marginTop: 8 },
  dialogButton: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  input: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 }, noteInput: { minHeight: 76, textAlignVertical: 'top' }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 8 }, saveButton: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
