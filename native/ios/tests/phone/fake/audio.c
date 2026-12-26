// 가짜 RemoteIO. 유닛마다 실 하나가 4096 조각(하드웨어 기준)을 제때 건넨다.
#include <AudioToolbox/AudioToolbox.h>
#include <math.h>
#include <pthread.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <unistd.h>

#define HWFRAMES 4096
#define MANY 64
FkPhone fk = { .mix = 1, .hwRate = 48000, .inCh = 1 };
struct FkUnit { double rate; UInt32 ch; AURenderCallbackStruct cb; _Atomic int on; int has, no; pthread_t th; double carry; };
static struct FkUnit *all[MANY]; static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER; static _Atomic int born; static _Atomic uint64_t zero0;

AudioComponent AudioComponentFindNext(AudioComponent a, const AudioComponentDescription *d) { return (void *)1; }
OSStatus AudioComponentInstanceNew(AudioComponent c, AudioUnit *u) {
    *u = calloc(1, sizeof **u); pthread_mutex_lock(&mu);
    for (int i = 0; i < MANY; i++) if (!all[i]) { all[i] = *u; break; }
    pthread_mutex_unlock(&mu); return 0;
}
OSStatus AudioComponentInstanceDispose(AudioUnit u) {
    AudioOutputUnitStop(u); pthread_mutex_lock(&mu);        // 시스템이 이 유닛을 끄는 중이면 기다린다
    for (int i = 0; i < MANY; i++) if (all[i] == u) all[i] = 0;
    pthread_mutex_unlock(&mu); free(u); return 0;
}
OSStatus AudioUnitSetProperty(AudioUnit u, UInt32 p, UInt32 s, UInt32 b, const void *v, UInt32 n) {
    if (p == kAudioUnitProperty_StreamFormat) { const AudioStreamBasicDescription *f = v; u->rate = f->mSampleRate; u->ch = f->mChannelsPerFrame; }
    if (p == kAudioOutputUnitProperty_SetInputCallback) u->cb = *(const AURenderCallbackStruct *)v;
    return 0;
}
OSStatus AudioUnitInitialize(AudioUnit u) { return 0; }
OSStatus AudioUnitUninitialize(AudioUnit u) { return 0; }

// 왼쪽(첫 송신기) 500Hz, 오른쪽(둘째 송신기) 1000Hz. 물결이 폰의 시각을 따르므로 같은 때에 들으면 어느 유닛이나 같은 물결이다: 바꿔 들을 때 샘플 하나만 빠지거나 겹쳐도 드러난다.
OSStatus AudioUnitRender(AudioUnit u, AudioUnitRenderActionFlags *f, const AudioTimeStamp *t, UInt32 bus, UInt32 n, AudioBufferList *io) {
    AudioBuffer *b = io->mBuffers; uint64_t none = 0; atomic_compare_exchange_strong(&zero0, &none, t->mHostTime);
    double at = (double)(t->mHostTime - zero0) * 1e-9;
    for (UInt32 c = 0; c < io->mNumberBuffers; c++) for (UInt32 i = 0; i < n; i++)
    {
        double x = at + i / u->rate, k = fmod(x, 6), size = 0.2;
        if (fk.talk > 0 && !(c == 0 ? k < 3 : k >= 3.3 && k < 5)) size = fk.talk;      // 6초마다 첫 사람이 3초, 둘째 사람이 1.7초 말한다
        ((float *)b[c].mData)[i] = !fk.zero && (c == 0 || fk.inCh > 1) ? (float)(size * sin(2 * M_PI * (c ? 1000 : 500) * x)) : 0;
    }
    return 0;
}
static void *run(void *p) {
    struct FkUnit *u = p; uint64_t next = mach_absolute_time();
    while (u->on) {
        uint64_t len = (uint64_t)(HWFRAMES / fk.hwRate * 1e9); next += len;
        int64_t d = (int64_t)(next - mach_absolute_time()); if (d > 0) usleep((useconds_t)(d / 1000));
        if (!u->on) break;
        double want = HWFRAMES * u->rate / fk.hwRate + u->carry; UInt32 n = (UInt32)want; u->carry = want - n;      // 하드웨어의 빠르기가 다르면 조각이 그만큼 늘거나 준다
        fk.last = (int)n;
        if (fk.silent || (fk.mute && u->no > fk.mute)) continue;
        AudioUnitRenderActionFlags fl = 0; AudioTimeStamp t = { .mHostTime = next - len, .mFlags = kAudioTimeStampHostTimeValid };
        u->cb.inputProc(u->cb.inputProcRefCon, &fl, &t, 1, n, 0);
    }
    return 0;
}
OSStatus AudioOutputUnitStart(AudioUnit u) {
    if (u->on) return 0;
    if (getenv("START")) usleep((useconds_t)(atof(getenv("START")) * 1e6));                                  // 폰에서 유닛 하나를 켜는 데 걸리는 시간. 그사이에 마이크가 또 바뀔 수 있다
    if (!fk.active) return 1768841571;                                                                        // 'inac' 세션이 꺼져 있다
    if (fk.bg && fk.mix && (getenv("HARD") || !fk.running) && !fk.permit) return 561145187;                   // '!rec' 화면 밖에서 다른 소리와 섞는 녹음을 새로 켬
    pthread_mutex_lock(&mu); fk.permit = 0; u->no = atomic_fetch_add(&born, 1) + 1; u->has = 1; u->on = 1; __sync_fetch_and_add(&fk.running, 1);
    pthread_create(&u->th, 0, run, u); pthread_mutex_unlock(&mu); return 0;
}
OSStatus AudioOutputUnitStop(AudioUnit u) {
    int yes = 1; if (!atomic_compare_exchange_strong(&u->on, &yes, 0)) return 0;
    __sync_fetch_and_sub(&fk.running, 1); if (u->has) { u->has = 0; pthread_join(u->th, 0); }
    return 0;
}
int fkMark(void) { return born; }
void fkKill(int n) {
    pthread_mutex_lock(&mu);
    for (int i = 0; i < MANY; i++) if (all[i] && all[i]->no <= n) AudioOutputUnitStop(all[i]);
    pthread_mutex_unlock(&mu);
}
void fkStopAll(void) { fkKill(1 << 30); }
