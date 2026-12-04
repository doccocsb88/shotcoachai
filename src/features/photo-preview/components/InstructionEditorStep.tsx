import { Image, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '../../../components/common/PrimaryButton';
import { CrownLockIcon } from '../../../components/icons/CrownLockIcon';
import { colors, radius, shadows } from '../../../constants/theme';
import { PhotoAiTool } from '../../../models/photoAiTool';
import { toolPromptTags } from '../photoPreviewConfig';
import { QuickSuggestionPicker } from './QuickSuggestionPicker';

interface InstructionEditorStepProps {
  tool: PhotoAiTool;
  photoUri?: string;
  instruction: string;
  selectedQuickSuggestion: string | null;
  isToolLocked: boolean;
  onInstructionChange: (value: string) => void;
  onSelectQuickSuggestion: (suggestion: string) => void;
  onGenerate: () => void;
}

export function InstructionEditorStep({
  tool,
  photoUri,
  instruction,
  selectedQuickSuggestion,
  isToolLocked,
  onInstructionChange,
  onSelectQuickSuggestion,
  onGenerate
}: InstructionEditorStepProps) {
  return (
    <>
      <ScrollView
        contentContainerStyle={styles.instructionsContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.instructionsIntroCard}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.photoThumb} resizeMode="cover" />
          ) : null}
          <View style={styles.introTextCol}>
            <Text style={styles.instructionsDetail}>{tool.detail}</Text>
            <View style={styles.toolTagRow}>
              {toolPromptTags[tool.id].map(tag => (
                <Text key={tag} style={styles.toolTag}>{tag}</Text>
              ))}
            </View>
          </View>
        </View>

        <Text style={styles.fieldLabel}>Quick suggestions</Text>
        <QuickSuggestionPicker
          selectedSuggestion={selectedQuickSuggestion}
          tool={tool}
          onSelect={onSelectQuickSuggestion}
        />

        <Text style={styles.fieldLabel}>Or describe it</Text>
        <View style={styles.inputWrap}>
          <TextInput
            multiline
            maxLength={200}
            onChangeText={onInstructionChange}
            placeholder={tool.instructionPlaceholder ?? 'Describe what you want to achieve...'}
            placeholderTextColor={colors.textTertiary}
            style={styles.instructionInput}
            textAlignVertical="top"
            value={instruction}
          />
          <Text style={styles.inputCounter}>{instruction.length}/200</Text>
        </View>
      </ScrollView>

      <View style={styles.actions}>
        <PrimaryButton
          title="Generate"
          icon={isToolLocked ? <CrownLockIcon color={colors.white} size={20} /> : undefined}
          onPress={onGenerate}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  instructionsContent: {
    paddingBottom: 28,
    paddingHorizontal: 20,
    paddingTop: 14
  },
  instructionsIntroCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
    padding: 12,
    ...shadows.soft
  },
  photoThumb: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    height: 82,
    width: 68
  },
  introTextCol: {
    flex: 1,
    gap: 8
  },
  instructionsDetail: {
    color: colors.textMuted,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 19
  },
  toolTagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6
  },
  toolTag: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.pill,
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    overflow: 'hidden',
    paddingHorizontal: 9,
    paddingVertical: 4
  },
  fieldLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
    marginTop: 4
  },
  inputWrap: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    minHeight: 144,
    padding: 16,
    ...shadows.soft
  },
  instructionInput: {
    color: colors.text,
    flex: 1,
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 20,
    minHeight: 98
  },
  inputCounter: {
    alignSelf: 'flex-end',
    color: colors.textTertiary,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '700'
  },
  actions: {
    backgroundColor: colors.background,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingBottom: Platform.OS === 'ios' ? 12 : 10,
    paddingHorizontal: 20,
    paddingTop: 10
  }
});
