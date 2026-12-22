import { AuthView } from '@clerk/expo/native-components';
import { Image } from 'react-native';

const AUTH_VIEW_CONFIG = {
  mode: 'signInOrUp' as const,
  isDismissible: false,
};

export function ClerkAuthView() {
  return (
    <AuthView
      {...AUTH_VIEW_CONFIG}
      logo={
        <Image
          source={require('../../assets/images/icon.png')}
          accessibilityLabel="Washing Centre Manager app logo"
          resizeMode="contain"
          style={{
            width: 56,
            height: 56,
            alignSelf: 'center',
          }}
        />
      }
    />
  );
}
