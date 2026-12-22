import { AuthView } from '@clerk/expo/native-components';
import { Image } from 'react-native';

export default function AuthScreen() {
  return (
    <AuthView
      isDismissible={false}
      mode="signInOrUp"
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
