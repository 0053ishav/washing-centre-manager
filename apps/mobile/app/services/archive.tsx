import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { getIconEmoji } from '@/constants/icons';

type ArchivedService = {
  id: string;
  name: string;
  vehicle_category: string;
  vehicle_categories: string[];
  car_sizes: string[];
  car_colors: string[];
  price: number;
  description: string | null;
  archived_at: string | null;
  icon_key: string;
};

function categoryLabel(value: string) {
  return value.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

export default function ArchivedServicesScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  const query = useQuery({
    queryKey: ['wash-services-archived', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wash_services')
        .select('id, name, vehicle_category, vehicle_categories, car_sizes, car_colors, price, description, archived_at, icon_key')
        .eq('workspace_id', workspaceId!)
        .not('archived_at', 'is', null)
        .order('archived_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as ArchivedService[];
    },
  });

  const restore = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('wash_services')
        .update({ archived_at: null })
        .eq('id', id)
        .eq('workspace_id', workspaceId!);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['wash-services-archived', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['wash-services-all', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['wash-services', workspaceId] });
    },
  });

  if (activeMembership?.role !== 'owner') {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <Text style={[styles.title, { color: colors.text }]}>Owner access required</Text>
          <Text style={{ color: colors.mutedText }}>Only workspace owners can view archived wash services.</Text>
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
            accessibilityLabel="Go back to wash services"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/services')}
            style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Archived services</Text>
        </View>

        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          Archived services are hidden from new wash entries. Restore one to make it active again.
        </Text>

        {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        {query.error ? <Text style={{ color: colors.danger }}>Couldn’t load archived services.</Text> : null}

        {query.data?.map((service) => {
          const categories = service.vehicle_categories?.length
            ? service.vehicle_categories
            : [service.vehicle_category];
          const applicability = [
            ...categories.map(categoryLabel),
            ...(categories.includes('car') && service.car_sizes?.length
              ? [service.car_sizes.map(categoryLabel).join(', ')]
              : []),
            ...(categories.includes('car') && service.car_colors?.length
              ? [service.car_colors.map(categoryLabel).join(', ')]
              : []),
          ];

          return (
            <View
              key={service.id}
              style={[styles.serviceCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={styles.cardContent}>
                <Text style={styles.serviceIcon}>{getIconEmoji(service.icon_key, '✨')}</Text>
                <View style={styles.serviceDetails}>
                  <Text style={[styles.serviceName, { color: colors.text }]}>{service.name}</Text>
                  <Text style={[styles.meta, { color: colors.mutedText }]}>{applicability.join(' · ')}</Text>
                  {service.description ? (
                    <Text style={[styles.description, { color: colors.mutedText }]}>{service.description}</Text>
                  ) : null}
                  <Text style={[styles.archivedDate, { color: colors.mutedText }]}>
                    Archived {service.archived_at ? new Date(service.archived_at).toLocaleDateString() : ''}
                  </Text>
                </View>
                <View style={styles.cardActions}>
                  <Text style={[styles.price, { color: colors.primary }]}>
                    ₹{Number(service.price).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Restore ${service.name}`}
                    disabled={restore.isPending}
                    onPress={() => restore.mutate(service.id)}
                    style={[styles.restoreButton, { backgroundColor: colors.background, borderColor: colors.border, opacity: restore.isPending ? 0.5 : 1 }]}
                  >
                    <Text style={[styles.restoreIcon, { color: colors.primary }]}>↶</Text>
                    <Text style={[styles.restoreText, { color: colors.primary }]}>Restore</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}

        {!query.isPending && !query.error && !query.data?.length ? (
          <View style={[styles.emptyState, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No archived services</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              Services you archive will appear here. You can restore them whenever needed.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800' },
  container: { flexGrow: 1, padding: 16, gap: 12, paddingBottom: 36 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { flex: 1, fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  serviceCard: { borderWidth: 1, borderRadius: 12, padding: 13 },
  cardContent: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  serviceIcon: { fontSize: 27 },
  serviceDetails: { flex: 1, minWidth: 0, gap: 4 },
  serviceName: { fontSize: 16, fontWeight: '800' },
  meta: { fontSize: 12, fontWeight: '600' },
  description: { fontSize: 12, lineHeight: 17 },
  archivedDate: { fontSize: 11, marginTop: 3 },
  cardActions: { alignItems: 'flex-end', gap: 10 },
  price: { fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] },
  restoreButton: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderWidth: 1, borderRadius: 9 },
  restoreIcon: { fontSize: 18, fontWeight: '800' },
  restoreText: { fontSize: 12, fontWeight: '800' },
  emptyState: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 6, alignItems: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
});
