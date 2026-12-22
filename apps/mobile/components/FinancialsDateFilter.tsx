import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme';
import { SymbolView } from 'expo-symbols';
import { dateLabel } from '@/components/financials-data';

type Props = {
  start: Date;
  end: Date;
  onChange: (start: Date, end: Date) => void;
};

const DAY = 24 * 60 * 60 * 1000;
function dayStart(date: Date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
function monthLabel(date: Date) { return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); }

export default function FinancialsDateFilter({ start, end, onChange }: Props) {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(dayStart(start));
  const [draftStart, setDraftStart] = useState(start);
  const [draftEnd, setDraftEnd] = useState(end);
  const [selectingEnd, setSelectingEnd] = useState(false);
  const today = dayStart(new Date());
  const chips = ['Today', '7 Days', '30 Days', 'This Month', 'Custom'];
  const active = useMemo(() => {
    const s = dayStart(start).getTime(), e = dayStart(end).getTime();
    if (s === today.getTime() && e === today.getTime() + DAY) return 'Today';
    if (s === today.getTime() - 6 * DAY && e === today.getTime() + DAY) return '7 Days';
    if (s === today.getTime() - 29 * DAY && e === today.getTime() + DAY) return '30 Days';
    if (s === new Date(today.getFullYear(), today.getMonth(), 1).getTime() && e === today.getTime() + DAY) return 'This Month';
    return 'Custom';
  }, [start, end, today]);
  const setQuick = (chip: string) => {
    const endDate = new Date(today.getTime() + DAY);
    if (chip === 'Today') onChange(today, endDate);
    if (chip === '7 Days') onChange(new Date(today.getTime() - 6 * DAY), endDate);
    if (chip === '30 Days') onChange(new Date(today.getTime() - 29 * DAY), endDate);
    if (chip === 'This Month') onChange(new Date(today.getFullYear(), today.getMonth(), 1), endDate);
    if (chip === 'Custom') { setDraftStart(start); setDraftEnd(new Date(end.getTime() - DAY)); setMonth(dayStart(start)); setSelectingEnd(false); setOpen(true); }
  };
  const chooseDate = (date: Date) => {
    if (!selectingEnd) {
      setDraftStart(date); setDraftEnd(date); setSelectingEnd(true);
    } else if (date.getTime() < draftStart.getTime()) {
      setDraftStart(date); setDraftEnd(date);
    } else {
      setDraftEnd(date);
    }
  };
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: offset + count }, (_, i) => i < offset ? null : new Date(month.getFullYear(), month.getMonth(), i - offset + 1));
  return (
    <>
      <Pressable onPress={() => { setDraftStart(start); setDraftEnd(new Date(end.getTime() - DAY)); setMonth(dayStart(start)); setSelectingEnd(false); setOpen(true); }} style={[styles.rangeButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <SymbolView name={{ ios: "calendar", android: "calendar_month", web: "calendar_month" }} tintColor={colors.primary} size={17} />
        <Text style={[styles.rangeText, { color: colors.text }]}>{dateLabel(start, end)}</Text>
        <Text style={{ color: colors.mutedText }}>⌄</Text>
      </Pressable>
      <ScrollView horizontal style={styles.chipScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {chips.map(chip => <Pressable key={chip} onPress={() => setQuick(chip)} style={[styles.chip, { backgroundColor: active === chip ? colors.primary : colors.surface, borderColor: active === chip ? colors.primary : colors.border }]}><Text style={{ color: active === chip ? colors.onPrimary : colors.text, fontSize: 11, fontWeight: '700' }}>{chip}</Text></Pressable>)}
      </ScrollView>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.sheetHead}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>Choose date range</Text>
                <Text style={{ color: colors.mutedText, fontSize: 11 }}>{selectingEnd ? 'Select end date' : 'Select start date'}</Text>
              </View>
              <Pressable onPress={() => setOpen(false)}><Text style={{ color: colors.mutedText, fontSize: 22 }}>×</Text></Pressable>
            </View>
            <View style={styles.monthRow}>
              <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Text style={{ color: colors.text, fontSize: 20 }}>‹</Text></Pressable>
              <Text style={{ color: colors.text, fontWeight: '800' }}>{monthLabel(month)}</Text>
              <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Text style={{ color: colors.text, fontSize: 20 }}>›</Text></Pressable>
            </View>
            <View style={styles.calendarGrid}>
              {['M','T','W','T','F','S','S'].map((d,i) => <Text key={d+i} style={[styles.weekday, { color: colors.mutedText }]}>{d}</Text>)}
              {cells.map((date,i) => {
                if (!date) return <View key={`blank-${i}`} style={styles.dayCell}/>;
                const t=dayStart(date).getTime(), s=dayStart(draftStart).getTime(), e=dayStart(draftEnd).getTime();
                const selected=t===s || t===e, between=t>s && t<e;
                return <Pressable key={date.toISOString()} onPress={() => chooseDate(date)} style={[styles.dayCell, selected && { backgroundColor: colors.primary }, between && { backgroundColor: colors.background }]}><Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: selected ? '800' : '500' }}>{date.getDate()}</Text></Pressable>;
              })}
            </View>
            <Text style={{ color: colors.mutedText, fontSize: 11 }}>From {draftStart.toLocaleDateString('en-IN')} · To {draftEnd.toLocaleDateString('en-IN')}</Text>
            <Pressable onPress={() => { onChange(dayStart(draftStart), new Date(dayStart(draftEnd).getTime()+DAY)); setOpen(false); }} style={[styles.apply, { backgroundColor: colors.primary }]}><Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Apply date range</Text></Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  rangeButton:{height:42,borderWidth:1,borderRadius:11,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:9},
  rangeText:{flex:1,fontSize:12,fontWeight:'700',fontVariant:['tabular-nums']},
  chipScroll:{height:44,flexGrow:0,flexShrink:0},
  chips:{gap:7,paddingVertical:2,alignItems:'center'},
  chip:{height:38,paddingHorizontal:12,borderRadius:20,borderWidth:1,alignItems:'center',justifyContent:'center'},
  overlay:{flex:1,backgroundColor:'rgba(0,0,0,0.45)',justifyContent:'flex-end'},
  sheet:{borderTopLeftRadius:22,borderTopRightRadius:22,borderWidth:1,padding:18,paddingBottom:30,gap:15},
  sheetHead:{flexDirection:'row',alignItems:'center'},
  sheetTitle:{fontSize:18,fontWeight:'800'},
  monthRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:8},
  calendarGrid:{flexDirection:'row',flexWrap:'wrap'},
  weekday:{width:'14.285%',textAlign:'center',fontSize:11,fontWeight:'700',paddingVertical:7},
  dayCell:{width:'14.285%',height:40,alignItems:'center',justifyContent:'center',borderRadius:10},
  apply:{height:46,borderRadius:12,alignItems:'center',justifyContent:'center'},
});
