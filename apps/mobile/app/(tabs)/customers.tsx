import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

type Customer = {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
};

export default function CustomersScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const workspaceId = activeMembership?.workspace_id;
  const canManage = activeMembership?.role !== 'viewer';

  const [search, setSearch] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    destructive?: boolean;
    onConfirm?: () => Promise<void>;
  } | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);

  const query = useQuery({
    queryKey: ['customers', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, name, phone, notes, created_at')
        .eq('workspace_id', workspaceId!)
        .is('archived_at', null)
        .order('name')
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Customer[];
    },
  });

  const customers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return query.data ?? [];
    return (query.data ?? []).filter((customer) =>
      customer.name.toLowerCase().includes(term) ||
      (customer.phone ?? '').toLowerCase().includes(term),
    );
  }, [query.data, search]);

  function openNew() {
    setEditing(null);
    setName('');
    setPhone('');
    setNotes('');
    setModalVisible(true);
  }

  function openEdit(customer: Customer) {
    setEditing(customer);
    setName(customer.name);
    setPhone(customer.phone ?? '');
    setNotes(customer.notes ?? '');
    setModalVisible(true);
  }

  async function saveCustomer() {
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName) {
      setDialog({ title: 'Enter customer name', message: 'Customer name is required.' });
      return;
    }
    if (trimmedName.length > 160) {
      setDialog({ title: 'Name is too long', message: 'Customer name must be 160 characters or fewer.' });
      return;
    }
    if (trimmedPhone.length > 40) {
      setDialog({ title: 'Phone number is too long', message: 'Phone number must be 40 characters or fewer.' });
      return;
    }
    if (!workspaceId) {
      setDialog({ title: 'Workspace not ready', message: 'Your workspace is not available yet. Please try again.' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        phone: trimmedPhone || null,
        notes: notes.trim() || null,
      };
      const result = editing
        ? await supabase.from('customers').update(payload).eq('id', editing.id).eq('workspace_id', workspaceId)
        : await supabase.from('customers').insert({ ...payload, workspace_id: workspaceId });

      if (result.error) {
        setDialog({ title: 'Could not save customer', message: result.error.message });
        return;
      }

      setModalVisible(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['customers', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-detail', workspaceId] }),
      ]);
    } catch (error) {
      setDialog({
        title: 'Could not save customer',
        message: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  }

  function confirmArchive(customer: Customer) {
    setDialog({
      title: 'Archive customer?',
      message: `${customer.name} will be hidden from the active customer list. Existing wash records will remain unchanged.`,
      confirmLabel: 'Archive customer',
      destructive: true,
      onConfirm: async () => {
        if (!workspaceId) return;
        const { error } = await supabase
          .from('customers')
          .update({ archived_at: new Date().toISOString() })
          .eq('id', customer.id)
          .eq('workspace_id', workspaceId);
        if (error) {
          setDialog({ title: 'Could not archive customer', message: error.message });
          return;
        }
        setDialog(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['customers', workspaceId] }),
          queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
          queryClient.invalidateQueries({ queryKey: ['wash-detail', workspaceId] }),
        ]);
      },
    });
  }

  async function runDialogAction() {
    if (!dialog?.onConfirm) {
      setDialog(null);
      return;
    }
    setDialogBusy(true);
    try {
      await dialog.onConfirm();
    } catch (error) {
      setDialog({
        title: 'Something went wrong',
        message: error instanceof Error ? error.message : 'Please try again.',
      });
    } finally {
      setDialogBusy(false);
    }
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={() => void query.refetch()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.container, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 24) + 18 }]}
      >
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.title, { color: colors.text }]}>Customers</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Keep customer details ready for their next visit.</Text>
          </View>
{canManage ? (
            <Pressable accessibilityRole="button" onPress={openNew} style={[styles.addButton, { backgroundColor: colors.primary }]}>
              <Text style={[styles.addButtonText, { color: colors.onPrimary }]}>＋ Add</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ color: colors.mutedText, fontSize: 17 }}>⌕</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search name or phone"
            placeholderTextColor={colors.mutedText}
            returnKeyType="search"
            style={[styles.searchInput, { color: colors.text }]}
          />
          {search ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')}><Text style={{ color: colors.mutedText, fontSize: 20 }}>×</Text></Pressable> : null}
        </View>

        {query.data ? (
          <Text style={[styles.count, { color: colors.mutedText }]}>
            {query.data.length} {query.data.length === 1 ? 'customer' : 'customers'}
          </Text>
        ) : null}

        {query.isPending ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}
        {query.error ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Couldn't load customers</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Check your connection and try again.</Text>
            <Pressable onPress={() => void query.refetch()}><Text style={{ color: colors.primary, fontWeight: '800' }}>Try again</Text></Pressable>
          </View>
        ) : null}

        {!query.isPending && !query.error && !customers.length ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.background }]}><SymbolView name={{ ios: 'person.fill', android: 'person', web: 'person' }} size={25} tintColor={colors.primary} /></View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{search.trim() ? 'No matching customers' : 'No customers yet'}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              {search.trim() ? 'Try another name or phone number.' : 'Save a customer’s name and phone number so you can find their details on a future visit.'}
            </Text>
            {canManage && !search.trim() ? <Pressable onPress={openNew} style={[styles.emptyAction, { backgroundColor: colors.primary }]}><Text style={[styles.addButtonText, { color: colors.onPrimary }]}>＋ Add first customer</Text></Pressable> : null}
          </View>
        ) : null}

        {customers.map((customer) => (
          <View key={customer.id} style={[styles.customerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.avatar, { backgroundColor: colors.primary + '18' }]}>
              <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 17 }}>{customer.name.trim().slice(0, 1).toUpperCase()}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={canManage ? () => openEdit(customer) : undefined} style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.customerName, { color: colors.text }]}>{customer.name}</Text>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>{customer.phone || 'No phone number'}</Text>
              {customer.notes ? <Text numberOfLines={2} style={[styles.note, { color: colors.mutedText }]}>{customer.notes}</Text> : null}
            </Pressable>
{canManage ? (
              <View style={styles.actions}>
                <Pressable accessibilityRole="button" accessibilityLabel={`View ${customer.name} history`} hitSlop={7} onPress={() => router.push({ pathname: '/customer/[id]', params: { id: customer.id } })}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>History</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${customer.name}`} hitSlop={7} onPress={() => openEdit(customer)}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Edit</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Archive ${customer.name}`} hitSlop={7} onPress={() => confirmArchive(customer)}>
                  <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '800' }}>Archive</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => { if (!saving) setModalVisible(false); }}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <Pressable accessibilityLabel="Dismiss keyboard" accessible={false} onPress={Keyboard.dismiss} style={StyleSheet.absoluteFill} />
          <View style={[styles.modal, { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 18) }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{editing ? 'Edit customer' : 'Add customer'}</Text>
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>Name is required. Other details are optional.</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" disabled={saving} onPress={() => setModalVisible(false)}>
                <Text style={{ color: colors.mutedText, fontSize: 25 }}>×</Text>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 14 }}>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Customer name *</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  maxLength={160}
                  placeholder="Enter customer name"
                  placeholderTextColor={colors.mutedText}
                  style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
                />
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Phone number</Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  maxLength={40}
                  placeholder="Enter phone number"
                  placeholderTextColor={colors.mutedText}
                  style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
                />
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Notes (optional)</Text>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  maxLength={500}
                  placeholder="Any useful details about this customer"
                  placeholderTextColor={colors.mutedText}
                  style={[styles.input, styles.notesInput, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
                />
              </View>
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void saveCustomer()}
              style={[styles.saveButton, { backgroundColor: colors.primary, opacity: saving ? 0.6 : 1 }]}
            >
              {saving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={[styles.addButtonText, { color: colors.onPrimary }]}>{editing ? 'Save changes' : 'Save customer'}</Text>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={Boolean(dialog)} transparent animationType="fade" onRequestClose={() => { if (!dialogBusy) setDialog(null); }}>
        <View style={styles.dialogBackdrop}>
          <View style={[styles.dialog, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{dialog?.title}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>{dialog?.message}</Text>
            <View style={styles.dialogActions}>
              <Pressable disabled={dialogBusy} onPress={() => setDialog(null)} style={[styles.dialogButton, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{dialog?.confirmLabel ? 'Cancel' : 'Okay'}</Text>
              </Pressable>
              {dialog?.confirmLabel ? (
                <Pressable disabled={dialogBusy} onPress={() => void runDialogAction()} style={[styles.dialogButton, { backgroundColor: dialog.destructive ? colors.danger : colors.primary, borderColor: dialog.destructive ? colors.danger : colors.primary }]}>
                  {dialogBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{dialog.confirmLabel}</Text>}
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 13 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 3 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  addButton: { minHeight: 44, borderRadius: 11, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  addButtonText: { fontSize: 13, fontWeight: '800' },
  searchBox: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9 },
  searchInput: { flex: 1, minHeight: 46, fontSize: 14 },
  count: { fontSize: 12, fontWeight: '700', marginTop: 1 },
  customerCard: { borderWidth: 1, borderRadius: 11, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  customerName: { fontSize: 12, fontWeight: '700' },
  note: { fontSize: 12, lineHeight: 17 },
  actions: { alignItems: 'flex-end', gap: 12, paddingLeft: 4 },
  emptyCard: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 18, gap: 9, alignItems: 'flex-start', marginTop: 5 },
  emptyIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptyAction: { minHeight: 44, borderRadius: 10, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  modalBackdrop: { flex: 1, backgroundColor: '#00000088', justifyContent: 'flex-end' },
  modal: { maxHeight: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 16, gap: 17 },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  modalTitle: { fontSize: 19, fontWeight: '800' },
  field: { gap: 7 },
  label: { fontSize: 13, fontWeight: '800' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, fontSize: 15 },
  notesInput: { minHeight: 90, paddingTop: 12, textAlignVertical: 'top' },
  saveButton: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dialogBackdrop: { flex: 1, backgroundColor: '#00000088', justifyContent: 'center', padding: 24 },
  dialog: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 13 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 9, marginTop: 4 },
  dialogButton: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
});
