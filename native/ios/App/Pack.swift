import AVFAudio
import PTCore

/// 저장해 둔 소리를 보내기 좋게 줄인다: AAC, 한 채널, 48kbps, .m4a
enum Pack {
    static let maxLen = Sound.rate * 600

    /// read(자리, 길이) 로 조금씩 읽어 만든다(10분을 한꺼번에 기억에 올리지 않는다)
    static func m4a(len: Int, read: (Int, Int) throws -> Data) throws -> Data {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".m4a")
        defer { try? FileManager.default.removeItem(at: url) }
        let rate = Double(Sound.rate), step = Sound.rate * 10
        do {
            let f = try AVAudioFile(forWriting: url, settings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: rate, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 48_000],
                                    commonFormat: .pcmFormatInt16, interleaved: true)
            guard let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(step)), let out = b.int16ChannelData?[0] else { throw Oops(code: "err", msg: "소리를 줄이지 못했습니다") }
            var o = 0
            while o < len {
                let d = try read(o, min(step, len - o)), n = d.count / 2
                if n == 0 { break }
                d.withUnsafeBytes { UnsafeMutableRawPointer(out).copyMemory(from: $0.baseAddress!, byteCount: n * 2) }
                b.frameLength = AVAudioFrameCount(n)
                try f.write(from: b)
                o += n
            }
        }   // 여기서 파일이 닫히며 마무리된다
        return try Data(contentsOf: url)
    }
}
