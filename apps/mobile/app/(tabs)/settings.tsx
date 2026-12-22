import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme, type ThemePreference } from '@/theme';

const OPTIONS: { value: ThemePreference; label: string; description: string }[] = [
  { value: 'system', label: 'System', description: 'Follow your device appearance.' },
  { value: 'light', label: 'Light', description: 'Always use the light theme.' },
  { value: 'dark', label: 'Dark', description: 'Always use the dark theme.' },
];

export default function SettingsScreen() {
  const { colors, preference, setPreference } = useAppTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
      <Text style={[styles.subtitle, { color: colors.mutedText }]}>
        Choose how Car Wash Manager looks on this device.
      </Text>

      <View style={[styles.options, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {OPTIONS.map((option, index) => {
          const selected = preference === option.value;

          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={option.value}
              onPress={() => void setPreference(option.value)}
              style={[
                styles.option,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              ]}
            >
              <View style={styles.optionCopy}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>{option.label}</Text>
                <Text style={[styles.description, { color: colors.mutedText }]}>{option.description}</Text>
              </View>
              <View style={[styles.radio, { borderColor: selected ? colors.primary : colors.border }]}>
                {selected ? <View style={[styles.radioSelected, { backgroundColor: colors.primary }]} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  title: { fontSize: 26, fontWeight: '800', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 14, lineHeight: 21 },
  options: { borderWidth: 1, borderRadius: 12, overflow: 'hidden', marginTop: 8 },
  option: { minHeight: 76, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionCopy: { flex: 1, gap: 4 },
  optionTitle: { fontSize: 15, fontWeight: '700' },
  description: { fontSize: 13, lineHeight: 18 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { width: 10, height: 10, borderRadius: 5 },
});
