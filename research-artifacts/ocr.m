#import <Foundation/Foundation.h>
#import <Vision/Vision.h>
#import <AppKit/AppKit.h>

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        for (int i = 1; i < argc; i++) {
            NSString *path = [NSString stringWithUTF8String:argv[i]];
            NSImage *img = [[NSImage alloc] initWithContentsOfFile:path];
            if (!img) { printf("ERR load %s\n", argv[i]); continue; }
            NSData *tiff = [img TIFFRepresentation];
            NSBitmapImageRep *rep = [NSBitmapImageRep imageRepWithData:tiff];
            CGImageRef cg = [rep CGImage];
            if (!cg) { printf("ERR cg %s\n", argv[i]); continue; }
            VNRecognizeTextRequest *req = [[VNRecognizeTextRequest alloc] init];
            req.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
            req.usesLanguageCorrection = YES;
            req.recognitionLanguages = @[@"en-US", @"zh-Hans"];
            VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithCGImage:cg options:@{}];
            NSError *err = nil;
            [handler performRequests:@[req] error:&err];
            if (err) { printf("ERR ocr %s: %s\n", argv[i], [[err description] UTF8String]); continue; }
            printf("===== %s =====\n", argv[i]);
            NSArray<VNRecognizedTextObservation*> *obs = req.results;
            for (VNRecognizedTextObservation *o in obs) {
                VNRecognizedText *c = [[o topCandidates:1] firstObject];
                if (c) printf("[y=%.2f x=%.2f] %s\n", o.boundingBox.origin.y, o.boundingBox.origin.x, [c.string UTF8String]);
            }
            fflush(stdout);
        }
    }
    return 0;
}
