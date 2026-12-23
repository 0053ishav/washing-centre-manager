import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

type Vehicle = {
  id: string;
  registration_number: string | null;
  vehicle_category: string | null;
  make_model: string | null;
  customer_id: string | null;
  notes: string | null;
};
type Customer = { id: string; name: string; phone: string | null };

export default function VehiclesScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const client = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const canManage = activeMembership?.role !== 'viewer';
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [registration, setRegistration] = useState('');
  const [category, setCategory] = useState('car');
  const [model, setModel] = useState('');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('vehicles')
        .select('id, registration_number, vehicle_category, make_model, customer_id, notes')
        .eq('workspace_id', workspaceId!).is('archived_at', null)
        .order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return (data ?? []) as Vehicle[];
    },
  });
  const customersQuery = useQuery({
    queryKey: ['customers', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('customers')
        .select('id, name, phone').eq('workspace_id', workspaceId!)
        .is('archived_at', null).order('name').limit(500);
      if (error) throw error;
      return (data ?? []) as Customer[];
    },
  });
  const categoriesQuery = useQuery({
    queryKey: ['workspace-vehicle-category-icons', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('workspace_vehicle_categories')
        .select('category_key').eq('workspace_id', workspaceId!);
      if (error) throw error;
      return [...new Set(['car', 'bike', 'other', ...(data ?? []).map(item => item.category_key)])];
    },
  });
  const historyQuery = useQuery({
    queryKey: ['vehicle-history', workspaceId, editing?.id],
    enabled: Boolean(workspaceId && editing?.id),
    queryFn: async () => {
      const { data, error } = await supabase.from('wash_records')
        .select('id, service_name, status, price, created_at')
        .eq('workspace_id', workspaceId!).eq('vehicle_id', editing!.id)
        .order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vehiclesQuery.data ?? [];
    const customers = new Map((customersQuery.data ?? []).map(c => [c.id, c.name.toLowerCase()]));
    return (vehiclesQuery.data ?? []).filter(v =>
      (v.registration_number ?? '').toLowerCase().includes(q) ||
      (v.make_model ?? '').toLowerCase().includes(q) ||
      (v.vehicle_category ?? '').toLowerCase().includes(q) ||
      (v.customer_id ? customers.get(v.customer_id)?.includes(q) : false)
    );
  }, [search, vehiclesQuery.data, customersQuery.data]);

  const reset = () => {
    setEditing(null); setRegistration(''); setCategory('car'); setModel(''); setCustomerId(null); setNotes('');
  };
  const startEdit = (vehicle: Vehicle) => {
    setEditing(vehicle); setRegistration(vehicle.registration_number ?? '');
    setCategory(vehicle.vehicle_category ?? 'car'); setModel(vehicle.make_model ?? '');
    setCustomerId(vehicle.customer_id); setNotes(vehicle.notes ?? '');
  };
  const save = useMutation({
    mutationFn: async () => {
      if (!workspaceId) throw new Error('No active workspace.');
      const payload = {
        registration_number: registration.trim() || null,
        vehicle_category: category.trim().toLowerCase() || 'other',
        make_model: model.trim() || null,
        customer_id: customerId,
        notes: notes.trim() || null,
      };
      if (editing) {
        const { error } = await supabase.from('vehicles').update(payload)
          .eq('workspace_id', workspaceId).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('vehicles').insert({ ...payload, workspace_id: workspaceId });
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      reset();
      await Promise.all([
        client.invalidateQueries({ queryKey: ['vehicles', workspaceId] }),
        client.invalidateQueries({ queryKey: ['vehicle-history', workspaceId] }),
        client.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
      ]);
    },
    onError: error => Alert.alert('Could not save vehicle', error instanceof Error ? error.message : 'Please try again.'),
  });
  const archive = (vehicle: Vehicle) => Alert.alert('Archive vehicle?', 'The vehicle will be hidden from the active list. Existing wash history will remain.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Archive', style: 'destructive', onPress: async () => {
      const { error } = await supabase.from('vehicles').update({ archived_at: new Date().toISOString() })
        .eq('workspace_id', workspaceId!).eq('id', vehicle.id);
      if (error) Alert.alert('Could not archive vehicle', error.message);
      else { await client.invalidateQueries({ queryKey: ['vehicles', workspaceId] }); if (editing?.id === vehicle.id) reset(); }
    }},
  ]);
  const customerName = (id: string | null) => customersQuery.data?.find(c => c.id === id)?.name ?? 'No customer linked';

  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={vehiclesQuery.isRefetching || customersQuery.isRefetching}
        onRefresh={() => void Promise.all([vehiclesQuery.refetch(), customersQuery.refetch()])}
        tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={[styles.back, { borderColor: colors.border, backgroundColor: colors.surface }]}><Text style={{ color: colors.text, fontSize: 25 }}>‹</Text></Pressable>
        <View style={{ flex: 1 }}><Text style={[styles.title, { color: colors.text }]}>Vehicles</Text><Text style={[styles.sub, { color: colors.mutedText }]}>Saved vehicles and visit history</Text></View>
        {canManage ? <Pressable onPress={reset} style={[styles.add, { backgroundColor: colors.primary }]}><Text style={{ color: colors.onPrimary, fontWeight: '800' }}>＋ Add</Text></Pressable> : null}
      </View>

      <TextInput value={search} onChangeText={setSearch} placeholder="Search registration, model or customer"
        placeholderTextColor={colors.mutedText} style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]} />

      {canManage ? <View style={[styles.form, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.section, { color: colors.text }]}>{editing ? 'Edit vehicle' : 'Add vehicle'}</Text>
        <Text style={[styles.label, { color: colors.text }]}>Registration number (optional)</Text>
        <TextInput value={registration} onChangeText={setRegistration} autoCapitalize="characters" placeholder="HR06AB1234"
          placeholderTextColor={colors.mutedText} style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />
        <Text style={[styles.label, { color: colors.text }]}>Vehicle category</Text>
        <View style={styles.choices}>{(categoriesQuery.data ?? ['car', 'bike', 'other']).map(v => <Pressable key={v} onPress={() => setCategory(v)}
          style={[styles.choice, { backgroundColor: category === v ? colors.primary : colors.background, borderColor: colors.border }]}>
          <Text style={{ color: category === v ? colors.onPrimary : colors.text, fontWeight: '700' }}>{v[0].toUpperCase()+v.slice(1)}</Text></Pressable>)}</View>
        <Text style={[styles.label, { color: colors.text }]}>Make / model</Text>
        <TextInput value={model} onChangeText={setModel} placeholder="e.g. Swift, Activa" placeholderTextColor={colors.mutedText}
          style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />
        <Text style={[styles.label, { color: colors.text }]}>Customer</Text>
        <View style={styles.choices}>
          <Pressable onPress={() => setCustomerId(null)} style={[styles.choice, { backgroundColor: !customerId ? colors.primary : colors.background, borderColor: colors.border }]}>
            <Text style={{ color: !customerId ? colors.onPrimary : colors.text }}>None</Text></Pressable>
          {(customersQuery.data ?? []).map(c => <Pressable key={c.id} onPress={() => setCustomerId(c.id)}
            style={[styles.choice, { backgroundColor: customerId === c.id ? colors.primary : colors.background, borderColor: colors.border }]}>
            <Text style={{ color: customerId === c.id ? colors.onPrimary : colors.text }}>{c.name}</Text></Pressable>)}
        </View>
        <Text style={[styles.label, { color: colors.text }]}>Notes</Text>
        <TextInput value={notes} onChangeText={setNotes} placeholder="Optional details" placeholderTextColor={colors.mutedText}
          style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />
        <View style={styles.choices}>
          <Pressable disabled={save.isPending} onPress={() => save.mutate()} style={[styles.choice, { backgroundColor: colors.primary, borderColor: colors.primary }]}>
            {save.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>{editing ? 'Save changes' : 'Save vehicle'}</Text>}
          </Pressable>
          {editing ? <Pressable onPress={reset} style={[styles.choice, { backgroundColor: colors.background, borderColor: colors.border }]}><Text style={{ color: colors.text }}>Cancel</Text></Pressable> : null}
        </View>
      </View> : null}

      <Text style={[styles.section, { color: colors.text }]}>{visible.length} {visible.length === 1 ? 'vehicle' : 'vehicles'}</Text>
      {vehiclesQuery.isPending ? <ActivityIndicator color={colors.primary} /> : null}
      {vehiclesQuery.error ? <Text style={{ color: colors.danger }}>Couldn't load vehicles. Pull to refresh.</Text> : null}
      {visible.map(v => <View key={v.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Pressable onPress={() => startEdit(v)} style={{ flex: 1, gap: 4 }}>
          <Text style={[styles.name, { color: colors.text }]}>{v.registration_number || 'Unregistered vehicle'}</Text>
          <Text style={[styles.sub, { color: colors.mutedText }]}>{(v.vehicle_category ?? 'Vehicle').toUpperCase()} · {v.make_model || 'Model not added'}</Text>
          <Text style={[styles.sub, { color: colors.mutedText }]}>{customerName(v.customer_id)}</Text>
        </Pressable>
        {canManage ? <View style={{ gap: 12, alignItems: 'flex-end' }}>
          <Pressable onPress={() => startEdit(v)}><Text style={{ color: colors.primary, fontWeight: '800' }}>Edit</Text></Pressable>
          <Pressable onPress={() => archive(v)}><Text style={{ color: colors.danger, fontWeight: '800' }}>Archive</Text></Pressable>
        </View> : null}
        {editing?.id === v.id ? <View style={{ width: '100%', gap: 6 }}>
          <Text style={[styles.label, { color: colors.text }]}>Recent visits</Text>
          {historyQuery.isPending ? <ActivityIndicator color={colors.primary} /> : null}
          {(historyQuery.data ?? []).map(w => <Pressable key={w.id} onPress={() => router.push({ pathname: '/wash/[id]', params: { id: w.id } })}
            style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: colors.text, fontSize: 12 }}>{w.service_name} · {w.status.replace('_', ' ')}</Text>
            <Text style={{ color: colors.primary, fontSize: 12 }}>₹{Number(w.price).toFixed(0)} ›</Text>
          </Pressable>)}
          {!historyQuery.isPending && !historyQuery.data?.length ? <Text style={[styles.sub, { color: colors.mutedText }]}>No visits recorded yet.</Text> : null}
        </View> : null}
      </View>)}
      {!vehiclesQuery.isPending && !visible.length ? <Text style={[styles.sub, { color: colors.mutedText }]}>No matching vehicles. Add one above or record a wash with registration details.</Text> : null}
    </ScrollView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 12, paddingBottom: 36 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 40, height: 40, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800' }, sub: { fontSize: 11, lineHeight: 17 },
  add: { paddingHorizontal: 13, paddingVertical: 10, borderRadius: 10 },
  section: { fontSize: 15, fontWeight: '800' }, label: { fontSize: 12, fontWeight: '700' },
  form: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 9 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, fontSize: 14 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choice: { minHeight: 38, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 8, justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 11, padding: 13, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  name: { fontSize: 14, fontWeight: '800' },
});
