import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ICON_OPTIONS, getIconEmoji, type IconKey } from '@/constants/icons';
import { useAppTheme } from '@/theme';

type Props = {
  value: string;
  onChange: (value: IconKey) => void;
  groups?: Array<'Services' | 'Vehicles'>;
};

export function IconPicker({ value, onChange, groups = ['Services', 'Vehicles'] }: Props) {
  const { colors } = useAppTheme();
  return (
    <View style={{ gap: 10 }}>
      {groups.map((group) => (
        <View key={group} style={{ gap: 7 }}>
          <Text style={[styles.heading, { color: colors.mutedText }]}>{group}</Text>
          <View style={styles.grid}>
            {ICON_OPTIONS.filter((item) => item.group === group).map((item) => {
              const selected = value === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="radio"
                  accessibilityLabel={item.label}
                  accessibilityState={{ checked: selected }}
                  onPress={() => onChange(item.key)}
                  style={[
                    styles.option,
                    {
                      backgroundColor: selected ? colors.primary : colors.background,
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text style={styles.emoji}>{getIconEmoji(item.key)}</Text>
                  <Text numberOfLines={1} style={{ color: selected ? colors.onPrimary : colors.text, fontSize: 10, fontWeight: '700' }}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  option: { width: 76, minHeight: 65, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 3, padding: 5 },
  emoji: { fontSize: 23 },
});
