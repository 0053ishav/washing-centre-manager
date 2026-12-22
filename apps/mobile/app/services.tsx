import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

type Service = {
  id: string;
  name: string;
  vehicle_category: string;
  vehicle_categories: string[];
  car_sizes: string[];
  car_colors: string[];
  price: number;
  description: string | null;
};

const DEFAULT_CATEGORIES = ['car', 'bike', 'other'];
const SIZES = [
  { value: 'small', label: 'Small' },
  { value: 'big', label: 'Big' },
];
const COLORS = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'other', label: 'Other' },
];

function categoryLabel(value: string) {
  return value.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function normalizeCategory(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export default function ServicesScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  const [name, setName] = useState('');
  const [categories, setCategories] = useState<string[]>(['car']);
  const [carSizes, setCarSizes] = useState<string[]>([]);
  const [carColors, setCarColors] = useState<string[]>([]);
  const [customCategory, setCustomCategory] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingOriginalName, setEditingOriginalName] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setCategories(['car']);
    setCarSizes([]);
    setCarColors([]);
    setCustomCategory('');
    setPrice('');
    setDescription('');
    setEditingId(null);
    setEditingOriginalName('');
    setErrorText(null);
  };

  const query = useQuery({
    queryKey: ['wash-services-all', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wash_services')
        .select('id, name, vehicle_category, vehicle_categories, car_sizes, car_colors, price, description')
        .eq('workspace_id', workspaceId!)
        .is('archived_at', null)
        .order('name');
      if (error) throw error;
      return (data ?? []) as Service[];
    },
  });

  const availableCategories = [...new Set([
    ...DEFAULT_CATEGORIES,
    ...(query.data ?? []).flatMap((service) => service.vehicle_categories ?? []),
    ...categories,
  ])];

  const save = useMutation({
    mutationFn: async () => {
      if (!workspaceId) throw new Error('No active workspace.');
      if (!name.trim()) throw new Error('Enter a service name.');
      if (!categories.length) throw new Error('Select at least one vehicle category.');
      if (!price.trim()) throw new Error('Enter the service price.');
      const amount = Number(price);
      if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter a valid price.');

      const duplicate = (query.data ?? []).find((service) => {
        if (service.id === editingId || service.name.trim().toLowerCase() !== name.trim().toLowerCase()) {
          return false;
        }

        const existingCategories = service.vehicle_categories ?? [service.vehicle_category];
        const sharedCategories = existingCategories.filter((category) => categories.includes(category));

        return sharedCategories.some((category) => {
          // Non-car categories have no size/colour dimensions.
          if (category !== 'car') return true;

          // Empty selections mean all sizes/colours, so they overlap every selection.
          const sizesOverlap =
            !service.car_sizes.length ||
            !carSizes.length ||
            service.car_sizes.some((size) => carSizes.includes(size));
          const colorsOverlap =
            !service.car_colors.length ||
            !carColors.length ||
            service.car_colors.some((color) => carColors.includes(color));

          return sizesOverlap && colorsOverlap;
        });
      });
      if (duplicate) {
        throw new Error(
          'A service with this name already exists for an overlapping vehicle selection. Change the category, size or colour, or edit the existing service.',
        );
      }

      const values = {
        name: name.trim(),
        vehicle_category: categories[0],
        vehicle_categories: categories,
        car_sizes: categories.includes('car') ? carSizes : [],
        car_colors: categories.includes('car') ? carColors : [],
        car_size: null,
        car_color: null,
        price: amount,
        description: description.trim() || null,
      };
      const result = editingId
        ? await supabase.from('wash_services').update(values).eq('id', editingId).eq('workspace_id', workspaceId)
        : await supabase.from('wash_services').insert({ workspace_id: workspaceId, ...values });
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ['wash-services-all', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['wash-services', workspaceId] });
    },
    onError: (error) => {
      const message =
        typeof error === 'object' &&
        error !== null &&
        'message' in error &&
        typeof error.message === 'string'
          ? error.message
          : 'Could not save service.';
      setErrorText(message);
    },
  });

  const archive = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('wash_services')
        .update({ archived_at: new Date().toISOString() })
        .eq('id', id)
        .eq('workspace_id', workspaceId!);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['wash-services-all', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['wash-services', workspaceId] });
    },
  });

  const toggle = (value: string, selected: string[], setter: (next: string[]) => void) => {
    setter(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  };

  const addCustomCategory = () => {
    const value = normalizeCategory(customCategory);
    if (!value || availableCategories.includes(value)) return;
    setCategories((current) => [...current, value]);
    setCustomCategory('');
  };

  const renderOption = (
    value: string,
    selected: string[],
    label: string,
    onToggle: (value: string) => void,
  ) => {
    const isSelected = selected.includes(value);
    return (
      <Pressable
        key={value}
        onPress={() => onToggle(value)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isSelected }}
        style={[
          styles.choice,
          {
            backgroundColor: isSelected ? colors.primary : colors.background,
            borderColor: isSelected ? colors.primary : colors.border,
          },
        ]}
      >
        <Text style={{ color: isSelected ? colors.onPrimary : colors.text, fontWeight: '700' }}>
          {label}
        </Text>
      </Pressable>
    );
  };

  if (activeMembership?.role !== 'owner') {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <Text style={[styles.title, { color: colors.text }]}>Owner access required</Text>
          <Text style={{ color: colors.mutedText }}>Only workspace owners can manage wash services.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.navigationHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}
            style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Wash services</Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          One service can cover multiple vehicle categories, sizes and colours. Set one price for the service.
        </Text>

        <View style={[styles.form, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.text }]}>Service name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Full Wash"
            placeholderTextColor={colors.mutedText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          />

          <Text style={[styles.label, { color: colors.text }]}>Vehicle categories (select all that apply)</Text>
          <View style={styles.choices}>
            {availableCategories.map((item) => renderOption(item, categories, categoryLabel(item), (value) => toggle(value, categories, setCategories)))}
          </View>
          <View style={styles.customCategoryRow}>
            <TextInput
              value={customCategory}
              onChangeText={setCustomCategory}
              placeholder="Add category (e.g. Truck)"
              placeholderTextColor={colors.mutedText}
              style={[styles.input, styles.customCategoryInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
            />
            <Pressable onPress={addCustomCategory} style={[styles.addCategory, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={{ color: colors.primary, fontWeight: '800' }}>Add</Text>
            </Pressable>
          </View>

          {categories.includes('car') ? (
            <>
              <Text style={[styles.label, { color: colors.text }]}>Applicable car sizes (optional)</Text>
              <View style={styles.choices}>
                {SIZES.map((item) => renderOption(item.value, carSizes, item.label, (value) => toggle(value, carSizes, setCarSizes)))}
              </View>
              <Text style={[styles.label, { color: colors.text }]}>Applicable car colours (optional)</Text>
              <View style={styles.choices}>
                {COLORS.map((item) => renderOption(item.value, carColors, item.label, (value) => toggle(value, carColors, setCarColors)))}
              </View>
            </>
          ) : null}

          <Text style={[styles.label, { color: colors.text }]}>Price (₹)</Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="Enter actual price"
            placeholderTextColor={colors.mutedText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          />

          <Text style={[styles.label, { color: colors.text }]}>Description (optional)</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What's included"
            placeholderTextColor={colors.mutedText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          />

          {errorText ? <Text style={{ color: colors.danger }}>{errorText}</Text> : null}
          <Pressable
            disabled={save.isPending}
            onPress={() => save.mutate()}
            style={[styles.submit, { backgroundColor: colors.primary, opacity: save.isPending ? 0.6 : 1 }]}
          >
            {save.isPending ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>
                {editingId ? 'Save changes' : 'Add service'}
              </Text>
            )}
          </Pressable>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Active services</Text>
          {editingId ? (
            <Pressable onPress={resetForm}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Cancel edit</Text>
            </Pressable>
          ) : null}
        </View>

        {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        {query.error ? <Text style={{ color: colors.danger }}>Couldn't load services.</Text> : null}
        {query.data?.map((service) => (
          <View key={service.id} style={[styles.service, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.serviceName, { color: colors.text }]}>{service.name}</Text>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>
                {service.vehicle_categories.map(categoryLabel).join(', ')}
              </Text>
              {service.vehicle_categories.includes('car') ? (
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>
                  Sizes: {service.car_sizes.length ? service.car_sizes.map(categoryLabel).join(', ') : 'All sizes'} · Colours: {service.car_colors.length ? service.car_colors.map(categoryLabel).join(', ') : 'All colours'}
                </Text>
              ) : null}
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>₹{Number(service.price).toFixed(2)}</Text>
              {service.description ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>{service.description}</Text> : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 14 }}>
              <Pressable onPress={() => {
                setEditingId(service.id);
                setEditingOriginalName(service.name);
                setName(service.name);
                setCategories(service.vehicle_categories ?? [service.vehicle_category]);
                setCarSizes(service.car_sizes ?? []);
                setCarColors(service.car_colors ?? []);
                setPrice(String(service.price));
                setDescription(service.description ?? '');
                setErrorText(null);
              }}>
                <Text style={{ color: colors.primary, fontWeight: '700' }}>Edit</Text>
              </Pressable>
              <Pressable disabled={archive.isPending} onPress={() => archive.mutate(service.id)}>
                <Text style={{ color: colors.danger, fontWeight: '700' }}>Archive</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {!query.isPending && !query.data?.length ? (
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>No services yet. Add your first service above.</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, gap: 12, paddingBottom: 36 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 21, fontWeight: '800' },
  subtitle: { fontSize: 13, lineHeight: 19 },
  form: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 9, marginTop: 6 },
  label: { fontSize: 13, fontWeight: '800' },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minWidth: 82, paddingHorizontal: 12, borderWidth: 1, borderRadius: 9, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  customCategoryRow: { flexDirection: 'row', gap: 8 },
  customCategoryInput: { flex: 1 },
  addCategory: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' },
  submit: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginTop: 8 },
  service: { borderWidth: 1, borderRadius: 12, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  serviceName: { fontSize: 15, fontWeight: '700' },
});
