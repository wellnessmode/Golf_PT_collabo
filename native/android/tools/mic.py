#!/usr/bin/env python3
"""에뮬레이터 마이크에 1초마다 '딱' 소리를 들려준다. GitHub 컴퓨터에는 소리 장치가 없어, 에뮬레이터가 열어 둔 길(injectAudio)로 넣는다.
쓰는 법: python3 mic.py [포트]   (에뮬레이터는 -grpc <포트> 로 켠다. pip: grpcio grpcio-tools)
폰이 마이크를 읽는 만큼만 흘러가므로, 녹음에 남은 딱 소리의 간격이 1초이면 그 사이에 빠진 소리가 없다는 뜻이다."""
import math, os, struct, sys, tempfile, time
import grpc, grpc_tools
from grpc_tools import protoc

lib = os.path.join(os.environ['ANDROID_HOME'], 'emulator', 'lib'); std = os.path.join(os.path.dirname(grpc_tools.__file__), '_proto'); out = tempfile.mkdtemp()
if protoc.main(['', '-I' + lib, '-I' + std, '--python_out=' + out, '--grpc_python_out=' + out, os.path.join(lib, 'emulator_controller.proto')]): sys.exit('proto 를 읽지 못함')
sys.path.insert(0, out)
import emulator_controller_pb2 as pb, emulator_controller_pb2_grpc as rpc

RATE = 16000; STEP = RATE // 50                                   # 20ms 씩. 딱 소리(0.1초) 사이에는 낮고 작은 소리를 깔아, 빈 소리로 바뀐 곳이 드러나게 한다
one = struct.pack('<%dh' % RATE, *[int(12000 * math.sin(2 * math.pi * 1000 * i / RATE)) if i < RATE // 10 else int(200 * math.sin(2 * math.pi * 220 * i / RATE)) for i in range(RATE)])
fmt = pb.AudioFormat(samplingRate=RATE, channels=pb.AudioFormat.Mono, format=pb.AudioFormat.AUD_FMT_S16); sent = 0

def packets():
    global sent
    while True:
        a = sent % RATE * 2; sent += STEP
        yield pb.AudioPacket(format=fmt, timestamp=int(time.time() * 1e6), audio=one[a:a + STEP * 2])

stub = rpc.EmulatorControllerStub(grpc.insecure_channel('localhost:' + (sys.argv[1] if len(sys.argv) > 1 else '8554')))
for n in range(600):                                              # 끊기면 다시 잇는다. 끊기지 않은 채 소리가 멎는 것은 emu.py 가 녹음 파일을 보고 안다
    t = time.time()
    try: stub.injectAudio(packets()); w = '끝남'
    except grpc.RpcError as e: w = '%s %s' % (e.code(), e.details())
    print('%s 마이크에 넣는 길이 끊김(%.0f초 만에): %s' % (time.strftime('%H:%M:%S'), time.time() - t, w), flush=True)
    time.sleep(1)
