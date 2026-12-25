package kr.nationalgym.pt

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File

/** 소리를 작은 파일(m4a, AAC-LC, 한 채널, 48kbps)로 줄인다 */
object Packer {
    const val TYPE = "audio/mp4"
    private const val BITRATE = 48_000
    private const val CHUNK = 16_000 * 10                       // 한 번에 10초씩 읽어 메모리를 아낀다
    private const val FRAME = 1024                              // AAC 한 토막의 샘플 수
    private const val LATE = 2 * FRAME                          // 줄이는 장치가 소리를 늦게 내보내는 만큼(0.13초)

    /** 몇 토막이면 n 샘플이 끝까지 담기는가. 앞에는 늦게 나오는 만큼 빈 소리가 붙는다 */
    fun frames(n: Int) = (n + LATE + FRAME - 1) / FRAME

    /** 폰마다 다른 장치 대신 안드로이드에 늘 들어 있는 것을 쓴다. 에뮬레이터에서 시험한 것과 같은 장치다 */
    private fun encoder(): MediaCodec = try { MediaCodec.createByCodecName("c2.android.aac.encoder") } catch (e: Exception) { MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC) }

    /** 돌려주는 것: 실제로 담은 샘플 수와 파일 내용 */
    fun pack(root: File, rid: String, off: Long, len: Int, tmp: File): Pair<Int, ByteArray> {
        val out = File.createTempFile("pack", ".m4a", tmp)
        val codec = encoder()
        var mux: MediaMuxer? = null
        try {
            val f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, Store.RATE, 1)
            f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            f.setInteger(MediaFormat.KEY_BIT_RATE, BITRATE)
            f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16_384)
            codec.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            val m = MediaMuxer(out.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4); mux = m
            codec.start()
            val info = MediaCodec.BufferInfo(); val mine = MediaCodec.BufferInfo()
            var track = -1
            var fed = 0                                         // 넣은 샘플 수
            var buf = ByteArray(0); var at = 0                  // 읽어 둔 소리와 거기서 넣은 바이트 수
            // 끝에 빈 소리를 더 넣어 늦게 나오는 소리까지 밀어낸다. 안드로이드 14까지의 장치는 스스로 다 밀어내지 않아 마지막 0.1초 남짓이 빠진다
            val tail = LATE + 2 * FRAME; var pad = 0
            var want = Int.MAX_VALUE                            // 담을 토막 수. 소리를 다 넣어야 정해진다
            var got = 0
            var inDone = false; var outDone = false
            while (!outDone) {
                if (!inDone) {
                    val i = codec.dequeueInputBuffer(10_000)
                    if (i >= 0) {
                        if (at >= buf.size && fed < len && pad == 0) { buf = Store.read(root, rid, off + fed, minOf(CHUNK, len - fed)); at = 0 }
                        val b = codec.getInputBuffer(i)!!
                        b.clear()
                        val n = minOf(b.remaining(), buf.size - at) / 2 * 2
                        val us = (fed + pad) * 1_000_000L / Store.RATE
                        if (n > 0) { b.put(buf, at, n); at += n; codec.queueInputBuffer(i, 0, n, us, 0); fed += n / 2 }
                        else {
                            want = frames(fed)
                            val z = minOf(b.remaining() / 2, tail - pad); b.put(ByteArray(z * 2)); pad += z; inDone = pad == tail
                            codec.queueInputBuffer(i, 0, z * 2, us, if (inDone) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0)
                        }
                    }
                }
                while (!outDone) {
                    val o = codec.dequeueOutputBuffer(info, if (inDone) 10_000 else 0)
                    if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { track = m.addTrack(codec.outputFormat); m.start(); continue }
                    if (o < 0) break
                    if (info.size > 0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0 && track >= 0) {
                        // 시각은 장치가 준 것을 쓰지 않고 토막 수로 센다. 장치가 준 시각은 고르지 않아, 웹뷰가 짧게 적힌 토막의 소리를 잘라 버린다
                        mine.set(info.offset, info.size, got * FRAME * 1_000_000L / Store.RATE, MediaCodec.BUFFER_FLAG_KEY_FRAME)
                        m.writeSampleData(track, codec.getOutputBuffer(o)!!, mine); got++
                    }
                    codec.releaseOutputBuffer(o, false)
                    if (got >= want || info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outDone = true
                }
            }
            if (fed == 0) throw Fail("err", "담을 소리가 없음")
            m.stop(); m.release(); mux = null
            android.util.Log.i("ngpt", "pack ${codec.name} ${fed}샘플 ${got}토막")
            return fed to out.readBytes()
        } finally {
            try { codec.stop() } catch (e: IllegalStateException) { }
            codec.release()
            try { mux?.release() } catch (e: IllegalStateException) { }
            out.delete()
        }
    }
}
