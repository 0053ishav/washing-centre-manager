import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

type Category = 'car' | 'bike' | 'other';
type Service = {
  id: string;
  name: string;
  vehicle_category: Category;
  car_size: 'small' | 'big' | null;
  car_color: 'white' | 'black' | 'other' | null;
  description: string | null;
  price: number;
};

const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'car', label: 'Car' },
  { value: 'bike', label: 'Bike' },
  { value: 'other', label: 'Other' },
];

function serviceVariant(service: Service) {
  if (service.vehicle_category !== 'car' || !service.car_size || !service.car_color) return null;
  const size = service.car_size === 'small' ? 'Small' : 'Big';
  const colour = service.car_color === 'other'
    ? 'Other colour'
    : service.car_color[0].toUpperCase() + service.car_color.slice(1);
  return `${size} · ${colour}`;
}

export default function NewWashScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  const [category, setCategory] = useState<Category>('car');
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [vehicleDetailsExpanded, setVehicleDetailsExpanded] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const servicesQuery = useQuery({
    queryKey: ['wash-services', workspaceId, category],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wash_services')
        .select('id, name, vehicle_category, car_size, car_color, description, price')
        .eq('workspace_id', workspaceId!)
        .eq('vehicle_category', category)
        .is('archived_at', null)
        .order('name')
        .order('car_size')
        .order('car_color');
      if (error) throw error;
      return (data ?? []) as Service[];
    },
  });

  const selectedService = useMemo(
    () => servicesQuery.data?.find((service) => service.id === serviceId) ?? null,
    [serviceId, servicesQuery.data],
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!workspaceId || !selectedService) throw new Error('Select a service before saving.');
      const { error } = await supabase.rpc('create_wash_with_vehicle', {
        p_workspace_id: workspaceId,
        p_wash_service_id: selectedService.id,
        p_price: selectedService.price,
        p_vehicle_category: category,
        p_notes: notes.trim() || null,
        p_registration_number: registrationNumber.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['home-washes', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-history', workspaceId] }),
      ]);
      router.replace('/(tabs)/washes');
    },
    onError: (error) => setErrorMessage(error instanceof Error ? error.message : 'Could not save this wash.'),
  });

  const chooseCategory = (next: Category) => {
    setCategory(next);
    setServiceId(null);
    setErrorMessage(null);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
        <View style={{ gap: 6 }}>
          <Text style={[styles.title, { color: colors.text }]}>Record a wash</Text>
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>Choose a vehicle category and service. The service price is applied automatically.</Text>
        </View>

        <Text style={[styles.label, { color: colors.text }]}>1. Vehicle category</Text>
        <View style={styles.choices}>
          {CATEGORIES.map((item) => {
            const selected = item.value === category;
            return (
              <Pressable
                key={item.value}
                onPress={() => chooseCategory(item.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[
                  styles.category,
                  { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border },
                ]}
              >
                <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{item.label}</Text>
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
              onChangeText={setRegistrationNumber}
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

        {servicesQuery.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        {servicesQuery.error ? <Text style={{ color: colors.danger }}>Couldn't load services.</Text> : null}
        {!servicesQuery.isPending && !servicesQuery.error && !servicesQuery.data?.length ? (
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Text style={[styles.serviceName, { color: colors.text }]}>No {category} services yet</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>The workspace owner needs to add service names and prices before a wash can be recorded.</Text>
            {activeMembership?.role === 'owner' ? (
              <Pressable onPress={() => router.push('/services')}>
                <Text style={{ color: colors.primary, fontWeight: '800' }}>Add a service</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {servicesQuery.data?.map((service) => {
          const selected = service.id === serviceId;
          const variant = serviceVariant(service);
          return (
            <Pressable
              key={service.id}
              onPress={() => { setServiceId(service.id); setErrorMessage(null); }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={[styles.service, { backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border }]}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.serviceName, { color: colors.text }]}>{service.name}</Text>
                {variant ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>{variant}</Text> : null}
                {service.description ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>{service.description}</Text> : null}
              </View>
              <Text style={[styles.serviceName, { color: colors.text }]}>₹{Number(service.price).toFixed(2)}</Text>
            </Pressable>
          );
        })}

        {selectedService ? (
          <View style={[styles.selectedSummary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.text }]}>Selected: {selectedService.name}</Text>
            {serviceVariant(selectedService) ? (
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>{serviceVariant(selectedService)}</Text>
            ) : null}
            <Text style={[styles.total, { color: colors.text }]}>₹{Number(selectedService.price).toFixed(2)}</Text>
          </View>
        ) : null}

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, gap: 14, paddingBottom: 36 },
  title: { fontSize: 25, fontWeight: '800' },
  subtitle: { fontSize: 13, lineHeight: 19 },
  label: { fontSize: 14, fontWeight: '800' },
  choices: { flexDirection: 'row', gap: 9 },
  category: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  detailsToggle: { borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  detailsCard: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 9 },
  serviceHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  service: { borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  serviceName: { fontSize: 15, fontWeight: '700' },
  selectedSummary: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  total: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  notes: { minHeight: 76, textAlignVertical: 'top', paddingTop: 12 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 13, padding: 15, gap: 7 },
  submit: { minHeight: 54, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
});
