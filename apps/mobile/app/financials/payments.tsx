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
 const methods=['cash','upi','card','other'].map(method=>({method,amount:valid.filter(p=>p.payment_method===method).reduce((s,p)=>s+Number(p.amount),0)}));
 const PaymentRow=({payment,reversal=false}:{payment:typeof payments[number];reversal?:boolean})=><Pressable onPress={()=>router.push(`/wash/${payment.wash_record_id}`)} style={[styles.row,{backgroundColor:colors.surface,borderColor:colors.border}]}>
  <View style={{flex:1,gap:4}}><Text style={[styles.method,{color:colors.text}]}>{methodName[payment.payment_method]}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>{date(payment.paid_at)}</Text>{reversal?<Text style={{color:colors.danger,fontSize:10,fontWeight:'700'}}>Reversed · {payment.reversal_reason||'No reason supplied'}</Text>:null}</View>
  <View style={{alignItems:'flex-end',gap:4}}><Text style={[styles.amount,{color:reversal?colors.danger:colors.text}]}>{reversal?'−':''}{money(Number(payment.amount))}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Open wash ›</Text></View>
 </Pressable>;
 return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}><ScrollView contentContainerStyle={styles.container}>
  <View style={styles.header}><Pressable onPress={()=>router.back()} style={[styles.back,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={{color:colors.text,fontSize:26}}>‹</Text></Pressable><View style={{flex:1}}><Text style={[styles.title,{color:colors.text}]}>Payments</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Money received in this period</Text></View></View>
  <FinancialsDateFilter start={start} end={end} onChange={(s,e)=>{setStart(s);setEnd(e);}}/>
  {query.isPending?<ActivityIndicator color={colors.primary}/>:null}
  {query.data?<><View style={[styles.total,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.sub,{color:colors.mutedText}]}>Net collections</Text><Text style={[styles.totalValue,{color:colors.text}]}>{money(collected)}</Text><Text style={[styles.sub,{color:colors.mutedText}]}>{valid.length} successful payments · {money(reversed.reduce((s,p)=>s+Number(p.amount),0))} reversed</Text></View>
   <Text style={[styles.section,{color:colors.text}]}>Payment method breakdown</Text>
   <View style={styles.methodGrid}>{methods.map(m=><View key={m.method} style={[styles.methodCard,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.sub,{color:colors.mutedText}]}>{methodName[m.method]}</Text><Text style={[styles.methodAmount,{color:colors.text}]}>{money(m.amount)}</Text></View>)}</View>
   <Text style={[styles.section,{color:colors.text}]}>Collections</Text>
   {!valid.length?<Text style={[styles.empty,{color:colors.mutedText}]}>No successful payments in this date range.</Text>:null}
   {valid.map(p=><PaymentRow key={p.id} payment={p}/>)}
   <Text style={[styles.section,{color:colors.text}]}>Reversed payments</Text>
   {!reversed.length?<Text style={[styles.empty,{color:colors.mutedText}]}>No reversed payments in this date range.</Text>:null}
   {reversed.map(p=><PaymentRow key={p.id} payment={p} reversal/>)}
  </>:null}
 </ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({container:{padding:18,gap:12,paddingBottom:35},header:{flexDirection:'row',alignItems:'center',gap:12},back:{width:40,height:40,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},title:{fontSize:21,fontWeight:'800'},sub:{fontSize:11},total:{borderWidth:1,borderRadius:15,padding:15,gap:5},totalValue:{fontSize:28,fontWeight:'900',fontVariant:['tabular-nums']},section:{fontSize:15,fontWeight:'800',marginTop:5},methodGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},methodCard:{width:'48%',flexGrow:1,borderWidth:1,borderRadius:12,padding:11,gap:5},methodAmount:{fontSize:14,fontWeight:'900',fontVariant:['tabular-nums']},row:{borderWidth:1,borderRadius:13,padding:13,flexDirection:'row',alignItems:'center',gap:10},method:{fontSize:13,fontWeight:'800'},amount:{fontSize:14,fontWeight:'900',fontVariant:['tabular-nums']},empty:{fontSize:12,padding:14}});
