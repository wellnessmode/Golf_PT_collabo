#!/usr/bin/env python3
"""에뮬레이터 마이크에 1초마다 '딱' 소리를 들려준다. 화면 없는 컴퓨터에는 소리 장치가 없어, 에뮬레이터가 열어 둔 길(injectAudio)로 넣는다.
쓰는 법: python3 mic.py [포트]   (에뮬레이터는 -grpc <포트> 로 켠다. pip: grpcio grpcio-tools)
폰이 마이크를 읽는 만큼만 흘러가므로, 녹음에 남은 딱 소리의 간격이 정확히 1초이면 그 사이에 빠진 소리가 없다는 뜻이다."""
import math, os, struct, sys, tempfile, time
import grpc, grpc_tools
from grpc_tools import protoc

lib = os.path.join(os.environ['ANDROID_HOME'], 'emulator', 'lib'); std = os.path.join(os.path.dirname(grpc_tools.__file__), '_proto'); out = tempfile.mkdtemp()
if protoc.main(['', '-I' + lib, '-I' + std, '--python_out=' + out, '--grpc_python_out=' + out, os.path.join(lib, 'emulator_controller.proto')]): sys.exit('proto 를 읽지 못함')
sys.path.insert(0, out)
import emulator_controller_pb2 as pb, emulator_controller_pb2_grpc as rpc

A = [int(x) for x in sys.argv[2:]] + [0] * 3; RATE = A[0] or 16000; CH = A[1] or 1; MODE = A[2]; STEP = RATE // 50                                   # 20ms 씩
one = struct.pack('<%dh' % (RATE * CH), *[v for i in range(RATE) for v in [int(16000 * math.sin(2 * math.pi * 1000 * i / RATE)) if i < RATE // 50 else int(200 * math.sin(2 * math.pi * 220 * i / RATE))] * CH])
fmt = pb.AudioFormat(samplingRate=RATE, channels=pb.AudioFormat.Stereo if CH == 2 else pb.AudioFormat.Mono, format=pb.AudioFormat.AUD_FMT_S16, mode=MODE); sent = 0; t0 = time.time()

def packets():
    global sent
    while True:
        a = sent % RATE * 2 * CH; sent += STEP
        if MODE == 1: time.sleep(max(0, t0 + sent / RATE - time.time()))
        if sent % (RATE * 3) < STEP: print('넣은 소리 %.0f초' % (sent / RATE), flush=True)
        yield pb.AudioPacket(format=fmt, timestamp=int(time.time() * 1e6), audio=one[a:a + STEP * 2 * CH])

stub = rpc.EmulatorControllerStub(grpc.insecure_channel('localhost:' + (sys.argv[1] if len(sys.argv) > 1 else '8554')))
for n in range(600):                                              # 끊기면 다시 잇는다
    was = sent; t = time.time()
    try: stub.injectAudio(packets()); print('끝남', flush=True)
    except grpc.RpcError as e: print('%s 마이크에 넣는 길이 끊김: %s %s · %.0f초 동안 넣은 소리 %.1f초' % (time.strftime('%H:%M:%S'), e.code(), e.details(), time.time() - t, (sent - was) / RATE), flush=True)
    time.sleep(2)
