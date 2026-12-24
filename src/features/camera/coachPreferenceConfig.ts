import {
  CoachAgeRange,
  CoachEditIntensity,
  CoachGender,
  CoachSceneContext
} from '../../models/coachPreferences';
import { t as globalT, type TranslateFn } from '../../i18n';

export type CoachPreferenceOption<T extends string> = {
  id: T;
  label: string;
};

export const SCENE_CONTEXT_OPTIONS: CoachPreferenceOption<CoachSceneContext>[] = [
  { id: 'travel', label: 'Travel' },
  { id: 'street', label: 'Street' },
  { id: 'cafe', label: 'Cafe' },
  { id: 'beach', label: 'Beach' },
  { id: 'nature', label: 'Nature' },
  { id: 'urban_night', label: 'City Night' },
  { id: 'indoor', label: 'Indoor' },
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'landmark', label: 'Landmark' }
];

export const GENDER_OPTIONS: CoachPreferenceOption<CoachGender>[] = [
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
  { id: 'non_binary', label: 'Non-binary' }
];

export const AGE_RANGE_OPTIONS: CoachPreferenceOption<CoachAgeRange>[] = [
  { id: 'under_18', label: 'Under 18' },
  { id: '18_24', label: '18-24' },
  { id: '25_34', label: '25-34' },
  { id: '35_44', label: '35-44' },
  { id: '45_plus', label: '45+' }
];

export const EDIT_INTENSITY_OPTIONS: CoachPreferenceOption<CoachEditIntensity>[] = [
  { id: 'safe', label: 'Safe' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'aggressive', label: 'Aggressive' }
];

const optionLabel = <T extends string>(
  options: CoachPreferenceOption<T>[],
  value?: T
): string | undefined => options.find(option => option.id === value)?.label;

export function getSceneContextLabel(
  value?: CoachSceneContext,
  t: TranslateFn = globalT
): string | undefined {
  return value ? t(`coachPref.scene.${value}` as const) : undefined;
}

export function getGenderLabel(
  value?: CoachGender,
  t: TranslateFn = globalT
): string | undefined {
  return value ? t(`coachPref.gender.${value}` as const) : undefined;
}

export function getAgeRangeLabel(
  value?: CoachAgeRange,
  t: TranslateFn = globalT
): string | undefined {
  return value ? t(`coachPref.age.${value}` as const) : undefined;
}

export function getEditIntensityLabel(
  value?: CoachEditIntensity,
  t: TranslateFn = globalT
): string | undefined {
  return value ? t(`coachPref.intensity.${value}` as const) : undefined;
}
