import { AuthView } from '@clerk/expo/native-components';

export default function AuthScreen() {
  return <AuthView isDismissible={false} mode="signInOrUp" />;
}
