import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme';

export type CompletionPaymentMethod = 'cash' | 'upi' | 'card';

type Props = {
  visible: boolean;
  washLabel?: string;
  loading?: boolean;
  onClose: () => void;
  onConfirm: (paid: boolean, method: CompletionPaymentMethod) => void;
};

const methods: Array<{ value: CompletionPaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
];

export default function CompleteWashModal({ visible, washLabel, loading = false, onClose, onConfirm }: Props) {
  const { colors } = useAppTheme();
  const [paid, setPaid] = useState(false);
  const [method, setMethod] = useState<CompletionPaymentMethod>('cash');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.text }]}>Complete wash</Text>
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>
            {washLabel ? `Mark ${washLabel} as completed. Was the payment received?` : 'Was the payment received for this wash?'}
          </Text>
          <View style={styles.options}>
            <Pressable onPress={() => setPaid(true)} style={[styles.option, { backgroundColor: paid ? colors.primary : colors.background, borderColor: paid ? colors.primary : colors.border }]}>
              <Text style={{ color: paid ? colors.onPrimary : colors.text, fontWeight: '800' }}>Paid</Text>
            </Pressable>
            <Pressable onPress={() => setPaid(false)} style={[styles.option, { backgroundColor: !paid ? colors.primary : colors.background, borderColor: !paid ? colors.primary : colors.border }]}>
              <Text style={{ color: !paid ? colors.onPrimary : colors.text, fontWeight: '800' }}>Not paid</Text>
            </Pressable>
          </View>
          {paid ? (
            <View style={{ gap: 8 }}>
              <Text style={[styles.methodLabel, { color: colors.text }]}>Payment method</Text>
              <View style={styles.options}>
                {methods.map((item) => {
                  const selected = method === item.value;
                  return (
                    <Pressable key={item.value} onPress={() => setMethod(item.value)} style={[styles.method, { backgroundColor: selected ? colors.primary : colors.background, borderColor: selected ? colors.primary : colors.border }]}>
                      <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700', fontSize: 12 }}>{item.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
          <View style={styles.actions}>
            <Pressable disabled={loading} onPress={onClose} style={[styles.cancel, { borderColor: colors.border }]}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Keep open</Text>
            </Pressable>
            <Pressable disabled={loading} onPress={() => onConfirm(paid, method)} style={[styles.confirm, { backgroundColor: colors.primary, opacity: loading ? 0.6 : 1 }]}>
              <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>{loading ? 'Saving…' : 'Complete wash'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 22 },
  card: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 15 },
  title: { fontSize: 19, fontWeight: '900' },
  subtitle: { fontSize: 13, lineHeight: 19 },
  options: { flexDirection: 'row', gap: 8 },
  option: { flex: 1, minHeight: 45, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  methodLabel: { fontSize: 12, fontWeight: '800' },
  method: { flex: 1, minHeight: 40, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 9, marginTop: 2 },
  cancel: { flex: 1, minHeight: 45, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  confirm: { flex: 1.3, minHeight: 45, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
