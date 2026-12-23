import { useMemo } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { money, useFinancialData } from '@/components/financials-data';

type DueWash={id:string;service_name:string;completed_at:string|null;due:number};
type DueGroup={key:string;name:string;phone:string|null;total:number;washes:DueWash[]};

export default function FinancialOutstandingScreen(){
 const router=useRouter();const supabase=useSupabase();const {activeMembership}=useWorkspace();const {colors}=useAppTheme();const query=useFinancialData(supabase,activeMembership?.workspace_id);
 const groups=useMemo(()=>{
  const data=query.data;if(!data)return [] as DueGroup[];
  const paid=new Map<string,number>();for(const p of data.payments)if(!p.reversed_at)paid.set(p.wash_record_id,(paid.get(p.wash_record_id)??0)+Number(p.amount));
  const customer=new Map(data.customers.map(c=>[c.id,c]));
  const map=new Map<string,DueGroup>();
  for(const wash of data.washes.filter(w=>w.status!=='cancelled')){
   const due=Math.max(Number(wash.price)-(paid.get(wash.id)??0),0);if(due<=0.009)continue;
   const customerId=wash.customer_id??(wash.vehicle_id?data.vehicleCustomerIds[wash.vehicle_id]:undefined);
   const linked=customerId?customer.get(customerId):undefined;
   const key=linked?linked.id:`walkin-${wash.id}`;
   let group=map.get(key);
   if(!group){group={key,name:linked?.name||'Walk-in customer',phone:linked?.phone||null,total:0,washes:[]};map.set(key,group);}
   group.total+=due;group.washes.push({id:wash.id,service_name:wash.service_name,completed_at:wash.completed_at,due});
  }
  return Array.from(map.values()).sort((a,b)=>b.total-a.total);
 },[query.data]);
 const total=groups.reduce((s,g)=>s+g.total,0);const count=groups.reduce((s,g)=>s+g.washes.length,0);
 return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}><ScrollView contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={() => void query.refetch()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
  <View style={styles.header}><Pressable onPress={()=>router.back()} style={[styles.back,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={{color:colors.text,fontSize:26}}>‹</Text></Pressable><View style={{flex:1}}><Text style={[styles.title,{color:colors.text}]}>Outstanding</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Unpaid open and completed washes · all time</Text></View></View>
  {query.isPending?<ActivityIndicator color={colors.primary}/>:null}
  {query.data?<><View style={[styles.total,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.sub,{color:colors.mutedText}]}>Total outstanding</Text><Text style={[styles.totalValue,{color:colors.danger}]}>{money(total)}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>{count} unpaid washes · {groups.length} customers / walk-ins</Text></View>
   {!groups.length?<Text style={[styles.empty,{color:colors.mutedText}]}>No outstanding balances. All open and completed washes are paid.</Text>:null}
   {groups.map(group=><View key={group.key} style={[styles.group,{backgroundColor:colors.surface,borderColor:colors.border}]}>
    <View style={styles.groupHead}><View style={{flex:1,gap:3}}><Text style={[styles.name,{color:colors.text}]}>{group.name}</Text>{group.phone?<Text style={[styles.sub,{color:colors.mutedText}]}>{group.phone}</Text>:null}<Text style={[styles.sub,{color:colors.mutedText}]}>{group.washes.length} unpaid {group.washes.length===1?'wash':'washes'}</Text></View><Text style={[styles.groupTotal,{color:colors.danger}]}>{money(group.total)}</Text></View>
    {group.washes.map(wash=><Pressable key={wash.id} onPress={()=>router.push(`/wash/${wash.id}`)} style={[styles.washRow,{borderTopColor:colors.border}]}>
     <View style={{flex:1,gap:3}}><Text style={[styles.washName,{color:colors.text}]}>{wash.service_name}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>{wash.completed_at?new Date(wash.completed_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'Completed wash'}</Text></View>
     <View style={{alignItems:'flex-end',gap:3}}><Text style={[styles.amount,{color:colors.text}]}>{money(wash.due)}</Text><Text style={{color:colors.primary,fontSize:10,fontWeight:'700'}}>Record payment ›</Text></View>
    </Pressable>)}
   </View>)}
  </>:null}
 </ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({container:{padding: 16,gap:12,paddingBottom:35},header:{flexDirection:'row',alignItems:'center',gap:12},back:{width:40,height:40,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},title:{fontSize: 24, fontWeight: '800'},sub:{fontSize:11},total:{borderWidth:1,borderRadius: 12,padding:15,gap:5},totalValue:{fontSize:28,fontWeight:'900',fontVariant:['tabular-nums']},group:{borderWidth:1,borderRadius: 12,paddingHorizontal:13,paddingTop:12,overflow:'hidden'},groupHead:{flexDirection:'row',alignItems:'center',gap:10,paddingBottom:10},name:{fontSize:13,fontWeight:'800'},groupTotal:{fontSize:15,fontWeight:'900',fontVariant:['tabular-nums']},washRow:{minHeight:57,borderTopWidth:StyleSheet.hairlineWidth,flexDirection:'row',alignItems:'center',gap:10,paddingVertical:9},washName:{fontSize:12,fontWeight:'700'},amount:{fontSize:13,fontWeight:'900',fontVariant:['tabular-nums']},empty:{fontSize:12,padding:14}});
