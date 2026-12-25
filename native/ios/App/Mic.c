#include "Mic.h"
#include <mach/mach_time.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>

#define RATE 48000
#define CAP (1u << 20)          // 약 21.8초
#define STAMPS (1u << 12)
#define MAXF 16384             // 한 조각의 가장 큰 크기. 하드웨어가 44.1kHz 로 돌면(블루투스 스피커를 붙인 때 따위) 4096 짜리 조각이 48kHz 로 늘어 4459 가 된다. 넘치는 조각은 통째로 잃는다.

typedef struct { uint64_t pos, host; } Stamp;

struct NGMic {
    AudioUnit unit;
    int ch;
    float *ring[2], *tmp[2];
    Stamp stamp[STAMPS];
    _Atomic uint64_t w, r, sw, lost;     // w·sw 는 소리 실만, r 은 꺼내는 쪽만 바꾼다
    _Atomic int32_t err;
    _Atomic uint32_t piece;
    uint64_t sr;
};

static mach_timebase_info_data_t base(void) {
    static mach_timebase_info_data_t b;
    if (!b.denom) mach_timebase_info(&b);
    return b;
}
double NGHostMs(uint64_t t) { mach_timebase_info_data_t b = base(); return (double)t * b.numer / b.denom / 1e6; }
static double ticks(double frames) { mach_timebase_info_data_t b = base(); return frames / RATE * 1e9 * b.denom / b.numer; }

static OSStatus onInput(void *ref, AudioUnitRenderActionFlags *flags, const AudioTimeStamp *ts, UInt32 bus, UInt32 n, AudioBufferList *io) {
    NGMic *m = ref;
    atomic_store_explicit(&m->piece, n, memory_order_relaxed);
    if (n == 0 || n > MAXF) { atomic_store_explicit(&m->err, kAudioUnitErr_TooManyFramesToProcess, memory_order_relaxed); return noErr; }
    struct { AudioBufferList l; AudioBuffer second; } b;
    b.l.mNumberBuffers = (UInt32)m->ch;
    for (int c = 0; c < m->ch; c++) {
        AudioBuffer *x = c == 0 ? &b.l.mBuffers[0] : &b.second;
        x->mNumberChannels = 1; x->mDataByteSize = n * sizeof(float); x->mData = m->tmp[c];
    }
    OSStatus e = AudioUnitRender(m->unit, flags, ts, 1, n, &b.l);
    if (e) { atomic_store_explicit(&m->err, e, memory_order_relaxed); return noErr; }
    uint64_t w = atomic_load_explicit(&m->w, memory_order_relaxed), r = atomic_load_explicit(&m->r, memory_order_acquire);
    if (w + n - r > CAP) { atomic_fetch_add_explicit(&m->lost, n, memory_order_relaxed); return noErr; }
    uint32_t at = (uint32_t)(w % CAP), a = CAP - at < n ? CAP - at : n;
    for (int c = 0; c < m->ch; c++) {
        memcpy(m->ring[c] + at, m->tmp[c], a * sizeof(float));
        memcpy(m->ring[c], m->tmp[c] + a, (n - a) * sizeof(float));
    }
    uint64_t s = atomic_load_explicit(&m->sw, memory_order_relaxed);
    m->stamp[s % STAMPS] = (Stamp){ w, (ts->mFlags & kAudioTimeStampHostTimeValid) && ts->mHostTime ? ts->mHostTime : mach_absolute_time() };
    atomic_store_explicit(&m->sw, s + 1, memory_order_release);
    atomic_store_explicit(&m->w, w + n, memory_order_release);
    return noErr;
}

