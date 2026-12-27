import Foundation
import Vision
import AppKit

let args = CommandLine.arguments
guard args.count > 1 else { print("usage: ocr <image>..."); exit(1) }
for path in args.dropFirst() {
    guard let img = NSImage(contentsOfFile: path),
          let tiff = img.tiffRepresentation,
          let bitmap = NSBitmapImageRep(data: tiff),
          let cg = bitmap.cgImage else { print("ERR load \(path)"); continue }
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = true
    req.recognitionLanguages = ["en-US", "zh-Hans"]
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    do {
        try handler.perform([req])
        print("===== \(path) =====")
        let obs = req.results ?? []
        // sort top-to-bottom then left-to-right
        let sorted = obs.sorted { a, b in
            let ay = a.boundingBox.midY, by = b.boundingBox.midY
            if abs(ay - by) > 0.01 { return ay > by }
            return a.boundingBox.minX < b.boundingBox.minX
        }
        for o in sorted {
            if let c = o.topCandidates(1).first {
                print(String(format: "[y=%.2f x=%.2f] ", o.boundingBox.midY, o.boundingBox.minX) + c.string)
            }
        }
    } catch { print("ERR ocr \(path): \(error)") }
}
