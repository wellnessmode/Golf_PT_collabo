package kr.nationalgym.pt

import android.app.AppOpsManager
import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioRecordingConfiguration
import android.media.MediaRecorder
import android.media.audiofx.AudioEffect
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.Handler
import android.os.SystemClock
import android.util.Log
import java.util.concurrent.Executor

/** 폰에 달린 마이크들. 무선·유선 마이크(USB 수신기, 이어폰 단자)가 있으면 그것을 먼저 쓴다 */
object Mics {
    val choice = MicPick()

    fun list(am: AudioManager): List<MicItem> {
        val out = ArrayList<MicItem>()
        var phone: AudioDeviceInfo? = null
        for (d in am.getDevices(AudioManager.GET_DEVICES_INPUTS)) {
            if (d.type == AudioDeviceInfo.TYPE_BUILTIN_MIC) { if (phone == null) phone = d; continue }
            val i = item(d) ?: continue
            if (out.none { it.id == i.id }) out.add(i)
        }
        out.add(MicItem("phone", PHONE, false, phone?.id ?: 0))
        return out
    }

    /** 이 마이크의 이름. 쓰지 않는 것이면 null */
    fun item(d: AudioDeviceInfo): MicItem? = when (d.type) {
        AudioDeviceInfo.TYPE_BUILTIN_MIC -> MicItem("phone", PHONE, false, d.id)
        AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_ACCESSORY -> MicItem("usb:" + name(d), "USB 마이크" + tail(d), true, d.id)
        AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_LINE_ANALOG -> MicItem("wired", "유선 마이크", true, d.id)
        else -> null                                                // 블루투스 마이크는 통화용 길로만 소리가 들어와 받아쓰기에 맞지 않아 넣지 않는다(README)
    }

    private const val PHONE = "폰 내장 마이크"

    private fun name(d: AudioDeviceInfo) = d.productName?.toString()?.trim()?.take(40) ?: ""
    private fun tail(d: AudioDeviceInfo): String { val n = name(d); return if (n == "" || n == Build.MODEL) "" else " ($n)" }

    fun pick(am: AudioManager, want: String) = choice.pick(list(am), want)
    fun device(am: AudioManager, i: MicItem) = am.getDevices(AudioManager.GET_DEVICES_INPUTS).firstOrNull { it.id == i.key }
}

