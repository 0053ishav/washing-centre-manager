import { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { money, useFinancialData } from '@/components/financials-data';

export default function FinancialOutstandingScreen(){
 const router=useRouter();const supabase=useSupabase();const {activeMembership}=useWorkspace();const {colors}=useAppTheme();const query=useFinancialData(supabase,activeMembership?.workspace_id);
 const rows=useMemo(()=>{
  const data=query.data;if(!data)return [];
  const paid=new Map<string,number>();for(const p of data.payments)if(!p.reversed_at)paid.set(p.wash_record_id,(paid.get(p.wash_record_id)??0)+Number(p.amount));
  const customer=new Map(data.customers.map(c=>[c.id,c]));
  return data.washes.filter(w=>w.status==='completed').map(w=>({wash:w,due:Math.max(Number(w.price)-(paid.get(w.id)??0),0),customer:w.customer_id?customer.get(w.customer_id):undefined})).filter(x=>x.due>0.009).sort((a,b)=>b.due-a.due);
 },[query.data]);
 const total=rows.reduce((s,r)=>s+r.due,0);
 return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}><ScrollView contentContainerStyle={styles.container}>
  <View style={styles.header}><Pressable onPress={()=>router.back()} style={[styles.back,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={{color:colors.text,fontSize:26}}>‹</Text></Pressable><View style={{flex:1}}><Text style={[styles.title,{color:colors.text}]}>Outstanding</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Unpaid completed washes · all time</Text></View></View>
  {query.isPending?<ActivityIndicator color={colors.primary}/>:null}
  {query.data?<><View style={[styles.total,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.sub,{color:colors.mutedText}]}>Total outstanding</Text><Text style={[styles.totalValue,{color:colors.danger}]}>{money(total)}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>{rows.length} unpaid washes</Text></View>
   {!rows.length?<Text style={[styles.empty,{color:colors.mutedText}]}>No outstanding balances. All completed washes are paid.</Text>:null}
   {rows.map(({wash,due,customer})=><Pressable key={wash.id} onPress={()=>router.push(`/wash/${wash.id}`)} style={[styles.row,{backgroundColor:colors.surface,borderColor:colors.border}]}>
    <View style={{flex:1,gap:4}}><Text style={[styles.name,{color:colors.text}]}>{customer?.name||'Walk-in customer'}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>{wash.service_name} · {wash.completed_at?new Date(wash.completed_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'Completed wash'}</Text>{customer?.phone?<Text style={[styles.sub,{color:colors.mutedText}]}>{customer.phone}</Text>:null}</View>
    <View style={{alignItems:'flex-end',gap:4}}><Text style={[styles.amount,{color:colors.danger}]}>{money(due)}</Text><Text style={[styles.sub,{color:colors.primary,fontWeight:'700'}]}>Record payment ›</Text></View>
   </Pressable>)}
  </>:null}
 </ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({container:{padding:18,gap:12,paddingBottom:35},header:{flexDirection:'row',alignItems:'center',gap:12},back:{width:40,height:40,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},title:{fontSize:21,fontWeight:'800'},sub:{fontSize:11},total:{borderWidth:1,borderRadius:15,padding:15,gap:5},totalValue:{fontSize:28,fontWeight:'900',fontVariant:['tabular-nums']},row:{borderWidth:1,borderRadius:13,padding:13,flexDirection:'row',alignItems:'center',gap:10},name:{fontSize:13,fontWeight:'800'},amount:{fontSize:15,fontWeight:'900',fontVariant:['tabular-nums']},empty:{fontSize:12,padding:14}});
