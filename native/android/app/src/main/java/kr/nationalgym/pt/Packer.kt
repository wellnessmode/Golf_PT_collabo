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

    /** 돌려주는 것: 실제로 담은 샘플 수와 파일 내용 */
    fun pack(root: File, rid: String, off: Long, len: Int, tmp: File): Pair<Int, ByteArray> {
        val out = File.createTempFile("pack", ".m4a", tmp)
        val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
        var mux: MediaMuxer? = null
        try {
            val f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, Store.RATE, 1)
            f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            f.setInteger(MediaFormat.KEY_BIT_RATE, BITRATE)
            f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16_384)
            codec.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            val m = MediaMuxer(out.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4); mux = m
            codec.start()
            val info = MediaCodec.BufferInfo()
            var track = -1
            var fed = 0                                         // 넣은 샘플 수
            var buf = ByteArray(0); var at = 0                  // 읽어 둔 소리와 거기서 넣은 바이트 수
            var inDone = false; var outDone = false
            while (!outDone) {
                if (!inDone) {
                    val i = codec.dequeueInputBuffer(10_000)
                    if (i >= 0) {
                        if (at >= buf.size && fed < len) { buf = Store.read(root, rid, off + fed, minOf(CHUNK, len - fed)); at = 0 }
                        val b = codec.getInputBuffer(i)!!
                        b.clear()
                        val n = minOf(b.remaining(), buf.size - at) / 2 * 2
                        val us = fed * 1_000_000L / Store.RATE
                        if (n > 0) { b.put(buf, at, n); at += n; codec.queueInputBuffer(i, 0, n, us, 0); fed += n / 2 }
                        else { codec.queueInputBuffer(i, 0, 0, us, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inDone = true }
                    }
                }
                while (true) {
                    val o = codec.dequeueOutputBuffer(info, if (inDone) 10_000 else 0)
                    if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { track = m.addTrack(codec.outputFormat); m.start(); continue }
                    if (o < 0) break
                    if (info.size > 0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0 && track >= 0) m.writeSampleData(track, codec.getOutputBuffer(o)!!, info)
                    codec.releaseOutputBuffer(o, false)
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) { outDone = true; break }
                }
            }
            if (fed == 0) throw Fail("err", "담을 소리가 없음")
            m.stop(); m.release(); mux = null
            return fed to out.readBytes()
        } finally {
            try { codec.stop() } catch (e: IllegalStateException) { }
            codec.release()
            try { mux?.release() } catch (e: IllegalStateException) { }
            out.delete()
        }
    }
}
