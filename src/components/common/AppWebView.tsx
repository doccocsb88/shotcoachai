import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { LEGAL_DOCUMENT_MODULES, LEGAL_URLS, type LegalDocumentKey } from '../../constants/legal';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { ScreenNavBar } from './ScreenNavBar';

interface AppWebViewProps {
  title: string;
  documentKey?: LegalDocumentKey;
  url?: string;
  visible: boolean;
  onClose: () => void;
}

type WebViewContent = { uri: string } | { html: string; baseUrl?: string };

async function resolveBundledLegalContent(documentKey: LegalDocumentKey): Promise<WebViewContent | null> {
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
      return null;
    }
  }

  return localUri ? { uri: localUri } : null;
}

export function AppWebView({ title, documentKey, url, visible, onClose }: AppWebViewProps) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens } = useV3Theme();
  const [contentSource, setContentSource] = useState<WebViewContent | null>(null);
  const fallbackTriggeredRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    fallbackTriggeredRef.current = false;
    if (!visible) {
      setContentSource(null);
      return;
    }

    if (documentKey) {
      setContentSource({ uri: LEGAL_URLS[documentKey] });
      return;
    }

    setContentSource(url ? { uri: url } : null);
  }, [documentKey, url, visible]);

  const handleFallbackToBundled = useCallback(() => {
    if (!documentKey || fallbackTriggeredRef.current) {
      return;
    }
    fallbackTriggeredRef.current = true;
    void resolveBundledLegalContent(documentKey).then(resolved => {
      if (mountedRef.current && resolved) {
        setContentSource(resolved);
      }
    });
  }, [documentKey]);

  return (
    <Modal animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: tokens.bg, paddingBottom: insets.bottom }]}>
        <ScreenNavBar title={title} leadingLabel={t('common.back')} onLeadingPress={onClose} />
        {contentSource ? (
          <WebView
            allowFileAccess
            allowFileAccessFromFileURLs
            originWhitelist={['*']}
            source={contentSource}
            onError={handleFallbackToBundled}
            onHttpError={event => {
              if (event.nativeEvent.statusCode >= 400) {
                handleFallbackToBundled();
              }
            }}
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
