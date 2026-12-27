export { ModelProviderManager, detectHardwareAcceleration, MODULE_CONTRACT as AI_MODEL_CONTRACT } from './model-provider.js';
export { MediaPipeObjectProvider } from './mediapipe-provider.js';
export {
  COCO_GROUP_MAP,
  SUPPORTED_COCO_CATEGORIES,
  resolveCategoryGroup,
  formatCategoryLabel,
  normalizeFrameDetections,
  computeFrameCounters,
  MODULE_CONTRACT as CLASSIFIER_CONTRACT,
} from './category-classifier.js';
export { ObjectDetectionEngine, MODULE_CONTRACT } from './object-detection-engine.js';
export { DetectionOverlayRenderer, projectNormalizedBox, MODULE_CONTRACT as OVERLAY_CONTRACT } from './detection-overlay.js';
export { DetectionAnalyticsEngine, MODULE_CONTRACT as ANALYTICS_CONTRACT } from './detection-analytics.js';
