#import <Foundation/Foundation.h>
#import <Vision/Vision.h>
#import <AppKit/AppKit.h>
int main(int argc, const char *argv[]) {
    @autoreleasepool {
        for (int i = 1; i < argc; i++) {
            NSString *path = [NSString stringWithUTF8String:argv[i]];
            NSURL *url = [NSURL fileURLWithPath:path];
            VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithURL:url options:@{}];
            VNRecognizeTextRequest *req = [[VNRecognizeTextRequest alloc] init];
            req.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
            req.usesLanguageCorrection = YES;
            NSError *err = nil;
            BOOL ok = [handler performRequests:@[req] error:&err];
            printf("===== %s ok=%d err=%s count=%lu\n", argv[i], ok, err?[[err description] UTF8String]:"none", (unsigned long)req.results.count);
            for (VNRecognizedTextObservation *o in req.results) {
                VNRecognizedText *c = [[o topCandidates:1] firstObject];
                if (c) printf("[y=%.2f x=%.2f] %s\n", o.boundingBox.origin.y, o.boundingBox.origin.x, [c.string UTF8String]);
            }
            fflush(stdout);
        }
    }
    return 0;
}
