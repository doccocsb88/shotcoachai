import { PhotoAiToolId } from '../../models/photoAiTool';

export const toolPromptTags: Record<PhotoAiToolId, string[]> = {
  ai_coach: ['Pose', 'Framing', 'Lighting'],
  enhance_photo: ['Professional', 'Natural', 'Detail'],
  better_composition: ['Framing', 'Balance', 'Subject placement'],
  light_color: ['Lighting', 'Exposure', 'Tone'],
  restore_color: ['Color', 'Saturation', 'Skin tone'],
  upscale: ['Clarity', 'Sharpness', '2K/4K'],
  background_boost: ['Background', 'Depth', 'Scenery'],
  replace_background: ['New scene', 'Subject safe', 'Realistic'],
  remove_object: ['Cleanup', 'Object removal', 'Natural fill'],
  expand_frame: ['Outpaint', 'More space', 'Composition'],
  smooth_skin: ['Portrait', 'Skin texture', 'Natural retouch'],
  photo_recipe: ['Film look', 'Color', 'Mood']
};
