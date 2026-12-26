#ifndef NG_MIC_H
#define NG_MIC_H

#include <AudioToolbox/AudioToolbox.h>
#include <stdint.h>

// 마이크에서 소리를 받아 고리(약 20초)에 쌓는다.
// 받는 일은 시스템의 소리 실(실시간)에서 돌기 때문에 거기서는 기억을 새로 잡지도, 자물쇠를 기다리지도 않는다.
// 앱이 잠깐 바빠도(잠금, 전화 받기, 화면 전환) 고리에 쌓인 것을 나중에 꺼내므로 소리가 빠지지 않는다.
//
// AVAudioEngine 을 쓰지 않는 까닭: 마이크가 바뀔 때마다 엔진이 스스로 멈추고 앱이 다시 켜 주어야 하는데,
// 화면이 꺼져 있을 때는 다시 켜는 것이 거절될 수 있다. RemoteIO 는 마이크가 바뀌어도 멈추지 않고 이어진다.
typedef struct NGMic NGMic;

// channels: 1 또는 2. 소리는 언제나 48,000Hz 실수로 받는다(마이크의 빠르기가 달라도 시스템이 맞춰 준다).
NGMic * _Nullable NGMicNew(int channels, OSStatus * _Nonnull err);
OSStatus NGMicStart(NGMic * _Nonnull m);
void NGMicStop(NGMic * _Nonnull m);
void NGMicFree(NGMic * _Nonnull m);

// 쌓인 소리를 이어진 데까지만 꺼낸다. host = 첫 샘플이 들어온 때(mach 시각). 한 채널이면 r 에도 같은 소리를 넣는다.
int NGMicRead(NGMic * _Nonnull m, float * _Nonnull l, float * _Nonnull r, int max, uint64_t * _Nonnull host);
// 소리가 한 번이라도 들어왔는가, 고리가 넘쳐 버린 샘플 수, 마지막 오류, 시스템이 한 번에 주는 조각의 크기
int NGMicReady(NGMic * _Nonnull m);
uint64_t NGMicLost(NGMic * _Nonnull m);
OSStatus NGMicError(NGMic * _Nonnull m);
int NGMicPiece(NGMic * _Nonnull m);

// mach 시각을 ms 로
double NGHostMs(uint64_t ticks);

#endif
