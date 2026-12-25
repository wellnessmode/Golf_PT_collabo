#!/usr/bin/env python3
"""에뮬레이터 마이크에 사람 말 비슷한 소리를 끝까지 들려준다. 1초마다 '딱'(1000Hz, 0.1초)을 얹어, 서버가 받은 파일에서 빠진 데를 셀 수 있게 한다.
쓰는 법: python3 sound.py [포트=8554]     녹음이 켜진 뒤에 부른다(run.js 의 E2E_MIC). 에뮬레이터는 -grpc <포트> 로 켜고 adb root 를 해 둔다. pip: grpcio grpcio-tools
에뮬레이터가 넣어 준 소리를 어느 틈에 받지 않게 되는 일이 있어, 폰에 저장된 녹음의 끝을 5초마다 보고 비어 있으면 다시 넣는다."""
import array, math, os, signal, struct, subprocess, sys, tempfile, time

PORT = sys.argv[1] if len(sys.argv) > 1 else '8554'; RATE = 16000; STEP = RATE // 50
REC = '/data/data/kr.nationalgym.pt.trial/no_backup/rec'

def voice():
    """8초짜리: 낱말처럼 1초에 네댓 번 커졌다 작아지고, 문장 사이에 쉰다"""
    out = array.array('h'); ph = 0.0
    for i in range(8 * RATE):
        t = i / RATE; f0 = 145 + 22 * math.sin(2 * math.pi * 0.7 * t) + 9 * math.sin(2 * math.pi * 2.3 * t); ph += 2 * math.pi * f0 / RATE
        env = 0.0 if t % 4 > 3.3 else max(0.0, math.sin(2 * math.pi * 2.2 * t)) ** 0.6
        f1 = 520 + 260 * math.sin(2 * math.pi * 1.1 * t); f2 = 1500 + 600 * math.sin(2 * math.pi * 0.9 * t + 1)
        x = sum(math.sin(k * ph) * (math.exp(-((k * f0 - f1) / 160) ** 2) + 0.6 * math.exp(-((k * f0 - f2) / 240) ** 2) + 0.03) for k in range(1, 19))
        if i % RATE < RATE // 10: v = 13000 * math.sin(2 * math.pi * 1000 * i / RATE)
        else: v = 5200 * env * x + 120 * math.sin(2 * math.pi * 220 * t)
        out.append(int(max(-30000, min(30000, v))))
    return out.tobytes()

def feed():
    import grpc, grpc_tools
    from grpc_tools import protoc
    lib = os.path.join(os.environ['ANDROID_HOME'], 'emulator', 'lib'); std = os.path.join(os.path.dirname(grpc_tools.__file__), '_proto'); out = tempfile.mkdtemp()
    if protoc.main(['', '-I' + lib, '-I' + std, '--python_out=' + out, '--grpc_python_out=' + out, os.path.join(lib, 'emulator_controller.proto')]): sys.exit('proto 를 읽지 못함')
    sys.path.insert(0, out)
    import emulator_controller_pb2 as pb, emulator_controller_pb2_grpc as rpc
    snd = voice(); fmt = pb.AudioFormat(samplingRate=RATE, channels=pb.AudioFormat.Mono, format=pb.AudioFormat.AUD_FMT_S16); at = [0]
    def packets():
        while True:
            a = at[0] % len(snd); at[0] += STEP * 2
            yield pb.AudioPacket(format=fmt, timestamp=int(time.time() * 1e6), audio=snd[a:a + STEP * 2])
    stub = rpc.EmulatorControllerStub(grpc.insecure_channel('localhost:' + PORT))
    while True:
        try: stub.injectAudio(packets()); w = '끝남'
        except grpc.RpcError as e: w = '%s %s' % (e.code(), e.details())
        print('마이크에 넣는 길이 끊김: ' + w, flush=True); time.sleep(1)

def loud():
    """폰에 저장된 녹음의 끝 1초에서 가장 큰 값. 녹음이 없으면 None"""
    try: b = subprocess.run(['adb', 'exec-out', 'f=$(ls -t %s/*/*.pcm 2>/dev/null | head -1); [ -n "$f" ] && tail -c 32000 "$f"' % REC], capture_output=True, timeout=20).stdout
    except subprocess.TimeoutExpired: return None
    x = array.array('h', b[:len(b) // 2 * 2]); return max(max(x), -min(x)) if len(x) > 8000 else None

def main():
    t0 = time.time(); kid = None; quiet = 0; first = True; signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    def go(): return subprocess.Popen([sys.executable, os.path.abspath(__file__), PORT, 'feed'])
    try:
        kid = go()
        while True:
            time.sleep(3 if first else 5); v = loud()
            if v is None: quiet = 0; continue
            if v > 1000:
                if first: first = False; print('마이크에 소리가 들어감: %.0f초 만에, 크기 %d' % (time.time() - t0, v), flush=True)
                quiet = 0; continue
            quiet += 1
            if quiet >= (4 if first else 2): quiet = 0; print('소리가 멎어 다시 넣음 (%.0f초째, 크기 %d)' % (time.time() - t0, v), flush=True); kid.kill(); kid.wait(); time.sleep(1); kid = go()
    finally:
        if kid: kid.kill()

if __name__ == '__main__': feed() if sys.argv[2:] == ['feed'] else main()
