export type PoseSubjectOverride = 'auto' | 1 | 2;

export interface PoseSceneAnalyzeRequest {
  imageBase64: string;
  mimeType?: string;
  subjectCountHint?: 1 | 2;
}

export interface PoseSceneAnalysisResponse {
  analysisId?: string;
  subjectCount: number;
  detectedPeopleCount?: number;
  primaryLocation: string;
  sceneSlugs: string[];
  environment: 'outdoor' | 'indoor';
  timeOfDay?: string;
  bodyPositions: string[];
  framing?: string;
  cameraAngle?: string;
  styles: string[];
  moods: string[];
  tags: string[];
  presentationHints?: string[];
  sceneSummary: string;
  model?: string;
}

export interface PoseReferenceSession {
  capturedPhotoUri: string;
  analysis: PoseSceneAnalysisResponse;
  initialSubjectOverride: PoseSubjectOverride;
}
