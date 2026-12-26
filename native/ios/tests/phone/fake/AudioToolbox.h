// 가짜 AudioToolbox: Mic.c 가 쓰는 것과, 흉내 낸 폰의 사정(fk)
#ifndef FK_AT
#define FK_AT
#include <mach/mach_time.h>
#include <stdint.h>
#include <sys/statfs.h>

typedef int32_t OSStatus; typedef uint32_t UInt32; typedef double Float64;
typedef struct FkUnit *AudioUnit; typedef void *AudioComponent;
typedef UInt32 AudioUnitRenderActionFlags;
typedef struct { double mSampleTime; uint64_t mHostTime; double mRateScalar; uint64_t mWordClockTime; UInt32 mFlags; } AudioTimeStamp;
typedef struct { UInt32 mNumberChannels, mDataByteSize; void *mData; } AudioBuffer;
typedef struct { UInt32 mNumberBuffers; AudioBuffer mBuffers[1]; } AudioBufferList;
typedef struct { UInt32 componentType, componentSubType, componentManufacturer, componentFlags, componentFlagsMask; } AudioComponentDescription;
typedef struct { double mSampleRate; UInt32 mFormatID, mFormatFlags, mBytesPerPacket, mFramesPerPacket, mBytesPerFrame, mChannelsPerFrame, mBitsPerChannel, mReserved; } AudioStreamBasicDescription;
typedef OSStatus (*AURenderCallback)(void *, AudioUnitRenderActionFlags *, const AudioTimeStamp *, UInt32, UInt32, AudioBufferList *);
typedef struct { AURenderCallback inputProc; void *inputProcRefCon; } AURenderCallbackStruct;
enum { noErr = 0, kAudio_MemFullError = -108, kAudioUnitErr_TooManyFramesToProcess = -10874, kAudioUnitErr_FailedInitialization = -10875 };
enum { kAudioTimeStampHostTimeValid = 2, kAudioUnitType_Output = 1, kAudioUnitSubType_RemoteIO, kAudioUnitManufacturer_Apple, kAudioFormatLinearPCM };
enum { kAudioFormatFlagIsFloat = 1, kAudioFormatFlagIsPacked = 8, kAudioFormatFlagIsNonInterleaved = 32 };
enum { kAudioOutputUnitProperty_EnableIO = 2003, kAudioOutputUnitProperty_SetInputCallback = 2005, kAudioUnitProperty_StreamFormat = 8, kAudioUnitProperty_MaximumFramesPerSlice = 14 };
enum { kAudioUnitScope_Global, kAudioUnitScope_Input, kAudioUnitScope_Output };
AudioComponent AudioComponentFindNext(AudioComponent, const AudioComponentDescription *);
OSStatus AudioComponentInstanceNew(AudioComponent, AudioUnit *);
OSStatus AudioComponentInstanceDispose(AudioUnit);
OSStatus AudioUnitSetProperty(AudioUnit, UInt32, UInt32, UInt32, const void *, UInt32);
OSStatus AudioUnitInitialize(AudioUnit);
OSStatus AudioUnitUninitialize(AudioUnit);
OSStatus AudioUnitRender(AudioUnit, AudioUnitRenderActionFlags *, const AudioTimeStamp *, UInt32, UInt32, AudioBufferList *);
OSStatus AudioOutputUnitStart(AudioUnit);
OSStatus AudioOutputUnitStop(AudioUnit);

typedef struct {
    int bg, mix, active;   // 앱이 화면 밖, 세션이 다른 소리와 섞음, 세션이 켜짐
    int running;           // 듣고 있는 유닛 수
    int silent;            // 유닛은 켜졌지만 소리를 주지 않는다
    int zero;              // 0 만 준다
    double talk;           // 두 사람이 번갈아 말한다. 그 사이 다른 송신기의 잡음 크기(0 = 둘 다 늘 말한다)
    int mute;              // 0 이 아니면 이 번호보다 나중에 켠 유닛은 켜지기만 하고 소리를 주지 않는다
    int permit;            // 시스템이 끊었던 뒤라 화면 밖에서도 한 번은 다시 켤 수 있다
    double hwRate;         // 하드웨어의 빠르기
    int inCh, last;        // 지금 받는 채널 수, 마지막 조각의 크기
} FkPhone;
extern FkPhone fk;
void fkStopAll(void);
int fkMark(void);          // 지금까지 켠 유닛의 수
void fkKill(int n);        // n 번째까지 켠 유닛을 시스템이 끈다
#endif
