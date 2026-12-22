import { AuthView } from '@clerk/expo/native-components';
import { Text, View } from 'react-native';

export default function AuthScreen() {
  return (
    <AuthView
      isDismissible={false}
      mode="signInOrUp"
      logo={
        <View
          style={{
            width: '100%',
            alignItems: 'center',
            paddingVertical: 8,
          }}
        >
          <Text
            accessibilityRole="header"
            style={{
              fontSize: 20,
              fontWeight: '700',
              textAlign: 'center',
            }}
          >
            Washing Centre Manager
          </Text>
        </View>
      }
    />
  );
}
