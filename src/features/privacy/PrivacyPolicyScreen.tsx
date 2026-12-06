import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { ScreenNavBar } from '../../components/common/ScreenNavBar';
import { useV3Theme } from '../../core/store/studioThemeStore';

interface Props {
  onBack: () => void;
}

const privacyPolicyUrl = 'https://google.com';

export function PrivacyPolicyScreen({ onBack }: Props) {
  const { tokens } = useV3Theme();

  return (
    <View style={[styles.root, { backgroundColor: tokens.bg }]}>
      <ScreenNavBar title="Privacy Policy" leadingLabel="Back" onLeadingPress={onBack} />
      <WebView source={{ uri: privacyPolicyUrl }} style={[styles.webView, { backgroundColor: tokens.bg }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  webView: {
    flex: 1
  }
});
