import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookmarkSimple, Check, Crown, X } from 'phosphor-react-native';

import { Screen } from '../../components/common/Screen';
import { DoubleBezel } from '../../components/v3/DoubleBezel';
import { IslandButton } from '../../components/v3/IslandButton';
import {
  getRecipeClaritySummary,
  getRecipeDisplayTitle,
  getRecipeDynamicRange,
  getRecipeExposureSummary,
  getRecipeGrainSummary,
  getRecipeStockLabel,
  getRecipeSwatches,
  getRecipeToneSummary,
  getRecipeVignetteSummary,
  getRecipeWhiteBalanceSummary
} from '../../components/v3/recipeUiHelpers';
import { SubHeader } from '../../components/v3/SubHeader';
import { monoFont, radius } from '../../constants/theme';
import { useV3Theme } from '../../core/store/studioThemeStore';
import { useI18n } from '../../i18n';
import { triggerControlHaptic } from '../camera/cameraHaptics';
import { PhotoRecipe } from '../../models/photoRecipe';
import {
  parseExposureCompensation,
  parseVignette
} from '../../services/photo-recipes/localFilmRecipeParams';
import { shouldUseLocalFilmEngine } from '../../services/photo-recipes/localFilmRecipeService';
import { UserAccessState, UserManager } from '../../services/user/UserManager';
import { useRecipeSavedStore } from './recipeSavedStore';

interface Props {
  recipe: PhotoRecipe;
  onBack: () => void;
  onGenerate: (recipe: PhotoRecipe) => void | Promise<void>;
  onShootWithRecipe?: (recipe: PhotoRecipe) => void;
  onOpenPaywall?: () => void;
  showGenerateAction?: boolean;
  asSheet?: boolean;
  onClose?: () => void;
}

/**
 * Screen 10 · Film Recipe EXIF Spec Sheet:
 * Double-Bezel Sample Frame + 2x3 Optical Camera Dial Spec Grid + Identity Lock + Dual CTA.
 */
