import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import FinancialsDateFilter from '@/components/FinancialsDateFilter';
import { inRange, money, rangeFromParams, useFinancialData } from '@/components/financials-data';

const methodName:Record<string,string>={cash:'Cash',upi:'UPI',card:'Card',other:'Other'};
function date(value:string){return new Date(value).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});}
export default function FinancialPaymentsScreen(){
 const router=useRouter();const params=useLocalSearchParams<{start?:string;end?:string}>();const initial=rangeFromParams(params.start,params.end);
 const [start,setStart]=useState(initial.start);const [end,setEnd]=useState(initial.end);const supabase=useSupabase();const {activeMembership}=useWorkspace();const {colors}=useAppTheme();
 const query=useFinancialData(supabase,activeMembership?.workspace_id);
 const payments=useMemo(()=> (query.data?.payments??[]).filter(p=>inRange(p.paid_at,start,end)).sort((a,b)=>new Date(b.paid_at).getTime()-new Date(a.paid_at).getTime()),[query.data,start,end]);
 const valid=payments.filter(p=>!p.reversed_at);const reversed=payments.filter(p=>!!p.reversed_at);const collected=valid.reduce((s,p)=>s+Number(p.amount),0);
 return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}><ScrollView contentContainerStyle={styles.container}>
  <View style={styles.header}><Pressable onPress={()=>router.back()} style={[styles.back,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={{color:colors.text,fontSize:26}}>‹</Text></Pressable><View style={{flex:1}}><Text style={[styles.title,{color:colors.text}]}>Payments</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Money received in this period</Text></View></View>
  <FinancialsDateFilter start={start} end={end} onChange={(s,e)=>{setStart(s);setEnd(e);}}/>
  {query.isPending?<ActivityIndicator color={colors.primary}/>:null}
  {query.data?<><View style={[styles.total,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.sub,{color:colors.mutedText}]}>Net collections</Text><Text style={[styles.totalValue,{color:colors.text}]}>{money(collected)}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>{valid.length} successful payments · {money(reversed.reduce((s,p)=>s+Number(p.amount),0))} reversed</Text></View>
   <Text style={[styles.section,{color:colors.text}]}>Payment history</Text>
   {!payments.length?<Text style={[styles.empty,{color:colors.mutedText}]}>No payments in this date range.</Text>:null}
   {payments.map(p=><Pressable key={p.id} onPress={()=>router.push(`/wash/${p.wash_record_id}`)} style={[styles.row,{backgroundColor:colors.surface,borderColor:colors.border}]}>
    <View style={{flex:1,gap:4}}><Text style={[styles.method,{color:colors.text}]}>{methodName[p.payment_method]}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>{date(p.paid_at)}</Text>{p.reversed_at?<Text style={{color:colors.danger,fontSize:10,fontWeight:'700'}}>Reversed · {p.reversal_reason||'No reason supplied'}</Text>:null}</View>
    <View style={{alignItems:'flex-end',gap:4}}><Text style={[styles.amount,{color:p.reversed_at?colors.danger:colors.text}]}>{p.reversed_at?'−':''}{money(Number(p.amount))}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Open wash ›</Text></View>
   </Pressable>)}
  </>:null}
 </ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({container:{padding:18,gap:12,paddingBottom:35},header:{flexDirection:'row',alignItems:'center',gap:12},back:{width:40,height:40,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},title:{fontSize:21,fontWeight:'800'},sub:{fontSize:11},total:{borderWidth:1,borderRadius:15,padding:15,gap:5},totalValue:{fontSize:28,fontWeight:'900',fontVariant:['tabular-nums']},section:{fontSize:15,fontWeight:'800',marginTop:5},row:{borderWidth:1,borderRadius:13,padding:13,flexDirection:'row',alignItems:'center',gap:10},method:{fontSize:13,fontWeight:'800'},amount:{fontSize:14,fontWeight:'900',fontVariant:['tabular-nums']},empty:{fontSize:12,padding:14}});
