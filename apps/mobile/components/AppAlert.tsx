import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/theme';

export type AppAlertButton = {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

export type AppAlertConfig = {
  title: string;
  message?: string;
  variant?: 'success' | 'error' | 'warning' | 'info';
  buttons?: AppAlertButton[];
};

type AppAlertProps = {
  alert: AppAlertConfig | null;
  onDismiss: () => void;
};

export function AppAlert({ alert, onDismiss }: AppAlertProps) {
  const { colors } = useAppTheme();

  if (!alert) return null;

  const variant = alert.variant ?? 'info';
  const accent = variant === 'success'
    ? colors.success
    : variant === 'error'
      ? colors.danger
      : variant === 'warning'
        ? colors.warning
        : colors.primary;
  const buttons: AppAlertButton[] = alert.buttons?.length ? alert.buttons : [{ text: 'Done' }];

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.icon, { backgroundColor: accent + '18' }]}>
            <Text style={{ color: accent, fontSize: 23, fontWeight: '900' }}>
              {variant === 'success' ? '✓' : variant === 'error' ? '!' : variant === 'warning' ? '⚠' : 'i'}
            </Text>
          </View>
          <Text style={[styles.title, { color: colors.text }]}>{alert.title}</Text>
          {alert.message ? (
            <Text style={[styles.message, { color: colors.mutedText }]}>{alert.message}</Text>
          ) : null}
          <View style={styles.actions}>
            {buttons.map((button) => {
              const destructive = button.style === 'destructive';
              const cancel = button.style === 'cancel';
              return (
                <Pressable
                  key={button.text}
                  accessibilityRole="button"
                  onPress={() => {
                    onDismiss();
                    button.onPress?.();
                  }}
                  style={[
                    styles.button,
                    buttons.length > 1 && styles.multipleButton,
                    destructive
                      ? { backgroundColor: colors.danger }
                      : cancel
                        ? { backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }
                        : { backgroundColor: colors.primary },
                  ]}
                >
                  <Text style={{
                    color: cancel ? colors.text : colors.onPrimary,
                    fontWeight: '900',
                  }}>
                    {button.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '900', textAlign: 'center' },
  message: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  actions: { width: '100%', flexDirection: 'row', gap: 8, marginTop: 4 },
  button: { minHeight: 44, flex: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  multipleButton: { minWidth: 0 },
});
