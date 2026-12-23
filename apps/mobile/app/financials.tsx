import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import FinancialsDateFilter from '@/components/FinancialsDateFilter';
import { inRange, money, useFinancialData } from '@/components/financials-data';

function startOfMonth() { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); }
function endToday() { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()+1); }

export default function FinancialsScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const [start, setStart] = useState(startOfMonth);
  const [end, setEnd] = useState(endToday);
  const query = useFinancialData(supabase, workspaceId);

  const summary = useMemo(() => {
    const data = query.data;
    if (!data) return { revenue:0, count:0, collected:0, due:0, unpaid:0, collectionPercent:0, expenseTotal:0, profit:0 };
    const completed = data.washes.filter(w => w.status === 'completed' && inRange(w.completed_at,start,end));
    const expenseTotal = data.expenses.filter(expense => inRange(expense.spent_at,start,end)).reduce((sum,expense)=>sum+Number(expense.amount),0);
    const revenue = completed.reduce((sum,w)=>sum+Number(w.price),0);
    const paymentsInRange = data.payments.filter(p=>inRange(p.paid_at,start,end));
    const grossCollected = paymentsInRange.reduce((sum,p)=>sum+Number(p.amount),0);
    const reversedInRange = data.payments.filter(p=>inRange(p.reversed_at,start,end)).reduce((sum,p)=>sum+Number(p.amount),0);
    const collected = grossCollected - reversedInRange;
    const paymentByWash = new Map<string,number>();
    for (const p of data.payments) if (!p.reversed_at) paymentByWash.set(p.wash_record_id,(paymentByWash.get(p.wash_record_id)??0)+Number(p.amount));
    const completedAll = data.washes.filter(w=>w.status==='completed');
    const dueByWash = completedAll.map(w=>Math.max(Number(w.price)-(paymentByWash.get(w.id)??0),0));
    const due = dueByWash.reduce((sum,n)=>sum+n,0);
    const unpaid = dueByWash.filter(n=>n>0.009).length;
    const completedIds = new Set(completed.map(w=>w.id));
    const paidForSelectedWashes = data.payments.filter(p=>completedIds.has(p.wash_record_id) && !p.reversed_at).reduce((sum,p)=>sum+Number(p.amount),0);
    return { revenue, count:completed.length, collected, due, unpaid, collectionPercent:revenue>0?Math.min(paidForSelectedWashes/revenue*100,100):0, expenseTotal, profit:revenue-expenseTotal };
  },[query.data,start,end]);

  const nav = [
    { title:'Overview', detail:'Wash count, average, revenue trend and payment split', icon:'▥', path:'/financials/overview' },
    { title:'Payments', detail:'Collections, methods and reversed payments', icon:'₹', path:'/financials/payments' },
    { title:'Outstanding', detail:'Customer dues and unpaid wash balances', icon:'◷', path:'/financials/outstanding' },
    { title:'Expenses', detail:'Record and review business costs', icon:'＋', path:'/financials/expenses' },
  ] as const;

  return (
    <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}>
      <ScrollView contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={query.isRefetching&&!query.isPending} onRefresh={()=>void query.refetch()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface}/>}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={()=>router.canGoBack()?router.back():router.replace('/(tabs)')} style={[styles.back,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={{color:colors.text,fontSize:28,lineHeight:30}}>‹</Text></Pressable>
          <View style={{flex:1,gap:2}}><Text style={[styles.title,{color:colors.text}]}>Financials</Text><Text style={[styles.subtitle,{color:colors.mutedText}]}>Your business at a glance</Text></View>
        </View>
        <FinancialsDateFilter start={start} end={end} onChange={(s,e)=>{setStart(s);setEnd(e);}}/>
        {query.isPending?<ActivityIndicator color={colors.primary} style={{marginTop:24}}/>:null}
        {query.error?<View style={[styles.error,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={{color:colors.danger,fontWeight:'700'}}>Couldn't load financial data.</Text><Pressable onPress={()=>void query.refetch()}><Text style={{color:colors.primary,fontWeight:'800'}}>Try again</Text></Pressable></View>:null}
        {query.data?<>
          <View style={styles.grid}>
            <Kpi label="Wash Revenue" value={money(summary.revenue)} hint={`${summary.count} ${summary.count===1?'wash':'washes'} completed`} colors={colors}/>
            <Kpi label="Collected" value={money(summary.collected)} hint={`${Math.round(summary.collectionPercent)}% of selected washes paid`} tone="green" colors={colors}/>
            <Kpi label="Outstanding" value={money(summary.due)} hint={`${summary.unpaid} unpaid washes · all time`} tone="amber" colors={colors}/>
            <View style={[styles.kpi,{backgroundColor:colors.surface,borderColor:colors.border}]}>
              <Text style={[styles.kpiLabel,{color:colors.mutedText}]}>Expenses / Profit</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.kpiValue,{color:colors.text}]}>{money(summary.expenseTotal)}</Text>
              <Text numberOfLines={2} style={[styles.kpiHint,{color:colors.mutedText}]}>{summary.expenseTotal>0?'Estimated profit '+money(summary.profit):'No expenses recorded yet'}</Text>
              <Pressable onPress={()=>router.push({pathname:'/financials/expenses',params:{start:start.toISOString(),end:end.toISOString()}})} style={styles.addBadge}><Text style={{color:colors.primary,fontSize:11,fontWeight:'800'}}>＋ Manage</Text></Pressable>
            </View>
          </View>
          <Text style={[styles.sectionTitle,{color:colors.text}]}>Financial sections</Text>
          <View style={[styles.navList,{backgroundColor:colors.surface,borderColor:colors.border}]}>
            {nav.map((item,index)=><Pressable key={item.title} onPress={()=>router.push({pathname:item.path as any,params:{start:start.toISOString(),end:end.toISOString()}})} style={[styles.navRow,index>0&&{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:colors.border}]}>
              <View style={[styles.navIcon,{backgroundColor:colors.background,borderColor:colors.border}]}><SymbolView name={{ ios: item.title === "Overview" ? "chart.bar.xaxis" : item.title === "Payments" ? "creditcard" : item.title === "Outstanding" ? "clock" : "receipt", android: item.title === "Overview" ? "bar_chart" : item.title === "Payments" ? "payments" : item.title === "Outstanding" ? "schedule" : "receipt_long", web: item.title === "Overview" ? "bar_chart" : item.title === "Payments" ? "payments" : item.title === "Outstanding" ? "schedule" : "receipt_long" }} tintColor={colors.primary} size={19} /></View>
              <View style={{flex:1,gap:3}}><Text style={[styles.navTitle,{color:colors.text}]}>{item.title}</Text><Text style={[styles.navDetail,{color:colors.mutedText}]}>{item.detail}</Text></View>
              <Text style={{color:colors.mutedText,fontSize:22}}>›</Text>
            </Pressable>)}
          </View>
        </>:null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Kpi({label,value,hint,tone,colors}:{label:string;value:string;hint:string;tone?:'green'|'amber';colors:ReturnType<typeof useAppTheme>['colors']}) {
  const accent=tone==='green'?'#16834A':tone==='amber'?'#B7791F':colors.text;
  return <View style={[styles.kpi,{backgroundColor:colors.surface,borderColor:colors.border}]}>
    <Text style={[styles.kpiLabel,{color:colors.mutedText}]}>{label}</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.kpiValue,{color:accent}]}>{value}</Text>
    <Text numberOfLines={2} style={[styles.kpiHint,{color:colors.mutedText}]}>{hint}</Text>
  </View>;
}

const styles=StyleSheet.create({
 container:{flexGrow:1,padding: 16,paddingBottom:28,gap:13},
 header:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:2},
 back:{width:40,height:40,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},
 title:{fontSize: 24, fontWeight: '800'},subtitle:{fontSize:11},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:10},
 kpi:{width:'47%',flexGrow:1,minHeight:100,borderWidth:1,borderRadius: 12,padding:12,gap:7},
 kpiLabel:{fontSize:11,fontWeight:'700'},kpiValue:{fontSize:20,fontWeight:'900',fontVariant:['tabular-nums']},kpiHint:{fontSize:10,lineHeight:14},
 addBadge:{alignSelf:'flex-start',paddingHorizontal:9,paddingVertical:5,borderRadius:20,backgroundColor:colorsTransparent()},
 sectionTitle:{fontSize:15,fontWeight:'800',marginTop:2},
 navList:{borderWidth:1,borderRadius: 12,overflow:'hidden'},
 navRow:{minHeight:58,paddingHorizontal:12,paddingVertical:9,flexDirection:'row',alignItems:'center',gap:11},
 navIcon:{width:38,height:38,borderRadius:11,borderWidth:1,alignItems:'center',justifyContent:'center'},
 navTitle:{fontSize:13,fontWeight:'800'},navDetail:{fontSize:10,lineHeight:14,flex:1},
 error:{borderWidth:1,borderRadius:12,padding:14,gap:8},
});
function colorsTransparent(){return 'rgba(22,163,74,0.10)';}
