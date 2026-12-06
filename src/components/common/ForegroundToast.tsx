import { Platform, StyleSheet, Text, View } from 'react-native';

import { useV3Theme } from '../../core/store/studioThemeStore';

interface Props {
  message?: string;
  subtitle?: string;
}

const isIOS = Platform.OS === 'ios';

export function ForegroundToast({
  message = 'Creating your photo...',
  subtitle = 'Please keep this screen open until your result is ready.'
}: Props) {
  const { tokens, cardShadow } = useV3Theme();

  return (
    <View
      pointerEvents="none"
      style={[
        styles.toast,
        {
          backgroundColor: tokens.card,
          borderColor: tokens.cardBorder
        },
        cardShadow
      ]}
    >
      <View style={styles.textContainer}>
        <Text
          style={[styles.message, { color: tokens.text }]}
          numberOfLines={isIOS ? 1 : undefined}
          adjustsFontSizeToFit={isIOS}
        >
          {message}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.subtitle, { color: tokens.muted }]}
            numberOfLines={isIOS ? 2 : undefined}
            adjustsFontSizeToFit={isIOS}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: {
    alignItems: 'center',
    alignSelf: 'center',
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'column',
    maxWidth: '95%',
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  textContainer: {
    alignItems: 'center',
    gap: 2
  },
  message: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
    textAlign: 'center'
  },
  subtitle: {
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
    textAlign: 'center'
  }
});