export function RecipeDetailScreen({
  recipe,
  onBack,
  onGenerate,
  onShootWithRecipe,
  onOpenPaywall,
  showGenerateAction = true,
  asSheet = false,
  onClose
}: Props) {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { tokens, cardShadow, controlShadow, prefHaptic } = useV3Theme();
  const [_accessState, setAccessState] = useState<UserAccessState>(UserManager.getState());
  const savedIds = useRecipeSavedStore(state => state.savedIds);
  const hydrateSaved = useRecipeSavedStore(state => state.hydrate);
  const toggleSaved = useRecipeSavedStore(state => state.toggleSaved);

  useEffect(() => {
    void hydrateSaved();
  }, [hydrateSaved]);

  useEffect(() => {
    const unsubscribe = UserManager.subscribe(setAccessState);
    return unsubscribe;
  }, []);

  const isSaved = savedIds.includes(recipe.id);

  const handleToggleSave = useCallback(() => {
    triggerControlHaptic(prefHaptic);
    toggleSaved(recipe.id);
  }, [prefHaptic, recipe.id, toggleSaved]);

  const title = getRecipeDisplayTitle(recipe);
  const stock = getRecipeStockLabel(recipe);
  const dr = getRecipeDynamicRange(recipe);
  const wb = getRecipeWhiteBalanceSummary(recipe);
  const tone = getRecipeToneSummary(recipe);
  const grain = getRecipeGrainSummary(recipe);
  const clarity = getRecipeClaritySummary(recipe);
  const swatches = getRecipeSwatches(recipe);
  const moodDescription =
    recipe.description ??
    recipe.mood ??
    recipe.subtitle ??
    'Curated analog color profile with natural skin roll-off.';

  const isLocalEngine = shouldUseLocalFilmEngine();
  const isLocked = isLocalEngine
    ? UserManager.isLocalFilmLockedForExport(recipe.id)
    : !UserManager.canUseAiRecipe(recipe.id);

  const dials: Array<[string, string]> = [
    ['FILM STOCK', stock],
    ['DYNAMIC RANGE', dr],
    ['WHITE BALANCE', wb],
    ['TONE CURVE', tone],
    ['GRAIN', grain],
    ['CLARITY', clarity]
  ];
  const evVal = parseExposureCompensation(recipe.exposureCompensation);
  const vigVal = parseVignette(recipe.vignette);
  if (Math.abs(evVal) > 0.001 || vigVal > 0.001) {
    dials.push(
      ['EXPOSURE', getRecipeExposureSummary(recipe)],
      ['VIGNETTE', getRecipeVignetteSummary(recipe)]
    );
  }

  const handleApplyPress = () => {
    if (isLocked && onOpenPaywall) {
      onOpenPaywall();
      return;
    }
    void onGenerate(recipe);
  };

  const handleShootPress = () => {
    if (isLocked && onOpenPaywall) {
      onOpenPaywall();
      return;
    }
    if (onShootWithRecipe) {
      onShootWithRecipe(recipe);
      return;
    }
    void onGenerate(recipe);
  };

  const content = (
    <View
      style={[
        asSheet ? styles.sheetContainer : styles.root,
        { backgroundColor: tokens.bg }
      ]}
    >
      {asSheet ? (
        <View style={[styles.sheetHeader, { borderBottomColor: tokens.cardBorder }]}>
          <View style={styles.sheetTitleCol}>
            <Text numberOfLines={1} style={[styles.sheetTitle, { color: tokens.text }]}>
              {title}
            </Text>
            <Text style={[styles.sheetStockSub, { color: tokens.muted }]}>
              {stock.toUpperCase()}
            </Text>
          </View>
          <View style={styles.sheetHeaderActions}>
            <Pressable
              accessibilityLabel={isSaved ? `Remove ${title} from saved` : `Save ${title}`}
              accessibilityRole="button"
              accessibilityState={{ selected: isSaved }}
              onPress={handleToggleSave}
              style={({ pressed }) => [
                styles.closeButton,
                isSaved
                  ? {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  : {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                !isSaved && controlShadow,
                pressed && styles.pressed
              ]}
            >
              <BookmarkSimple
                size={16}
                color={isSaved ? tokens.accentText : tokens.text}
                weight={isSaved ? 'fill' : 'bold'}
              />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              onPress={onClose ?? onBack}
              style={({ pressed }) => [
                styles.closeButton,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.cardBorder
                },
                pressed && styles.pressed
              ]}
            >
              <X size={16} color={tokens.text} weight="bold" />
            </Pressable>
          </View>
        </View>
      ) : (
        <SubHeader
          title={title}
          subtitle={stock.toUpperCase()}
          onBack={onBack}
          rightSlot={
            <Pressable
              accessibilityLabel={isSaved ? `Remove ${title} from saved` : `Save ${title}`}
              accessibilityRole="button"
              accessibilityState={{ selected: isSaved }}
              onPress={handleToggleSave}
              style={({ pressed }) => [
                styles.bookmarkBtn,
                isSaved
                  ? {
                      backgroundColor: tokens.accentSoft,
                      borderColor: tokens.accentBorder
                    }
                  : {
                      backgroundColor: tokens.card,
                      borderColor: tokens.cardBorder
                    },
                !isSaved && controlShadow,
                pressed && styles.pressed
              ]}
            >
              <BookmarkSimple
                size={18}
                color={isSaved ? tokens.accentText : tokens.text}
                weight={isSaved ? 'fill' : 'bold'}
              />
            </Pressable>
          }
        />
      )}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 12 }
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Double-Bezel Sample Frame */}
        <DoubleBezel coreStyle={styles.sampleCore}>
          <View style={styles.sampleStage}>
            {recipe.thumbnail ? (
              <Image
                source={recipe.thumbnail}
                style={styles.sampleImage}
                resizeMode="cover"
              />
            ) : null}

            <View style={styles.swatchOverlayPill}>
              {swatches.map((hex, i) => (
                <View
                  key={`${recipe.id}-detail-sw-${i}`}
                  style={[styles.swatchDot, { backgroundColor: hex }]}
                />
              ))}
              <Text style={styles.swatchDrText}>{dr}</Text>
            </View>
          </View>

          <Text style={[styles.moodText, { color: tokens.muted }]}>
            {moodDescription}
          </Text>
        </DoubleBezel>

        {/* 2x3 Optical Camera Dial Spec Grid */}
        <View style={styles.dialSection}>
          <Text style={[styles.dialSectionHeader, { color: tokens.muted }]}>
            {t('films.dialParams')}
          </Text>

          <View style={styles.dialGrid}>
            {dials.map(([label, val]) => (
              <View
                key={label}
                style={[
                  styles.dialCell,
                  {
                    backgroundColor: tokens.card,
                    borderColor: tokens.cardBorder
                  },
                  cardShadow
                ]}
              >
                <Text style={[styles.dialLabel, { color: tokens.muted }]}>
                  {label}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[styles.dialValue, { color: tokens.text }]}
                >
                  {val}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Identity Safety Guarantee */}
        <View
          style={[
            styles.safetyCard,
            {
              backgroundColor: tokens.chipBg,
              borderColor: tokens.chipBorder
            }
          ]}
        >
          <View
            style={[
              styles.safetyCheckCircle,
              {
                backgroundColor: tokens.accentSoft,
                borderColor: tokens.accentBorder
              }
            ]}
          >
            <Check size={13} color={tokens.accentText} weight="bold" />
          </View>
          <Text style={[styles.safetyCopy, { color: tokens.muted }]}>
            {t('films.identityNote')}
          </Text>
        </View>

        {/* Dual Action CTA Row */}
        {showGenerateAction ? (
          <View style={styles.ctaRow}>
            <Pressable
              accessibilityRole="button"
              onPress={handleApplyPress}
              style={({ pressed }) => [
                styles.secondaryCta,
                {
                  backgroundColor: tokens.chipBg,
                  borderColor: tokens.chipBorder
                },
                pressed && styles.pressed
              ]}
            >
              {isLocked ? (
                <Crown size={14} color={tokens.accentText} weight="fill" />
              ) : null}
              <Text style={[styles.secondaryCtaText, { color: tokens.text }]}>
                {isLocked ? 'PRO Lock' : 'Apply Photo'}
              </Text>
            </Pressable>

            <View style={styles.primaryCtaCol}>
              <IslandButton
                compact
                title={isLocked ? t('common.upgrade') : t('films.shootWithRecipe')}
                onPress={handleShootPress}
              />
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );

  if (asSheet) {
    return content;
  }

  return <Screen scroll={false}>{content}</Screen>;
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  sheetContainer: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    flex: 1,
    overflow: 'hidden'
  },
  sheetHeader: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13
  },
  sheetTitleCol: {
    flex: 1,
    marginRight: 10
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800'
  },
  sheetStockSub: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2
  },
  sheetHeaderActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8
  },
  closeButton: {
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36
  },
  bookmarkBtn: {
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44
  },
  scroll: {
    flex: 1
  },
  scrollContent: {
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 6
  },
  sampleCore: {
    gap: 10,
    padding: 9
  },
  sampleStage: {
    backgroundColor: '#000000',
    borderCurve: 'continuous',
    borderRadius: 16,
    height: 194,
    overflow: 'hidden',
    position: 'relative'
  },
  sampleImage: {
    height: '100%',
    width: '100%'
  },
  swatchOverlayPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.66)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    borderWidth: 1,
    bottom: 10,
    flexDirection: 'row',
    gap: 5,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    position: 'absolute'
  },
  swatchDot: {
    borderColor: 'rgba(255,255,255,0.45)',
    borderRadius: 6,
    borderWidth: 1,
    height: 12,
    width: 12
  },
  swatchDrText: {
    color: '#FFFFFF',
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 3
  },
  moodText: {
    fontSize: 12.5,
    lineHeight: 18,
    paddingHorizontal: 4
  },
  dialSection: {
    gap: 8
  },
  dialSectionHeader: {
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4
  },
  dialGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  dialCell: {
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
    padding: 12,
    width: '48.6%'
  },
  dialLabel: {
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700'
  },
  dialValue: {
    fontFamily: monoFont,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    fontWeight: '800'
  },
  safetyCard: {
    alignItems: 'center',
    borderCurve: 'continuous',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    padding: 12
  },
  safetyCheckCircle: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    height: 24,
    justifyContent: 'center',
    width: 24
  },
  safetyCopy: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 8
  },
  secondaryCta: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flex: 5,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 12
  },
  secondaryCtaText: {
    fontSize: 12.5,
    fontWeight: '800'
  },
  primaryCtaCol: {
    flex: 7
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }]
  }
});