NGMic *NGMicNew(int channels, OSStatus *err) {
    NGMic *m = calloc(1, sizeof(NGMic));
    if (!m) { *err = kAudio_MemFullError; return NULL; }
    base();
    m->ch = channels > 1 ? 2 : 1;
    for (int c = 0; c < m->ch; c++) {
        m->ring[c] = calloc(CAP, sizeof(float)); m->tmp[c] = calloc(MAXF, sizeof(float));
        if (!m->ring[c] || !m->tmp[c]) { *err = kAudio_MemFullError; NGMicFree(m); return NULL; }
    }
    AudioComponentDescription d = { kAudioUnitType_Output, kAudioUnitSubType_RemoteIO, kAudioUnitManufacturer_Apple, 0, 0 };
    AudioComponent k = AudioComponentFindNext(NULL, &d);
    OSStatus e = k ? AudioComponentInstanceNew(k, &m->unit) : kAudioUnitErr_FailedInitialization;
    UInt32 yes = 1, no = 0, max = MAXF;
    AudioStreamBasicDescription f = { .mSampleRate = RATE, .mFormatID = kAudioFormatLinearPCM,
        .mFormatFlags = kAudioFormatFlagIsFloat | kAudioFormatFlagIsPacked | kAudioFormatFlagIsNonInterleaved,
        .mBytesPerPacket = 4, .mFramesPerPacket = 1, .mBytesPerFrame = 4, .mChannelsPerFrame = (UInt32)m->ch, .mBitsPerChannel = 32 };
    AURenderCallbackStruct cb = { onInput, m };
    // 입력만 쓴다. 소리를 다듬는 기능(소음 없애기, 크기 맞추기)은 켜지 않는다.
    if (!e) e = AudioUnitSetProperty(m->unit, kAudioOutputUnitProperty_EnableIO, kAudioUnitScope_Input, 1, &yes, sizeof yes);
    if (!e) e = AudioUnitSetProperty(m->unit, kAudioOutputUnitProperty_EnableIO, kAudioUnitScope_Output, 0, &no, sizeof no);
    if (!e) e = AudioUnitSetProperty(m->unit, kAudioUnitProperty_StreamFormat, kAudioUnitScope_Output, 1, &f, sizeof f);
    if (!e) e = AudioUnitSetProperty(m->unit, kAudioUnitProperty_MaximumFramesPerSlice, kAudioUnitScope_Global, 0, &max, sizeof max);
    if (!e) e = AudioUnitSetProperty(m->unit, kAudioOutputUnitProperty_SetInputCallback, kAudioUnitScope_Global, 0, &cb, sizeof cb);
    if (!e) e = AudioUnitInitialize(m->unit);
    *err = e;
    if (e) { NGMicFree(m); return NULL; }
    return m;
}

OSStatus NGMicStart(NGMic *m) { return AudioOutputUnitStart(m->unit); }
void NGMicStop(NGMic *m) { if (m->unit) AudioOutputUnitStop(m->unit); }

void NGMicFree(NGMic *m) {
    if (m->unit) { AudioOutputUnitStop(m->unit); AudioUnitUninitialize(m->unit); AudioComponentInstanceDispose(m->unit); }
    for (int c = 0; c < 2; c++) { free(m->ring[c]); free(m->tmp[c]); }
    free(m);
}

int NGMicRead(NGMic *m, float *l, float *r, int max, uint64_t *host) {
    uint64_t w = atomic_load_explicit(&m->w, memory_order_acquire), sw = atomic_load_explicit(&m->sw, memory_order_acquire);
    uint64_t at = atomic_load_explicit(&m->r, memory_order_relaxed);
    if (w == at || max <= 0) return 0;
    if (sw - m->sr > STAMPS) m->sr = sw - STAMPS;
    while (m->sr + 1 < sw && m->stamp[(m->sr + 1) % STAMPS].pos <= at) m->sr++;
    Stamp s = m->stamp[m->sr % STAMPS];
    double t0 = (double)s.host + ticks((double)(at - s.pos)), slack = ticks(RATE * 0.05);
    uint64_t end = w - at > (uint64_t)max ? at + (uint64_t)max : w;
    // 뒤따르는 조각의 시각이 0.05초 넘게 어긋나면 거기서 끊어 돌려준다(그 사이 소리가 빠졌다는 뜻)
    for (uint64_t i = m->sr + 1; i < sw; i++) {
        Stamp x = m->stamp[i % STAMPS];
        if (x.pos >= end) break;
        double d = (double)x.host - (t0 + ticks((double)(x.pos - at)));
        if (d > slack || d < -slack) { end = x.pos; break; }
    }
    uint32_t n = (uint32_t)(end - at), p = (uint32_t)(at % CAP), a = CAP - p < n ? CAP - p : n;
    for (int c = 0; c < 2; c++) {
        float *o = c ? r : l; const float *q = m->ring[c < m->ch ? c : 0];
        memcpy(o, q + p, a * sizeof(float)); memcpy(o + a, q, (n - a) * sizeof(float));
    }
    *host = (uint64_t)t0;
    atomic_store_explicit(&m->r, end, memory_order_release);
    return (int)n;
}

int NGMicReady(NGMic *m) { return atomic_load_explicit(&m->w, memory_order_acquire) > 0; }
uint64_t NGMicLost(NGMic *m) { return atomic_load_explicit(&m->lost, memory_order_relaxed); }
OSStatus NGMicError(NGMic *m) { return atomic_load_explicit(&m->err, memory_order_relaxed); }
int NGMicPiece(NGMic *m) { return (int)atomic_load_explicit(&m->piece, memory_order_relaxed); }
