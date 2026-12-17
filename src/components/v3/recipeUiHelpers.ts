import { PhotoRecipe } from '../../models/photoRecipe';
import {
  parseExposureCompensation,
  parseVignette
} from '../../services/photo-recipes/localFilmRecipeParams';

export function getRecipeDisplayTitle(recipe: PhotoRecipe): string {
  return recipe.title ?? recipe.name ?? 'Film Profile';
}

export function getRecipeStockLabel(recipe: PhotoRecipe): string {
  const raw =
    recipe.filmSimulation ??
    recipe.recipeParameters?.filmSimulation?.replace(/\s+inspired$/i, '') ??
    'Optical Film';
  return raw;
}

export function getRecipeDynamicRange(recipe: PhotoRecipe): string {
  const dr = recipe.dynamicRange ?? recipe.recipeParameters?.dynamicRange ?? 'Auto';
  if (/^dr/i.test(dr)) return dr.toUpperCase();
  if (dr.toLowerCase() === 'auto') return 'DR Auto';
  if (dr.toLowerCase() === 'wide') return 'DR400';
  if (dr.toLowerCase() === 'weak') return 'DR200';
  return `DR ${dr}`;
}

export function getRecipeToneSummary(recipe: PhotoRecipe): string {
  const h = recipe.highlight ?? recipe.recipeParameters?.highlight ?? 0;
  const s = recipe.shadow ?? recipe.recipeParameters?.shadow ?? 0;
  const hStr = h > 0 ? `+${h}` : `${h}`;
  const sStr = s > 0 ? `+${s}` : `${s}`;
  return `H${hStr} · S${sStr}`;
}

export function getRecipeWhiteBalanceSummary(recipe: PhotoRecipe): string {
  if (recipe.whiteBalance) {
    const r = recipe.whiteBalance.redShift;
    const b = recipe.whiteBalance.blueShift;
    const rStr = r >= 0 ? `+${r}` : `${r}`;
    const bStr = b >= 0 ? `+${b}` : `${b}`;
    return `${recipe.whiteBalance.mode} · R${rStr}/B${bStr}`;
  }
  return recipe.recipeParameters?.whiteBalance ?? 'Auto · R0/B0';
}

export function getRecipeGrainSummary(recipe: PhotoRecipe): string {
  if (recipe.grain) {
    if (!recipe.grain.enabled || recipe.grain.strength.toLowerCase() === 'off') {
      return 'Off · Crisp';
    }
    return `${recipe.grain.size} · ${recipe.grain.strength}`;
  }
  const g = recipe.recipeParameters?.grain ?? 'Fine';
  return g.charAt(0).toUpperCase() + g.slice(1);
}

export function getRecipeClaritySummary(recipe: PhotoRecipe): string {
  const c = recipe.clarity ?? recipe.recipeParameters?.clarity ?? 0;
  const cStr = c > 0 ? `+${c}` : `${c}`;
  if (c < 0) return `${cStr} · Soft`;
  if (c > 0) return `${cStr} · Crisp`;
  return '0 · Natural';
}

export function getRecipeExposureSummary(recipe: PhotoRecipe): string {
  const ev = parseExposureCompensation(recipe.exposureCompensation);
  if (Math.abs(ev) <= 0.001) {
    return '0 EV · Auto';
  }
  const rounded = Math.round(ev * 10) / 10;
  return `${rounded > 0 ? `+${rounded}` : `${rounded}`} EV`;
}

export function getRecipeVignetteSummary(recipe: PhotoRecipe): string {
  const vig = parseVignette(recipe.vignette);
  if (vig <= 0.001) {
    return 'Off';
  }
  return `${Math.round(vig * 100)}% · Optical`;
}

export function getRecipeSwatches(recipe: PhotoRecipe): [string, string, string] {
  const cat = recipe.category;
  switch (cat) {
    case 'beach':
    case 'coastal':
    case 'ocean':
      return ['#38BDF8', '#E0F2FE', '#D6C7B2'];
    case 'night':
      return ['#1D4ED8', '#60A5FA', '#F59E0B'];
    case 'pastel':
    case 'anime':
      return ['#F472B6', '#FBCFE8', '#94A3B8'];
    case 'portrait':
    case 'lifestyle':
      return ['#FDBA74', '#F5F5F4', '#78716C'];
    case 'nature':
      return ['#10B981', '#A7F3D0', '#78716C'];
    case 'street':
    case 'urban':
    case 'city':
      return ['#D97706', '#FDE68A', '#475569'];
    case 'cafe':
    case 'indoor':
      return ['#B45309', '#FDE68A', '#57534E'];
    case 'mono':
      return ['#18181B', '#71717A', '#E4E4E7'];
    default:
      return ['#60A5FA', '#E2E8F0', '#64748B'];
  }
}

export type RecipeFilterTab =
  | 'all'
  | 'saved'
  | 'daylight'
  | 'portrait'
  | 'street'
  | 'night'
  | 'mono';

export function matchesRecipeFilterTab(
  recipe: PhotoRecipe,
  tab: RecipeFilterTab,
  savedIds?: ReadonlySet<string>
): boolean {
  if (tab === 'all') return true;
  if (tab === 'saved') {
    return Boolean(savedIds?.has(recipe.id));
  }
  if (tab === 'daylight') {
    return ['beach', 'coastal', 'ocean', 'summer', 'nature', 'travel'].includes(recipe.category);
  }
  if (tab === 'portrait') {
    return ['portrait', 'lifestyle', 'pastel', 'cafe', 'indoor'].includes(recipe.category);
  }
  if (tab === 'night') {
    return ['night'].includes(recipe.category);
  }
  if (tab === 'street') {
    return ['street', 'urban', 'city', 'film', 'anime'].includes(recipe.category);
  }
  if (tab === 'mono') {
    return recipe.category === 'mono';
  }
  return true;
}
