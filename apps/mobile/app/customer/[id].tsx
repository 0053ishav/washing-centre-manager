import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

export default function CustomerHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const supabase = useSupabase();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  const query = useQuery({
    queryKey: ['customer-history', workspaceId, id],
    enabled: Boolean(workspaceId && id),
    queryFn: async () => {
      const [customerResult, vehicleResult, directResult] = await Promise.all([
        supabase.from('customers').select('id,name,phone').eq('workspace_id', workspaceId!).eq('id', id!).maybeSingle(),
        supabase.from('vehicles').select('id,registration_number,vehicle_category,make_model').eq('workspace_id', workspaceId!).eq('customer_id', id!).is('archived_at', null),
        supabase.from('wash_records').select('id,service_name,price,status,created_at,vehicle_category,vehicle_id')
          .eq('workspace_id', workspaceId!).eq('customer_id', id!).order('created_at', { ascending: false }).limit(200),
      ]);
      if (customerResult.error) throw customerResult.error;
      if (vehicleResult.error) throw vehicleResult.error;
      if (directResult.error) throw directResult.error;
      const vehicles = vehicleResult.data ?? [];
      const vehicleIds = vehicles.map(v => v.id);
      let linked: typeof directResult.data = [];
      if (vehicleIds.length) {
        const { data, error } = await supabase.from('wash_records')
          .select('id,service_name,price,status,created_at,vehicle_category,vehicle_id')
          .eq('workspace_id', workspaceId!).in('vehicle_id', vehicleIds)
          .order('created_at', { ascending: false }).limit(200);
        if (error) throw error;
        linked = data ?? [];
      }
      const byId = new Map<string, NonNullable<typeof directResult.data>[number]>();
      for (const wash of directResult.data ?? []) byId.set(wash.id, wash);
      for (const wash of linked) byId.set(wash.id, wash);
      const washes = Array.from(byId.values()).sort((a,b) => new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
      return { customer: customerResult.data, vehicles, washes };
    },
  });

  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={() => void query.refetch()}
        tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={[styles.back,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={{color:colors.text,fontSize:25}}>‹</Text></Pressable>
        <View style={{flex:1,gap:2}}><Text style={[styles.title,{color:colors.text}]}>Customer history</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Previous visits and vehicles</Text></View>
      </View>
      {query.isPending ? <ActivityIndicator color={colors.primary}/> : null}
      {query.error ? <Text style={{color:colors.danger}}>Couldn't load customer history. Pull to refresh.</Text> : null}
      {query.data ? <>
        <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <Text style={[styles.name,{color:colors.text}]}>{query.data.customer?.name ?? 'Customer not found'}</Text>
          <Text style={[styles.sub,{color:colors.mutedText}]}>{query.data.customer?.phone || 'No phone number'}</Text>
          <Text style={[styles.sub,{color:colors.mutedText}]}>{query.data.vehicles.length} saved vehicles · {query.data.washes.length} visits</Text>
        </View>
        <Text style={[styles.section,{color:colors.text}]}>Vehicles</Text>
        {!query.data.vehicles.length ? <Text style={[styles.sub,{color:colors.mutedText}]}>No vehicles linked to this customer.</Text> : null}
        {query.data.vehicles.map(v=><View key={v.id} style={[styles.row,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <Text style={[styles.name,{color:colors.text}]}>{v.registration_number || 'Unregistered vehicle'}</Text>
          <Text style={[styles.sub,{color:colors.mutedText}]}>{(v.vehicle_category || 'Vehicle').toUpperCase()} · {v.make_model || 'Model not added'}</Text>
        </View>)}
        <Text style={[styles.section,{color:colors.text}]}>Visit history</Text>
        {!query.data.washes.length ? <Text style={[styles.sub,{color:colors.mutedText}]}>No visits recorded yet.</Text> : null}
        {query.data.washes.map(w=><Pressable key={w.id} onPress={()=>router.push({pathname:'/wash/[id]',params:{id:w.id}})}
          style={[styles.row,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <View style={{flex:1,gap:4}}><Text style={[styles.name,{color:colors.text}]}>{w.service_name}</Text>
            <Text style={[styles.sub,{color:colors.mutedText}]}>{new Date(w.created_at).toLocaleString('en-IN')} · {(w.vehicle_category || 'Vehicle').toUpperCase()}</Text></View>
          <View style={{alignItems:'flex-end',gap:4}}><Text style={[styles.name,{color:colors.text}]}>₹{Number(w.price).toFixed(0)}</Text>
            <Text style={[styles.sub,{color:colors.primary,fontWeight:'700'}]}>{w.status.replace('_',' ')} ›</Text></View>
        </Pressable>)}
      </> : null}
    </ScrollView>
  </SafeAreaView>;
}
const styles=StyleSheet.create({container:{flexGrow:1,padding: 16,gap:12,paddingBottom:35},header:{flexDirection:'row',alignItems:'center',gap:11},back:{width:40,height:40,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},title:{fontSize: 24, fontWeight: '800'},sub:{fontSize:11,lineHeight:17},card:{borderWidth:1,borderRadius: 12,padding:14,gap:5},section:{fontSize:15,fontWeight:'800',marginTop:4},row:{borderWidth:1,borderRadius:12,padding:12,gap:4},name:{fontSize:13,fontWeight:'800'}});
