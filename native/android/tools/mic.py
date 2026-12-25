#!/usr/bin/env python3
"""에뮬레이터 마이크에 소리를 들려준다. 화면 없는 컴퓨터에는 소리 장치가 없어, 에뮬레이터가 열어 둔 길(injectAudio)로 넣는다.
쓰는 법: python3 mic.py <16비트 WAV> [포트]   (에뮬레이터는 -grpc <포트> 로 켠다. pip: grpcio grpcio-tools)"""
import os, sys, tempfile, time, wave
import grpc
from grpc_tools import protoc

lib = os.path.join(os.environ['ANDROID_HOME'], 'emulator', 'lib'); out = tempfile.mkdtemp()
if protoc.main(['', '-I' + lib, '--python_out=' + out, '--grpc_python_out=' + out, os.path.join(lib, 'emulator_controller.proto')]): sys.exit('proto 를 읽지 못함')
sys.path.insert(0, out)
import emulator_controller_pb2 as pb, emulator_controller_pb2_grpc as rpc

w = wave.open(sys.argv[1], 'rb'); port = sys.argv[2] if len(sys.argv) > 2 else '8554'; step = w.getframerate() // 50; sent = 0
fmt = pb.AudioFormat(samplingRate=w.getframerate(), channels=pb.AudioFormat.Mono if w.getnchannels() == 1 else pb.AudioFormat.Stereo, format=pb.AudioFormat.AUD_FMT_S16)

def packets():
    global sent
    while True:
        b = w.readframes(step)
        if not b: w.rewind(); continue
        sent += len(b) // 2 // w.getnchannels(); yield pb.AudioPacket(format=fmt, timestamp=int(time.time() * 1e6), audio=b)

try: rpc.EmulatorControllerStub(grpc.insecure_channel('localhost:' + port)).injectAudio(packets())
except grpc.RpcError as e: print('마이크에 넣는 길이 끊김:', e.code(), e.details(), '넣은 소리 %.1f초' % (sent / w.getframerate()), flush=True)
