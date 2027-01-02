import AVFAudio
import CAudio
import Foundation
import UIKit

// 앱의 나머지 가운데 녹음기가 부르는 것
let began = Date()
func stamp() -> String { String(format: "%6.1f초", Date().timeIntervalSince(began)) }
enum Log { static func note(_ s: String) { print(stamp(), "  앱:", s) } }
enum Waker { static func plan(_ at: Double?) {} }
enum Phone { static let mic = "ok"; static func askMic(_ f: @escaping (Bool) -> Void) { f(true) } }
struct CardFace: Equatable { var at: Double, end: Double, cutAt: Double, quiet = false, now: Double, until: Double }
final class Card { let busy = false; @Safe static var looks = [String]()
    func show(_ f: CardFace?) { let t = f.map { $0.cutAt > 0 ? "cut" : $0.quiet ? "quiet" : "rec" } ?? "none"; if Card.looks.last != t { Card.looks.append(t) } } }
enum Files { static func place(_ n: String) -> URL { let u = URL(fileURLWithPath: ProcessInfo.processInfo.environment["HROOT"]!).appendingPathComponent(n, isDirectory: true); try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true); return u } }

/// iOS 는 화면 밖에서 소리도 듣지 않고 더 번 시간(30초)도 끝난 앱을 재운다. 잠든 동안에는 아무 일도 하지 못한다.
enum Sleep {
    @Safe static var on = false
    private static var idle = 0
    private static let timer = DispatchSource.makeTimerSource(queue: .main)
    static func watch() {
        timer.schedule(deadline: .now(), repeating: 0.2)
        timer.setEventHandler {
            idle = fk.bg == 1 && fk.running == 0 && UIApplication.shared.tasks.isEmpty ? idle + 1 : 0
            if idle > 3, !on { on = true; Recorder.shared.core.suspend(); Recorder.shared.gear.q.suspend(); print(stamp(), "  iOS: 앱을 재움") }
        }
        timer.resume()
    }
    static func wake() { if on { on = false; idle = -50; Recorder.shared.gear.q.resume(); Recorder.shared.core.resume(); print(stamp(), "  iOS: 앱이 깨어남") } }
}
