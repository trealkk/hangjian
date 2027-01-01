// One local dictation session per native connection. Only PCM from the selected
// video crosses this pipe. No microphone, file output, network or model downloads.
import Foundation
import AVFoundation
import Speech

enum Failure: Error { case invalidInput, unsupported }

func readBytes(_ count: Int) throws -> Data {
    var data = Data()
    while data.count < count {
        guard let chunk = try FileHandle.standardInput.read(upToCount: count - data.count),
              !chunk.isEmpty else { throw Failure.invalidInput }
        data.append(chunk)
    }
    return data
}

func receive() throws -> [String: String] {
    let size = try readBytes(4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self).littleEndian }
    guard (2...16384).contains(size) else { throw Failure.invalidInput }
    return try JSONDecoder().decode([String: String].self, from: readBytes(Int(size)))
}

func send(_ message: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: message) else { return }
    var size = UInt32(data.count).littleEndian
    var frame = withUnsafeBytes(of: &size) { Data($0) }
    frame.append(data)
    FileHandle.standardOutput.write(frame)
}

@main
struct SpeechBridge {
    static func main() async {
        guard CommandLine.arguments.dropFirst().first == "chrome-extension://gaaobopmpomnhopgbklapmfoamfobjac/" else { return }
        do {
            guard let language = try receive()["lang"], ["en-US","ja-JP"].contains(language),
                  let locale = await DictationTranscriber.installedLocales.first(where: {
                      $0.identifier.replacingOccurrences(of: "_", with: "-") == language
                  }) else { throw Failure.unsupported }
            let transcriber = DictationTranscriber(locale: locale, preset: .progressiveLongDictation)
            let analyzer = SpeechAnalyzer(modules: [transcriber])
            guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]),
                  format.channelCount == 1, format.sampleRate == 16000, format.commonFormat == .pcmFormatInt16
                  else { throw Failure.unsupported }

            let (stream, input) = AsyncStream<AnalyzerInput>.makeStream(bufferingPolicy: .bufferingNewest(12))
            let results = Task {
                for try await result in transcriber.results {
                    let words = String(result.text.characters.suffix(600))
                    if !words.isEmpty { send(["text": words, "final": result.isFinal]) }
                }
            }
            try await analyzer.start(inputSequence: stream)
            send(["ready": true])
            // read(upToCount:) can block. Keep it off the actor consuming results.
            let reader = Task.detached {
                defer { input.finish() }
                while let frame = try? receive(), let encoded = frame["pcm"],
                      let bytes = Data(base64Encoded: encoded), !bytes.isEmpty,
                      bytes.count <= 8192, bytes.count % 2 == 0 {
                    let size = AVAudioFrameCount(bytes.count / 2)
                    guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: size),
                          let samples = buffer.int16ChannelData?[0] else { break }
                    buffer.frameLength = size
                    bytes.copyBytes(to: UnsafeMutableRawBufferPointer(start: samples, count: bytes.count))
                    input.yield(AnalyzerInput(buffer: buffer))
                }
            }
            await reader.value
            try await analyzer.finalizeAndFinishThroughEndOfInput()
            try await results.value
        } catch {
            send(["error": "unavailable"])
        }
    }
}
