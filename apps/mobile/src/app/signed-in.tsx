// Where Google's sign-in page lands when it sends the person back to the app. The keys are read by the sign-in call itself;
// this screen only makes sure the link opens somewhere real.
import { Redirect } from 'expo-router';

export default function SignedIn() {
  return <Redirect href="/" />;
}
