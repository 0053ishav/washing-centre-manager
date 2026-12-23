import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { defaultVehicleIcon, getIconEmoji } from '@/constants/icons';

type Service = {
  id: string;
  name: string;
  vehicle_categories: string[];
  car_sizes: string[];
  car_colors: string[];
  description: string | null;
  price: number;
  icon_key: string;
};

function categoryLabel(value: string) {
  return value.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

export default function NewWashScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  useEffect(() => {
    if (activeMembership?.role === 'viewer') router.replace('/(tabs)');
  }, [activeMembership?.role, router]);

  const [category, setCategory] = useState('car');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [status, setStatus] = useState<'pending' | 'in_progress' | 'completed' | 'cancelled'>('pending');
  const [paymentReceived, setPaymentReceived] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'other'>('cash');
  const [notes, setNotes] = useState('');
  const [vehicleDetailsExpanded, setVehicleDetailsExpanded] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const servicesQuery = useQuery({
    queryKey: ['wash-services', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wash_services')
        .select('id, name, vehicle_categories, car_sizes, car_colors, description, price, icon_key')
        .eq('workspace_id', workspaceId!)
        .is('archived_at', null)
        .order('name');
      if (error) throw error;
      return (data ?? []) as Service[];
    },
  });

  const customersQuery = useQuery({
    queryKey: ['customers', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('customers')
        .select('id, name, phone').eq('workspace_id', workspaceId!)
        .is('archived_at', null).order('name').limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('vehicles')
        .select('id, registration_number, vehicle_category, make_model, customer_id')
        .eq('workspace_id', workspaceId!).is('archived_at', null)
        .order('created_at', { ascending: false }).limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });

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

  const availableCategories = useMemo(
    () => [...new Set((servicesQuery.data ?? []).flatMap((service) => service.vehicle_categories ?? []))],
    [servicesQuery.data],
  );
  const categoryServices = useMemo(
    () => (servicesQuery.data ?? []).filter((service) => service.vehicle_categories?.includes(category)),
    [category, servicesQuery.data],
  );
  const selectedService = useMemo(
    () => categoryServices.find((service) => service.id === serviceId) ?? null,
    [categoryServices, serviceId],
  );

  useEffect(() => {
    if (availableCategories.length && !availableCategories.includes(category)) {
      setCategory(availableCategories[0]);
      setServiceId(null);
    }
  }, [availableCategories, category]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!workspaceId || !selectedService) throw new Error('Select a service before saving.');
      const { data: washRecordId, error } = await supabase.rpc('create_wash_with_vehicle', {
        p_workspace_id: workspaceId,
        p_wash_service_id: selectedService.id,
        p_vehicle_category: category,
        p_notes: notes.trim() || null,
        p_registration_number: registrationNumber.trim() || null,
        p_customer_id: customerId,
        p_vehicle_id: vehicleId,
      });
      if (error) throw error;
      if (!washRecordId) throw new Error('Wash was created but its ID was not returned.');

      if (status !== 'pending') {
        const { error: statusError } = await supabase
          .from('wash_records')
          .update({ status, completed_at: status === 'completed' ? new Date().toISOString() : null })
          .eq('id', washRecordId)
          .eq('workspace_id', workspaceId);
        if (statusError) throw statusError;
      }

      let paymentError: string | null = null;
      if (paymentReceived && status !== 'cancelled' && Number(selectedService.price) > 0) {
        const { error: insertPaymentError } = await supabase.from('payments').insert({
          workspace_id: workspaceId,
          wash_record_id: washRecordId,
          amount: Number(selectedService.price),
          payment_method: paymentMethod,
        });
        if (insertPaymentError) paymentError = insertPaymentError.message;
      }
      return { id: washRecordId as string, paymentError };
    },
    onSuccess: async ({ id: washRecordId, paymentError }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-history', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
      ]);
      if (paymentError) Alert.alert('Wash saved, payment not recorded', paymentError + ' You can record the payment from Wash History.');
      router.replace('/(tabs)/washes');
    },
    onError: (error) => setErrorMessage(error instanceof Error ? error.message : 'Could not save this wash.'),
  });

  const chooseCategory = (next: string) => {
    setCategory(next);
    setVehicleId(null);
    setServiceId(null);
    setErrorMessage(null);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[styles.container, { backgroundColor: colors.background }]} refreshControl={<RefreshControl refreshing={(servicesQuery.isRefetching || categoryIconsQuery.isRefetching) && !servicesQuery.isPending} onRefresh={() => void Promise.all([servicesQuery.refetch(), categoryIconsQuery.refetch()])} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
        <View style={styles.navigationHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}
            style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>New wash</Text>
        </View>
        <View style={{ gap: 6 }}>
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>Choose the vehicle category and a service that covers it. The service price is applied automatically.</Text>
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Customer (optional)</Text>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>Choose a saved customer or keep this as a walk-in wash.</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pressable onPress={() => { setCustomerId(null); setVehicleId(null); }} style={[styles.statusOption, { backgroundColor: customerId === null ? colors.primary : colors.surface, borderColor: customerId === null ? colors.primary : colors.border }]}>
            <Text style={{ color: customerId === null ? colors.onPrimary : colors.text, fontWeight: '700' }}>Walk-in</Text>
          </Pressable>
          {(customersQuery.data ?? []).map((customer) => {
            const selected = customer.id === customerId;
            return <Pressable key={customer.id} onPress={() => setCustomerId(customer.id)} style={[styles.statusOption, { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border }]}>
              <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{customer.name}</Text>
              {customer.phone ? <Text style={{ color: selected ? colors.onPrimary : colors.mutedText, fontSize: 10 }}>{customer.phone}</Text> : null}
            </Pressable>;
          })}
          <Pressable onPress={() => router.push('/(tabs)/customers')} style={[styles.statusOption, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.primary, fontWeight: '800' }}>＋ Add customer</Text>
          </Pressable>
        </ScrollView>
        {customersQuery.error ? <Text style={{ color: colors.danger, fontSize: 11 }}>Couldn't load customers. You can still save this as a walk-in wash.</Text> : null}

        <Text style={[styles.label, { color: colors.text }]}>Saved vehicle (optional)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pressable onPress={() => setVehicleId(null)} style={[styles.statusOption, { backgroundColor: vehicleId === null ? colors.primary : colors.surface, borderColor: vehicleId === null ? colors.primary : colors.border }]}>
            <Text style={{ color: vehicleId === null ? colors.onPrimary : colors.text, fontWeight: '700' }}>New / walk-in vehicle</Text>
          </Pressable>
          {(vehiclesQuery.data ?? []).filter(v => !v.vehicle_category || v.vehicle_category === category).map(v => {
            const selected = vehicleId === v.id;
            return <Pressable key={v.id} onPress={() => {
              setVehicleId(v.id);
              if (v.vehicle_category) setCategory(v.vehicle_category);
              setRegistrationNumber('');
              if (v.customer_id) setCustomerId(v.customer_id);
            }} style={[styles.statusOption, { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border }]}>
              <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{v.registration_number || v.make_model || 'Saved vehicle'}</Text>
              {v.make_model && v.registration_number ? <Text style={{ color: selected ? colors.onPrimary : colors.mutedText, fontSize: 10 }}>{v.make_model}</Text> : null}
            </Pressable>;
          })}
        </ScrollView>
        {vehiclesQuery.error ? <Text style={{ color: colors.danger, fontSize: 11 }}>Couldn't load saved vehicles. You can enter a registration number instead.</Text> : null}

        <Text style={[styles.label, { color: colors.text }]}>1. Vehicle category</Text>
        {servicesQuery.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        <View style={styles.choices}>
          {availableCategories.map((item) => {
            const selected = item === category;
            return (
              <Pressable
                key={item}
                onPress={() => chooseCategory(item)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[
                  styles.category,
                  { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border },
                ]}
              >
                <Text style={{ fontSize: 22 }}>{getIconEmoji(categoryIcons[item] ?? defaultVehicleIcon(item))}</Text>
                <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{categoryLabel(item)}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={() => setVehicleDetailsExpanded((expanded) => !expanded)}
          accessibilityRole="button"
          accessibilityState={{ expanded: vehicleDetailsExpanded }}
          style={[styles.detailsToggle, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.label, { color: colors.text }]}>Vehicle details (optional)</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              {vehicleDetailsExpanded ? 'Add registration number' : 'Add registration number if needed'}
            </Text>
          </View>
          <Text style={{ color: colors.primary, fontSize: 20, fontWeight: '800' }}>{vehicleDetailsExpanded ? '−' : '+'}</Text>
        </Pressable>

        {vehicleDetailsExpanded ? (
          <View style={[styles.detailsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.text }]}>Registration number (optional)</Text>
            <TextInput
              value={registrationNumber}
              onChangeText={(value) => { setRegistrationNumber(value); if (value.trim()) setVehicleId(null); }}
              autoCapitalize="characters"
              placeholder="e.g. HR06AB1234"
              placeholderTextColor={colors.mutedText}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
            />
          </View>
        ) : null}

        <View style={styles.serviceHeading}>
          <Text style={[styles.label, { color: colors.text }]}>2. Select service</Text>
          {activeMembership?.role === 'owner' ? (
            <Pressable onPress={() => router.push('/services')}>
              <Text style={{ color: colors.primary, fontWeight: '800' }}>Manage services</Text>
            </Pressable>
          ) : null}
        </View>

        {servicesQuery.error ? <Text style={{ color: colors.danger }}>Couldn't load services.</Text> : null}
        {!servicesQuery.isPending && !servicesQuery.error && !categoryServices.length ? (
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Text style={[styles.serviceName, { color: colors.text }]}>No {categoryLabel(category).toLowerCase()} services yet</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>The workspace owner needs to add a service for this vehicle category before a wash can be recorded.</Text>
            {activeMembership?.role === 'owner' ? (
              <Pressable onPress={() => router.push('/services')}>
                <Text style={{ color: colors.primary, fontWeight: '800' }}>Add a service</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {categoryServices.map((service) => {
          const selected = service.id === serviceId;
          return (
            <Pressable
              key={service.id}
              onPress={() => { setServiceId(service.id); setErrorMessage(null); }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={[styles.service, { backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border }]}
            >
              <View style={[styles.serviceVehicleIcon, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={styles.serviceVehicleEmoji}>{getIconEmoji(service.icon_key, '✨')}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.serviceName, { color: colors.text }]}>{service.name}</Text>
                {service.vehicle_categories.includes('car') ? (
                  <Text style={[styles.subtitle, { color: colors.mutedText }]}>
                    Sizes: {service.car_sizes.length ? service.car_sizes.map(categoryLabel).join(', ') : 'All sizes'} · Colours: {service.car_colors.length ? service.car_colors.map(categoryLabel).join(', ') : 'All colours'}
                  </Text>
                ) : null}
                {service.description ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>{service.description}</Text> : null}
              </View>
              <Text style={[styles.serviceName, { color: colors.text }]}>₹{Number(service.price).toFixed(2)}</Text>
            </Pressable>
          );
        })}

        {selectedService ? (
          <View style={[styles.selectedSummary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.text }]}>Selected: {selectedService.name}</Text>
            <Text style={[styles.total, { color: colors.text }]}>₹{Number(selectedService.price).toFixed(2)}</Text>
          </View>
        ) : null}

        <Text style={[styles.label, { color: colors.text }]}>3. Wash status</Text>
        <View style={styles.statusChoices}>
          {([
            { value: 'pending', label: 'Pending' },
            { value: 'in_progress', label: 'In progress' },
            { value: 'completed', label: 'Completed' },
            { value: 'cancelled', label: 'Cancelled' },
          ] as const).map((option) => {
            const selected = status === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => { setStatus(option.value); if (option.value === 'completed') setPaymentReceived(true); if (option.value === 'cancelled') setPaymentReceived(false); }}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[
                  styles.statusOption,
                  { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border },
                ]}
              >
                <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.paymentSection, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={{ gap: 3 }}>
            <Text style={[styles.label, { color: colors.text }]}>4. Payment</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              {status === 'completed' ? 'Completed washes are marked paid automatically.' : 'Did you receive the payment now?'}
            </Text>
          </View>
          {status !== 'completed' && status !== 'cancelled' ? (
            <View style={styles.statusChoices}>
              {([{ value: false, label: 'Not paid' }, { value: true, label: 'Paid now' }] as const).map((option) => {
                const selected = paymentReceived === option.value;
                return (
                  <Pressable key={option.label} onPress={() => setPaymentReceived(option.value)} style={[styles.statusOption, { backgroundColor: selected ? colors.primary : colors.background, borderColor: selected ? colors.primary : colors.border }]}>
                    <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {paymentReceived && status !== 'cancelled' ? (
            <>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>Amount: ₹{Number(selectedService?.price ?? 0).toFixed(2)}</Text>
              <Text style={[styles.label, { color: colors.text }]}>Payment method</Text>
              <View style={styles.statusChoices}>
                {([{ value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI' }, { value: 'card', label: 'Card' }, { value: 'other', label: 'Other' }] as const).map((option) => {
                  const selected = paymentMethod === option.value;
                  return (
                    <Pressable key={option.value} onPress={() => setPaymentMethod(option.value)} style={[styles.statusOption, { backgroundColor: selected ? colors.primary : colors.background, borderColor: selected ? colors.primary : colors.border }]}>
                      <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
          {status === 'cancelled' ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>Cancelled washes cannot have a payment recorded.</Text> : null}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Notes (optional)</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Any extra details"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, styles.notes, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        />

        {errorMessage ? <Text style={{ color: colors.danger }}>{errorMessage}</Text> : null}
        <Pressable
          disabled={!selectedService || saveMutation.isPending}
          onPress={() => { setErrorMessage(null); saveMutation.mutate(); }}
          style={[styles.submit, { backgroundColor: colors.primary, opacity: !selectedService || saveMutation.isPending ? 0.5 : 1 }]}
        >
          {saveMutation.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800', fontSize: 16 }}>Save wash</Text>}
        </Pressable>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 14, paddingBottom: 36 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  label: { fontSize: 14, fontWeight: '800' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  category: { minHeight: 72, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 16 },
  detailsToggle: { borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  detailsCard: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 9 },
  serviceHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  statusChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  paymentSection: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 10 },
  statusOption: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
  service: { borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  serviceVehicleIcon: { width: 40, height: 40, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  serviceVehicleEmoji: { fontSize: 21 },
  serviceName: { fontSize: 15, fontWeight: '700' },
  selectedSummary: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 4 },
  total: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  notes: { minHeight: 76, textAlignVertical: 'top', paddingTop: 12 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 11, padding: 15, gap: 7 },
  submit: { minHeight: 54, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
});
