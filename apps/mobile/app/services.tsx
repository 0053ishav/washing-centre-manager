import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

type Category = 'car' | 'bike' | 'other';
type CarSize = 'small' | 'big';
type CarColor = 'white' | 'black' | 'other';
type Service = {
  id: string;
  name: string;
  vehicle_category: Category;
  car_size: CarSize | null;
  car_color: CarColor | null;
  price: number;
  description: string | null;
};

const CATEGORIES: Category[] = ['car', 'bike', 'other'];
const SIZES: { value: CarSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'big', label: 'Big' },
];
const COLORS: { value: CarColor; label: string }[] = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'other', label: 'Other' },
];

export default function ServicesScreen() {
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('car');
  const [carSize, setCarSize] = useState<CarSize | null>(null);
  const [carColor, setCarColor] = useState<CarColor | null>(null);
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setCategory('car');
    setCarSize(null);
    setCarColor(null);
    setPrice('');
    setDescription('');
    setEditingId(null);
    setErrorText(null);
  };

  const query = useQuery({
    queryKey: ['wash-services-all', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wash_services')
        .select('id, name, vehicle_category, car_size, car_color, price, description')
        .eq('workspace_id', workspaceId!)
        .is('archived_at', null)
        .order('vehicle_category')
        .order('name');
      if (error) throw error;
      return (data ?? []) as Service[];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!workspaceId) throw new Error('No active workspace.');
      if (!name.trim()) throw new Error('Enter a service name.');
      if (!price.trim()) throw new Error('Enter the service price.');
      const amount = Number(price);
      if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter a valid price.');
      if (category === 'car' && (!carSize || !carColor)) {
        throw new Error('Choose both car size and colour.');
      }

      const values = {
        name: name.trim(),
        vehicle_category: category,
        car_size: category === 'car' ? carSize : null,
        car_color: category === 'car' ? carColor : null,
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
    onError: (error) => setErrorText(error instanceof Error ? error.message : 'Could not save service.'),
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

  const chooseCategory = (next: Category) => {
    setCategory(next);
    if (next !== 'car') {
      setCarSize(null);
      setCarColor(null);
    }
  };

  const renderOption = <T extends string>(
    value: T,
    selected: T | null,
    label: string,
    onSelect: (value: T) => void,
  ) => (
    <Pressable
      key={value}
      onPress={() => onSelect(value)}
      style={[
        styles.choice,
        {
          backgroundColor: selected === value ? colors.primary : colors.background,
          borderColor: selected === value ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={{ color: selected === value ? colors.onPrimary : colors.text, fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );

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
        <Text style={[styles.title, { color: colors.text }]}>Wash services</Text>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          Create each service and set its counter price. Car services have separate size and colour variants.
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

          <Text style={[styles.label, { color: colors.text }]}>Vehicle category</Text>
          <View style={styles.choices}>
            {CATEGORIES.map((item) => renderOption(item, category, item.toUpperCase(), chooseCategory))}
          </View>

          {category === 'car' ? (
            <>
              <Text style={[styles.label, { color: colors.text }]}>Car size</Text>
              <View style={styles.choices}>
                {SIZES.map((item) => renderOption(item.value, carSize, item.label, setCarSize))}
              </View>
              <Text style={[styles.label, { color: colors.text }]}>Car colour</Text>
              <View style={styles.choices}>
                {COLORS.map((item) => renderOption(item.value, carColor, item.label, setCarColor))}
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
        {query.data?.map((service) => {
          const variant = service.vehicle_category === 'car' && service.car_size && service.car_color
            ? `${service.car_size === 'small' ? 'Small' : 'Big'} · ${service.car_color === 'other' ? 'Other colour' : service.car_color[0].toUpperCase() + service.car_color.slice(1)}`
            : service.vehicle_category.toUpperCase();
          return (
            <View key={service.id} style={[styles.service, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.serviceName, { color: colors.text }]}>{service.name}</Text>
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>{variant} · ₹{Number(service.price).toFixed(2)}</Text>
                {service.description ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>{service.description}</Text> : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                <Pressable onPress={() => {
                  setEditingId(service.id);
                  setName(service.name);
                  setCategory(service.vehicle_category);
                  setCarSize(service.car_size);
                  setCarColor(service.car_color);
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
          );
        })}
        {!query.isPending && !query.data?.length ? (
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>No services yet. Add your first service above.</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, gap: 12, paddingBottom: 36 },
  title: { fontSize: 25, fontWeight: '800' },
  subtitle: { fontSize: 13, lineHeight: 19 },
  form: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 9, marginTop: 6 },
  label: { fontSize: 13, fontWeight: '800' },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  choices: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, borderWidth: 1, borderRadius: 9, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  submit: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginTop: 8 },
  service: { borderWidth: 1, borderRadius: 12, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  serviceName: { fontSize: 15, fontWeight: '700' },
});
