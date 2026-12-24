import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowCounterClockwise,
  Check,
  Export,
  Sliders
} from 'phosphor-react-native';

import { getAccentButtonShadow } from '../../constants/theme';
import { OpticalApertureSpinner } from './OpticalApertureSpinner';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';

export type PhotoResultActionDockVariant = 'light' | 'immersive';

interface Props {
  variant?: PhotoResultActionDockVariant;
  busy?: boolean;
  retakeDisabled?: boolean;
  saveDisabled?: boolean;
  shareDisabled?: boolean;
  secondaryLabel?: string;
  onSecondaryPress?: () => void;
  onRetake: () => void;
  onSave: () => void;
  onShare: () => void;
}

/**
 * Version 3 Machined Result Action Dock:
 * 3 or 4 machined buttons (Retake · [Angles/Details] · Share · Solid Accent Save).
 */
export function PhotoResultActionDock({
  variant = 'light',
  busy = false,
  retakeDisabled = false,
  saveDisabled = false,
  shareDisabled = false,
  secondaryLabel,
  onSecondaryPress,
  onRetake,
  onSave,
  onShare
}: Props) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens, controlShadow } = useV3Theme();
  const isImmersive = variant === 'immersive';

  const retakeBlocked = retakeDisabled || busy;
  const saveBlocked = saveDisabled || busy;
  const shareBlocked = shareDisabled || busy;

  const renderMachinedBtn = (
    label: string,
    IconComponent: typeof ArrowCounterClockwise,
    onPress: () => void,
    disabled: boolean
  ) => {
    if (isImmersive) {
      return (
        <Pressable
          key={label}
          accessibilityLabel={label}
          accessibilityRole="button"
          disabled={disabled}
          onPress={onPress}
          style={({ pressed }) => [
            styles.immersiveOuter,
            disabled && styles.disabled,
            pressed && !disabled && styles.pressed
          ]}
        >
          <BlurView intensity={48} tint="dark" style={styles.immersiveInner}>
            <IconComponent size={18} color="#FFFFFF" weight="bold" />
            <Text style={styles.immersiveLabel}>{label}</Text>
          </BlurView>
        </Pressable>
      );
    }

    return (
      <Pressable
        key={label}
        accessibilityLabel={label}
        accessibilityRole="button"
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.machinedBtn,
          {
            backgroundColor: tokens.card,
            borderColor: tokens.cardBorder
          },
          controlShadow,
          disabled && styles.disabled,
          pressed && !disabled && styles.pressed
        ]}
      >
        <IconComponent size={17} color={tokens.text} weight="bold" />
        <Text style={[styles.machinedLabel, { color: tokens.text }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.dockContainer,
        { paddingBottom: Math.max(insets.bottom, 16) }
      ]}
    >
      <View style={styles.row}>
        {renderMachinedBtn(t('common.retake'), ArrowCounterClockwise, onRetake, retakeBlocked)}

        {secondaryLabel && onSecondaryPress
          ? renderMachinedBtn(secondaryLabel, Sliders, onSecondaryPress, busy)
          : null}

        {renderMachinedBtn(t('common.share'), Export, onShare, shareBlocked)}

        <Pressable
          accessibilityLabel={t('dock.saveA11y')}
          accessibilityRole="button"
          disabled={saveBlocked}
          onPress={onSave}
          style={({ pressed }) => [
            styles.saveBtn,
            {
              backgroundColor: tokens.accent
            },
            getAccentButtonShadow(tokens.accent, {
              height: 6,
              opacity: 0.25,
              radius: 12,
              androidElevation: 2
            }),
            saveBlocked && styles.disabled,
            pressed && !saveBlocked && styles.pressed
          ]}
        >
          {busy ? (
            <OpticalApertureSpinner
              size={22}
              color={tokens.onAccent}
              tone="onAccent"
              showOuterRing={false}
            />
          ) : (
            <>
              <Check size={18} color={tokens.onAccent} weight="bold" />
              <Text style={[styles.saveLabel, { color: tokens.onAccent }]}>
                {t('common.save')}
              </Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dockContainer: {
    paddingHorizontal: 16,
    paddingTop: 4
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  machinedBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    gap: 4,
    justifyContent: 'center',
    minHeight: 54,
    paddingVertical: 8
  },
  machinedLabel: {
    fontSize: 11.5,
    fontWeight: '700'
  },
  immersiveOuter: {
    borderRadius: 16,
    flex: 1,
    overflow: 'hidden'
  },
  immersiveInner: {
    alignItems: 'center',
    borderColor: 'rgba(255,255,255,0.22)',
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
    justifyContent: 'center',
    minHeight: 54,
    overflow: 'hidden',
    paddingVertical: 8
  },
  immersiveLabel: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700'
  },
  saveBtn: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    flex: 1,
    gap: 4,
    justifyContent: 'center',
    minHeight: 54,
    paddingVertical: 8
  },
  saveLabel: {
    fontSize: 11.5,
    fontWeight: '800'
  },
  disabled: {
    opacity: 0.45
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }]
  }
});
