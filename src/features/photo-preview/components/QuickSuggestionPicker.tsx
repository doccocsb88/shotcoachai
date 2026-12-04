import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AirplaneTilt,
  Aperture,
  Crosshair,
  DeviceMobile,
  FilmSlate,
  GridFour,
  type IconProps,
  Leaf,
  MagnifyingGlassPlus,
  Scales,
  Sparkle,
  UserCircle,
  UserFocus
} from 'phosphor-react-native';

import { colors, radius, shadows } from '../../../constants/theme';
import { PhotoAiTool } from '../../../models/photoAiTool';

const SUGGESTION_ICON_MAP: Record<string, React.ComponentType<IconProps>> = {
  'Professional look': Aperture,
  'Natural detail': Leaf,
  'Sharper photo': MagnifyingGlassPlus,
  'Rule of Thirds': GridFour,
  Symmetrical: Scales,
  'Subject Focus': Crosshair,
  'Centered Portrait': UserFocus,
  'Cinematic Framing': FilmSlate,
  'Social Media Ready': DeviceMobile,
  'Travel Photography': AirplaneTilt,
  'Professional Portrait': UserCircle
};

interface QuickSuggestionPickerProps {
  tool: PhotoAiTool;
  selectedSuggestion: string | null;
  onSelect: (suggestion: string) => void;
}

export function QuickSuggestionPicker({
  tool,
  selectedSuggestion,
  onSelect
}: QuickSuggestionPickerProps) {
  const suggestions = tool.quickSuggestions ?? [];

  if (tool.id === 'enhance_photo' || tool.id === 'better_composition') {
    return (
      <View style={styles.compositionSuggestionGrid}>
        {suggestions.map(suggestion => {
          const selected = selectedSuggestion === suggestion;
          const IconComponent = SUGGESTION_ICON_MAP[suggestion] ?? Sparkle;
          return (
            <Pressable
              accessibilityRole="button"
              key={suggestion}
              onPress={() => onSelect(suggestion)}
              style={({ pressed }) => [
                styles.compositionSuggestionCard,
                selected && styles.compositionSuggestionCardSelected,
                pressed && styles.pressed
              ]}
            >
              <View style={[styles.iconWell, selected && styles.iconWellSelected]}>
                <IconComponent
                  size={20}
                  color={selected ? colors.primary : colors.text}
                  weight="duotone"
                />
              </View>
              <Text
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                numberOfLines={2}
                style={[
                  styles.compositionSuggestionText,
                  selected && styles.compositionSuggestionTextSelected
                ]}
              >
                {suggestion}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={styles.quickSuggestionGrid}>
      {suggestions.map(suggestion => {
        const selected = selectedSuggestion === suggestion;
        return (
          <Pressable
            accessibilityRole="button"
            key={suggestion}
            onPress={() => onSelect(suggestion)}
            style={({ pressed }) => [
              styles.quickSuggestion,
              selected && styles.quickSuggestionSelected,
              pressed && styles.pressed
            ]}
          >
            <Text style={[styles.quickSuggestionText, selected && styles.quickSuggestionTextSelected]}>
              {suggestion}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  compositionSuggestionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16
  },
  compositionSuggestionCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 60,
    paddingHorizontal: 10,
    paddingVertical: 8,
    width: '48%',
    ...shadows.soft
  },
  compositionSuggestionCardSelected: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary
  },
  iconWell: {
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: 12,
    height: 36,
    justifyContent: 'center',
    marginRight: 9,
    width: 36
  },
  iconWellSelected: {
    backgroundColor: colors.white
  },
  compositionSuggestionText: {
    color: colors.text,
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 16
  },
  compositionSuggestionTextSelected: {
    color: colors.primary
  },
  quickSuggestionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16
  },
  quickSuggestion: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 12
  },
  quickSuggestionSelected: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary
  },
  quickSuggestionText: {
    color: colors.text,
    fontSize: 12.5,
    fontWeight: '700'
  },
  quickSuggestionTextSelected: {
    color: colors.primary
  },
  pressed: {
    opacity: 0.72
  }
});
