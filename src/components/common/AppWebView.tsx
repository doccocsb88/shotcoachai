import { useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { LEGAL_DOCUMENT_MODULES, LEGAL_URLS, type LegalDocumentKey } from '../../constants/legal';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { ScreenNavBar } from './ScreenNavBar';

interface AppWebViewProps {
  title: string;
  documentKey?: LegalDocumentKey;
  url?: string;
  visible: boolean;
  onClose: () => void;
}

type WebViewContent = { uri: string } | { html: string; baseUrl?: string };

async function resolveWebViewContent(documentKey?: LegalDocumentKey, url?: string): Promise<WebViewContent | null> {
  if (documentKey) {
    const asset = Asset.fromModule(LEGAL_DOCUMENT_MODULES[documentKey]);
    await asset.downloadAsync();
    const localUri = asset.localUri ?? asset.uri;
    if (localUri && Platform.OS === 'android') {
      try {
        const html = localUri.startsWith('http')
          ? await fetch(localUri).then(res => res.text())
          : await FileSystem.readAsStringAsync(localUri);
        if (html.trim().length > 0) {
          return { html, baseUrl: 'https://localhost' };
        }
      } catch {
        return { uri: LEGAL_URLS[documentKey] };
      }
    }
    return localUri ? { uri: localUri } : { uri: LEGAL_URLS[documentKey] };
  }

  return url ? { uri: url } : null;
}

export function AppWebView({ title, documentKey, url, visible, onClose }: AppWebViewProps) {
  const insets = useSafeAreaInsets();
  const { tokens } = useV3Theme();
  const [contentSource, setContentSource] = useState<WebViewContent | null>(null);

  useEffect(() => {
    if (!visible) {
      setContentSource(null);
      return;
    }

    let cancelled = false;
    void resolveWebViewContent(documentKey, url).then(resolved => {
      if (!cancelled) {
        setContentSource(resolved);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [documentKey, url, visible]);

  return (
    <Modal animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: tokens.bg, paddingBottom: insets.bottom }]}>
        <ScreenNavBar title={title} leadingLabel="Back" onLeadingPress={onClose} />
        {contentSource ? (
          <WebView
            allowFileAccess
            allowFileAccessFromFileURLs
            originWhitelist={['*']}
            source={contentSource}
            style={[styles.webView, { backgroundColor: tokens.bg }]}
          />
        ) : null}
      </View>
    </Modal>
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
