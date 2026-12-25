#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <React/RCTViewManager.h>

@interface RCT_EXTERN_MODULE(CameraOrientationModule, RCTEventEmitter)

RCT_EXTERN_METHOD(getCurrentOrientation:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end

@interface RCT_EXTERN_MODULE(LiveFilmCameraViewManager, RCTViewManager)

RCT_EXPORT_VIEW_PROPERTY(recipeParams, NSDictionary)
RCT_EXPORT_VIEW_PROPERTY(facing, NSString)
RCT_EXPORT_VIEW_PROPERTY(flash, NSString)
RCT_EXPORT_VIEW_PROPERTY(zoom, NSNumber)
RCT_EXPORT_VIEW_PROPERTY(exposureBias, NSNumber)
RCT_EXPORT_VIEW_PROPERTY(active, BOOL)
RCT_EXPORT_VIEW_PROPERTY(cropToPreview, BOOL)
RCT_EXPORT_VIEW_PROPERTY(subjectDetection, BOOL)
RCT_EXPORT_VIEW_PROPERTY(onSubjects, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onCameraReady, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onCameraError, RCTDirectEventBlock)

@end

@interface RCT_EXTERN_MODULE(LiveFilmCameraModule, NSObject)

RCT_EXTERN_METHOD(capturePhoto:(nonnull NSNumber *)reactTag
                  flash:(NSString *)flash
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(focusAtPoint:(nonnull NSNumber *)reactTag
                  x:(nonnull NSNumber *)x
                  y:(nonnull NSNumber *)y
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
