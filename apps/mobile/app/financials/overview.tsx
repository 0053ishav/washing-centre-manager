import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import FinancialsDateFilter from '@/components/FinancialsDateFilter';
import { inRange, money, rangeFromParams, useFinancialData } from '@/components/financials-data';

const methods=['cash','upi','card','other'] as const;
const methodName:Record<string,string>={cash:'Cash',upi:'UPI',card:'Card',other:'Other'};
export default function FinancialOverviewScreen(){
 const router=useRouter(); const params=useLocalSearchParams<{start?:string;end?:string}>();
 const initial=rangeFromParams(params.start,params.end); const [start,setStart]=useState(initial.start); const [end,setEnd]=useState(initial.end);
 const supabase=useSupabase(); const {activeMembership}=useWorkspace(); const {colors}=useAppTheme();
 const query=useFinancialData(supabase,activeMembership?.workspace_id);
 const metrics=useMemo(()=>{
  const washes=(query.data?.washes??[]).filter(w=>w.status==='completed'&&inRange(w.completed_at,start,end));
  const payments=(query.data?.payments??[]).filter(p=>inRange(p.paid_at,start,end)&&!p.reversed_at);
  const revenue=washes.reduce((s,w)=>s+Number(w.price),0);
  const split=methods.map(method=>({method,amount:payments.filter(p=>p.payment_method===method).reduce((s,p)=>s+Number(p.amount),0)}));
  const totalDays=Math.max(1,Math.ceil((end.getTime()-start.getTime())/86400000));
  const bucketCount=Math.min(7,totalDays);
  const days=Array.from({length:bucketCount},(_,i)=>{const offset=Math.floor(i*totalDays/bucketCount);const nextOffset=Math.floor((i+1)*totalDays/bucketCount);const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+offset);const next=new Date(start.getFullYear(),start.getMonth(),start.getDate()+nextOffset);const amount=washes.filter(w=>inRange(w.completed_at,d,next)).reduce((s,w)=>s+Number(w.price),0);return {label:d.toLocaleDateString('en-IN',{day:'numeric',month:'short'}),amount};});
  return {washes,revenue,split,days,average:washes.length?revenue/washes.length:0};
 },[query.data,start,end]);
 const max=Math.max(...metrics.days.map(d=>d.amount),1);
 return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}>
  <ScrollView contentContainerStyle={styles.container}>
   <View style={styles.header}><Pressable onPress={()=>router.back()} style={[styles.back,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={{color:colors.text,fontSize:26}}>‹</Text></Pressable><View style={{flex:1}}><Text style={[styles.title,{color:colors.text}]}>Overview</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Business performance</Text></View></View>
   <FinancialsDateFilter start={start} end={end} onChange={(s,e)=>{setStart(s);setEnd(e);}}/>
   {query.isPending?<ActivityIndicator color={colors.primary}/>:null}
   {query.data?<><View style={styles.metrics}>
    <Metric label="Completed washes" value={String(metrics.washes.length)} colors={colors}/>
    <Metric label="Average per wash" value={money(metrics.average)} colors={colors}/>
    <Metric label="Wash revenue" value={money(metrics.revenue)} colors={colors}/>
   </View>
   <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
    <Text style={[styles.heading,{color:colors.text}]}>Revenue trend</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Completed wash value · selected period</Text>
    <View style={styles.chart}>{metrics.days.map((d,i)=><View key={i} style={styles.barCol}><Text style={[styles.barValue,{color:colors.mutedText}]}>{d.amount?money(d.amount):'–'}</Text><View style={[styles.barTrack,{backgroundColor:colors.background}]}><View style={[styles.bar,{height:`${Math.max(d.amount/max*100,d.amount?5:0)}%`,backgroundColor:colors.primary}]}/></View><Text style={[styles.day,{color:colors.mutedText}]}>{d.label}</Text></View>)}</View>
   </View>
   <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
    <Text style={[styles.heading,{color:colors.text}]}>Collections by payment method</Text>
    {metrics.split.map((item,i)=><View key={item.method} style={[styles.methodRow,i>0&&{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border}]}><Text style={[styles.method,{color:colors.text}]}>{methodName[item.method]}</Text><Text style={[styles.amount,{color:colors.text}]}>{money(item.amount)}</Text></View>)}
   </View></>:null}
  </ScrollView>
 </SafeAreaView>;
}
function Metric({label,value,colors}:{label:string;value:string;colors:ReturnType<typeof useAppTheme>['colors']}){return <View style={[styles.metric,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.sub,{color:colors.mutedText}]}>{label}</Text><Text style={[styles.value,{color:colors.text}]}>{value}</Text></View>}
const styles=StyleSheet.create({container:{padding:18,gap:14,paddingBottom:35},header:{flexDirection:'row',alignItems:'center',gap:12},back:{width:40,height:40,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},title:{fontSize:21,fontWeight:'800'},sub:{fontSize:11},metrics:{flexDirection:'row',gap:8},metric:{flex:1,borderWidth:1,borderRadius:13,padding:10,gap:7},value:{fontSize:15,fontWeight:'900',fontVariant:['tabular-nums']},card:{borderWidth:1,borderRadius:15,padding:14,gap:12},heading:{fontSize:15,fontWeight:'800'},chart:{height:170,flexDirection:'row',alignItems:'flex-end',gap:7},barCol:{flex:1,height:'100%',alignItems:'center',justifyContent:'flex-end',gap:6},barValue:{fontSize:8,fontVariant:['tabular-nums']},barTrack:{height:105,width:'100%',borderRadius:5,justifyContent:'flex-end',overflow:'hidden'},bar:{width:'100%',borderRadius:5},day:{fontSize:9},methodRow:{minHeight:42,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},method:{fontSize:12,fontWeight:'600'},amount:{fontSize:12,fontWeight:'800',fontVariant:['tabular-nums']}});
