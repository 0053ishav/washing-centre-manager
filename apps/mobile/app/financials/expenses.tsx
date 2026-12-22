import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAppTheme } from '@/theme';

export default function ExpensesScreen(){
 const router=useRouter();const {colors}=useAppTheme();
 return <SafeAreaView edges={['top']} style={{flex:1,backgroundColor:colors.background}}><ScrollView contentContainerStyle={styles.container}>
  <View style={styles.header}><Pressable onPress={()=>router.back()} style={[styles.back,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={{color:colors.text,fontSize:26}}>‹</Text></Pressable><View style={{flex:1}}><Text style={[styles.title,{color:colors.text}]}>Expenses</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Business costs and operating profit</Text></View></View>
  <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.heading,{color:colors.text}]}>Expense tracking is next</Text><Text style={[styles.sub,{color:colors.mutedText,lineHeight:19}]}>Expense tracking has not been implemented yet. Expense entry, categories, receipt attachments and estimated operating profit will be added in the next implementation phase. Until then, Financials correctly shows “Not recorded” instead of treating revenue as profit.</Text></View>
 </ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({container:{padding:18,gap:14},header:{flexDirection:'row',alignItems:'center',gap:12},back:{width:40,height:40,borderRadius:12,borderWidth:1,alignItems:'center',justifyContent:'center'},title:{fontSize:21,fontWeight:'800'},sub:{fontSize:12},card:{borderWidth:1,borderRadius:15,padding:16,gap:9},heading:{fontSize:16,fontWeight:'800'}});