/** 폰의 마이크. 16,000Hz · 한 채널 · 16비트로 받는다 */
class MicSource private constructor(
    private val ctx: Context, private val am: AudioManager, private val h: Handler, private val want: String, private val item: MicItem, private val rec: AudioRecord
) : Source {
    override val id get() = item.id
    @Volatile override var label = item.label; private set
    @Volatile override var ext = item.ext; private set
    @Volatile private var silenced = false
    @Volatile private var shifted = false
    private var polled = 0L
    private var mode = AudioManager.MODE_NORMAL
    private val at = SystemClock.elapsedRealtime()
    private var any = false                                          // 소리를 한 번이라도 주었는가
    private var broke = false
    private val effects = ArrayList<AudioEffect>()

    private val onRec = object : AudioManager.AudioRecordingCallback() {
        override fun onRecordingConfigChanged(configs: MutableList<AudioRecordingConfiguration>) {
            val c = configs.firstOrNull { it.clientAudioSessionId == rec.audioSessionId } ?: return
            silenced = c.isClientSilenced
        }
    }
    private val onDev = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>?) = look()
        override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>?) = look()
        private fun look() { if (Mics.pick(am, want).id != item.id) shifted = true }
    }

    private fun begin() {
        rec.registerAudioRecordingCallback(Executor { h.post(it) }, onRec)
        am.registerAudioDeviceCallback(onDev, h)
        plain()
        route()
    }

    /** 음성 인식용 길에는 원래 소리 다듬기가 없지만, 켜 두는 폰이 있으면 끈다(받아쓰기에는 다듬지 않은 소리가 낫다) */
    private fun plain() {
        try {
            for (e in rec.activeRecordingConfiguration?.effects ?: return) {
                val fx = when (e.type) {
                    AudioEffect.EFFECT_TYPE_AGC -> AutomaticGainControl.create(rec.audioSessionId)
                    AudioEffect.EFFECT_TYPE_NS -> NoiseSuppressor.create(rec.audioSessionId)
                    else -> null
                } ?: continue
                fx.enabled = false
                effects.add(fx)
            }
        } catch (e: RuntimeException) { }
    }

    /** 부탁한 마이크와 실제로 이어진 마이크가 다르면 실제 것의 이름을 말한다 */
    private fun route() { val i = Mics.item(rec.routedDevice ?: return) ?: item; label = i.label; ext = i.ext }

    override fun read(buf: ShortArray): Int {
        val n = rec.read(buf, 0, buf.size, AudioRecord.READ_NON_BLOCKING)
        if (n > 0) any = true else if (n < 0) broke = true
        return n
    }

    override fun muted(now: Boolean): String {
        val t = SystemClock.elapsedRealtime()
        if (now && t - polled >= 250) {
            polled = t
            mode = am.mode
            rec.activeRecordingConfiguration?.let { silenced = it.isClientSilenced }
            route()
        }
        if (mode == AudioManager.MODE_IN_CALL) return "call"          // 통화 소리는 막히지 않았더라도 남기지 않는다
        return if (silenced) why(ctx, am, rec.audioSessionId) else ""
    }

    override fun moved() = shifted

    override fun close() {
        val age = SystemClock.elapsedRealtime() - at
        val free = !silenced && mode == AudioManager.MODE_NORMAL     // 통화나 다른 앱 때문에 소리가 오지 않은 것은 마이크 탓이 아니다
        if (free && !any && age > 2_000) Mics.choice.failed(item, true) else if (free && broke && age < 10_000) Mics.choice.failed(item) else if (any && age > 10_000) Mics.choice.works(item)
        try { rec.unregisterAudioRecordingCallback(onRec) } catch (e: RuntimeException) { }
        am.unregisterAudioDeviceCallback(onDev)
        for (e in effects) try { e.release() } catch (x: RuntimeException) { }
        try { rec.stop() } catch (e: IllegalStateException) { }
        rec.release()
    }

    companion object {
        /** 마이크를 쓰지 못하는 까닭. 허용도 되어 있고 쓰는 앱도 보이지 않으면 '?' */
        fun why(ctx: Context, am: AudioManager, mine: Int): String {
            val m = am.mode
            if (m == AudioManager.MODE_IN_CALL || m == AudioManager.MODE_IN_COMMUNICATION || m == AudioManager.MODE_RINGTONE || m >= AudioManager.MODE_CALL_SCREENING) return "call"
            // 빠른 설정에서 마이크 사용을 꺼 두었거나 허용을 거둔 경우
            val ops = ctx.getSystemService(AppOpsManager::class.java)
            val op = ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_RECORD_AUDIO, android.os.Process.myUid(), ctx.packageName)
            if (op == AppOpsManager.MODE_IGNORED || op == AppOpsManager.MODE_ERRORED) return "perm"
            if (am.activeRecordingConfigurations.any { it.clientAudioSessionId != mine }) return "busy"
            // 마이크 사용을 통째로 끄는 스위치는 안드로이드 12부터 있다. 그보다 옛 판에서 막혔으면 다른 앱이 가져간 것이다(안드로이드 10은 그 앱을 목록에 보여 주지 않는다).
            return if (Build.VERSION.SDK_INT < 31) "busy" else "?"
        }

        fun open(ctx: Context, am: AudioManager, h: Handler, want: String): Source = Mics.choice.open({ Mics.list(am) }, want, { Thread.sleep(it) }) { open(ctx, am, h, want, it) }

        private fun open(ctx: Context, am: AudioManager, h: Handler, want: String, item: MicItem): Source {
            val fmt = AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(Store.RATE).setChannelMask(AudioFormat.CHANNEL_IN_MONO).build()
            val min = AudioRecord.getMinBufferSize(Store.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            if (min <= 0) throw SourceError("err", "이 폰의 마이크가 16,000Hz 를 받지 않습니다")
            fun make(way: Int, sec: Int): AudioRecord? {
                val b = AudioRecord.Builder().setAudioSource(way).setAudioFormat(fmt)
                    .setBufferSizeInBytes(maxOf(min * 2, Store.RATE * 2 * sec))
                if (Build.VERSION.SDK_INT >= 30) b.setPrivacySensitive(true)
                if (Build.VERSION.SDK_INT >= 31) b.setContext(ctx)
                val r = try { b.build() } catch (e: SecurityException) { throw SourceError("perm", "마이크를 허용하지 않음") } catch (e: RuntimeException) { null } ?: return null
                if (r.state == AudioRecord.STATE_INITIALIZED) { Log.i("ngpt", "mic ${item.id} 길 $way ${sec}초"); return r }
                r.release(); return null
            }
            // 다른 앱이 나중에 녹음을 켜도 이쪽 소리가 남게 부탁한다(setPrivacySensitive). 안드로이드 10에는 그 부탁이 없고, 동영상 찍기용 길이 같은 대접을 받는다.
            // 음성 인식용 길은 꽂혀 있는 마이크부터 여는데 폰이 그것을 열지 못하면 폰 마이크를 고를 새도 없이 실패한다. 그때는 폰 마이크부터 여는 동영상 찍기용 길로 켠다.
            val voice = MediaRecorder.AudioSource.VOICE_RECOGNITION; val video = MediaRecorder.AudioSource.CAMCORDER
            val ways = if (Build.VERSION.SDK_INT < 30) listOf(video) else if (item.ext) listOf(voice) else listOf(voice, video)
            // 폰이 바빠서 잠깐 늦게 읽어도 흘리지 않게 넉넉히 잡는다(8초, 안 되면 2초)
            val r = ways.firstNotNullOfOrNull { make(it, 8) ?: make(it, 2) } ?: throw SourceError(trouble(ctx, am), "마이크를 잡지 못함")
            Mics.device(am, item)?.let { r.setPreferredDevice(it) }
            try { r.startRecording() } catch (e: RuntimeException) { r.release(); throw SourceError(trouble(ctx, am), "마이크를 켜지 못함") }
            if (r.recordingState != AudioRecord.RECORDSTATE_RECORDING) { r.release(); throw SourceError(trouble(ctx, am), "마이크를 켜지 못함") }
            return MicSource(ctx, am, h, want, item, r).also { it.begin() }
        }

        private fun trouble(ctx: Context, am: AudioManager): String { val w = why(ctx, am, -1); return if (w == "?" || w == "perm" && ctx.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) "busy" else w }
    }
}
