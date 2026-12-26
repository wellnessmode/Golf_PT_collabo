#!/usr/bin/env python3
"""진짜 녹음기(Recorder · Gear · Mic.c · RecLogic · RecStore)를 흉내 낸 아이폰 위에서 돌려, 수업 중에 있을 만한 일을 겪게 한다. 소리를 잃으면 틀린 것이다.
시뮬레이터는 화면 밖에서도 마이크를 켜게 해 주지만 아이폰은 거절한다. 그 규칙(애플의 AudioSessionTypes.h 에 적힌 것)을 fake/ 가 흉내 낸다. 진짜 아이폰은 아니므로 마지막은 폰으로 확인한다.
맥이 없어도 된다(리눅스의 Swift 로 2~3분).
쓰는 법: python3 native/ios/tests/phone/phone.py [상황 이름 …]      자세한 기록: native/ios/out/phone/<상황>.txt
        NG_RACE=1 을 앞에 붙이면 두 줄이 같은 값을 함께 건드리는 곳까지 찾는다(몇 배 느리다)"""
import os, re, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); IOS = os.path.dirname(os.path.dirname(HERE)); OUT = os.path.join(IOS, 'out/phone'); PKG = os.path.join(OUT, 'package')

def put(to, text):
    f = os.path.join(PKG, to); os.makedirs(os.path.dirname(f), exist_ok=True)
    if not os.path.exists(f) or open(f, encoding='utf-8').read() != text: open(f, 'w', encoding='utf-8').write(text)       # 바뀐 것만 써야 다시 만드는 데 걸리는 시간이 준다
def fake(name, to): put(to, open(os.path.join(HERE, 'fake', name), encoding='utf-8').read())
def real(path, to, *swap):
    t = open(os.path.join(IOS, path), encoding='utf-8').read()
    for a, b, n in swap:
        got = len(re.findall(a, t))
        if got != n if n else not got: sys.exit(f'{path}: 바꿀 곳이 {got}개입니다({n or "하나 이상"}이어야 함): {a}')
        t = re.sub(a, b, t)
    put(to, t)

# 리눅스에는 #selector 와 as NSError 가 없어 그 자리만 바꾼다. 나머지는 앱에 들어가는 글 그대로다.
nserror = (r'\b(error|e) as NSError\)', r'\1 as! NSError)', None)
real('App/Recorder.swift', 'Sources/App/Recorder.swift', (r'^import AVFAudio\n', 'import AVFAudio\nimport CAudio\nimport Glibc\n', 1),
     (r'c\.addObserver\(self, selector: #selector\((\w+)\), name: (.+), object: nil\)', r'_ = c.addObserver(forName: \2, object: nil, queue: nil) { [weak self] n in self?.\1(n) }', 5), (r'@objc private func on', 'private func on', 5))
real('App/Gear.swift', 'Sources/App/Gear.swift', (r'^import AVFAudio\n', 'import AVFAudio\nimport CAudio\n', 1), (r'let e = error as NSError\n', 'let e = error as! NSError\n', 1), nserror)
real('App/Notes.swift', 'Sources/App/Notes.swift', nserror)
real('App/Mic.c', 'Sources/CAudio/Mic.c'); real('App/Mic.h', 'Sources/CAudio/include/Mic.h')
for f in ('RecLogic', 'RecStore', 'Sound', 'Watch'): real(f'Core/Sources/PTCore/{f}.swift', f'Sources/PTCore/{f}.swift')
for a, b in (('AVFAudio.swift', 'AVFAudio/s.swift'), ('CallKit.swift', 'CallKit/c.swift'), ('UIKit.swift', 'UIKit/u.swift'), ('UserNotifications.swift', 'UserNotifications/n.swift'), ('app.swift', 'App/app.swift'), ('main.swift', 'App/main.swift'),
             ('audio.c', 'CAudio/audio.c'), ('AudioToolbox.h', 'CAudio/include/AudioToolbox/AudioToolbox.h'), ('mach_time.h', 'CAudio/include/mach/mach_time.h')): fake(a, 'Sources/' + b)
put('Sources/CAudio/include/module.modulemap', 'module CAudio { header "Mic.h" export * }\n')
put('Package.swift', '''// swift-tools-version:5.9
import PackageDescription
let package = Package(name: "Phone", targets: [
    .target(name: "CAudio"), .target(name: "AVFAudio", dependencies: ["CAudio"]), .target(name: "CallKit"), .target(name: "UIKit"), .target(name: "UserNotifications"), .target(name: "PTCore"),
    .executableTarget(name: "App", dependencies: ["CAudio", "AVFAudio", "CallKit", "UIKit", "UserNotifications", "PTCore"]),
])
''')
RACE = os.environ.get('NG_RACE') == '1'; BUILD = os.path.join(PKG, '.race' if RACE else '.build'); skip = os.path.join(OUT, 'race.txt')
t = time.time(); p = subprocess.run(['swift', 'build', '-c', 'release', '--package-path', PKG, '--scratch-path', BUILD, *(['--sanitize=thread'] if RACE else [])], capture_output=True, text=True)
if p.returncode: sys.exit('\n'.join(x for x in (p.stdout + p.stderr).splitlines() if ' error: ' in x)[:6000] or p.stdout[-3000:] + p.stderr[-3000:])
print(f'만드는 데 {time.time() - t:.0f}초')

# fk = 흉내 낸 하드웨어의 숫자들. 상황을 만드는 줄이 아무 때나 바꾸는 것이 하는 일이다. Mark = 값을 넘겨받은 배열을 다 쓴 뒤에 주인이 그 자리에 이어 쓰는 것(Mark · Piece. Swift 가 세는 수로 차례가 지켜지는데 도구가 그 셈을 보지 못한다).
open(skip, 'w').write('race:^fk$\nrace:PTCore4Mark\nrace:RecStoreC5Piece\n')
# strict = 화면 밖에서는 혼자 쓰는 것으로도 켜 주지 않는다. HARD = 듣고 있는 것이 있어도 하나 더 켜는 것을 거절한다. 아이폰이 어느 쪽인지 문서로는 알 수 없어 다 해 본다.
runs = []
def add(name, *args, **env): runs.append((name, args, env))
for tag, env in (('', {}), ('-hard', {'HARD': '1'})):
    add('수신기빠짐' + tag, 'unplug', 'strict', **env); add('수신기빠짐-느슨' + tag, 'unplug', **env)
    for k in ('1', '3'): add(f'바뀌며{k}초조용' + tag, 'pause', 'strict', PAUSE=k, **env)
    add('빈소리' + tag, 'zeros', 'strict', **env); add('늦은끝났음' + tag, 'late', 'strict', **env)
    add('앞의것이꺼짐' + tag, 'dies', 'strict', **env); add('앞의것이꺼짐-두채널' + tag, 'dies', 'two', 'strict', **env)
    for d in ('0', '0.1', '0.2', '0.35', '0.5'): add(f'통화끝-{d}' + tag, 'call', 'strict', SLOW='0.35', DELTA=d, **env)
    add('바꿔듣기' + tag, 'swap', 'bg', 'strict', **env); add('새것이조용' + tag, 'newdead', 'strict', **env)
add('수신기빠짐-40초', 'unplug', 'strict', 'long'); add('긴통화', 'longcall', 'strict'); add('통화-이름모름', 'call', 'strict', 'blank'); add('수신기빠짐-이름모름', 'dies', 'two', 'strict', 'blank'); add('긴통화-음악', 'longcall', 'music')
add('켜는중끊김', 'startcut'); add('소리기능다시시작', 'reset'); add('44100-켜기', 'rate'); add('44100-도중', 'rate', 'mid')
for b in ((), ('bg', 'strict')): add('꽂음' + '-잠금' * bool(b), 'plug', *b); add('늦게두채널' + '-잠금' * bool(b), 'plug', 'lazy', *b); add('헐거운자리' + '-잠금' * bool(b), 'flap', *b)
for b in ((), ('bg', 'strict')): add('늦게꽂힘' + '-잠금' * bool(b), 'plug', 'held', 'hush', *b); add('말없이꽂힘' + '-잠금' * bool(b), 'plug', 'mum', 'hush', *b)
add('꽂음-잠금-열기', 'plug', 'bg', 'strict', 'open', HARD='1'); add('폰마이크', 'plugged', 'none'); add('폰마이크-늦게아는이름', 'plugged', 'none', 'blank'); add('처음부터꽂음', 'plugged'); add('처음부터꽂음-늦게아는이름', 'plugged', 'blank'); add('처음부터꽂음-늦게두채널', 'plugged', 'lazy');
for k in ('0.2', '0.4'): add(f'켜는데{k}초', 'plugged', 'lazy', START=k); add(f'켜는데{k}초-도중', 'plug', 'lazy', START=k); add(f'켜는데{k}초-잠금', 'plug', 'lazy', 'bg', 'strict', START=k)
for k in ('0', '0.2', '0.4'): add(f'마이크늦게바뀜-{k}', 'plugged', 'held', START=k); add(f'마이크늦게바뀜-조용히-{k}', 'plugged', 'held', 'hush', START=k); add(f'채널늦게-조용히-{k}', 'plugged', 'lazy', 'hush', START=k); add(f'채널늦게-조용히-도중-{k}', 'plug', 'lazy', 'hush', START=k)
add('바꿔듣기-화면', 'swap'); add('새것이조용-화면', 'newdead', 'fg')
add('도중에끔', 'stop'); add('첫소리기다리다끔', 'stop', 'mute'); add('늦은알림허용', 'notif'); add('알림거절', 'notif', 'no'); add('다른앱소리', 'video'); add('앱을밀어서끔', 'dying'); add('통화중에밀어서끔', 'dying', 'cut'); add('갑자기꺼진뒤', 'after', FIRST='crash'); add('혼자쓰다다른앱소리', 'video', 'alone')
for n, w in (('빠짐알림', 'slip'), ('빠지고통화', 'slipcall'), ('통화중폰마이크', 'callroute'), ('잠깐빠짐', 'loose'), ('다시꽂음', 'again'), ('빠짐알림-열기', 'slipopen'), ('화면에서빠짐', 'slipseen'), ('폰마이크만', 'phoneonly'), ('소리없음', 'mute'), ('켜자마자잠금', 'locked'), ('헤드셋없어짐', 'headsetgone'), ('헤드셋대신수신기', 'headsetusb')): add(n, w, 'strict')
add('번갈아말함', 'talk'); add('번갈아말함-잠금', 'talk', 'bg', 'strict'); add('번갈아말함-잡음', 'talk', NOISE='0.0007'); add('헤드셋돌아옴', 'headset'); add('헤드셋돌아옴-알려줌', 'headset', 'tell')
for k in [*range(1, 25), 59, 174, 747, 3189]: add(f'마구잡이-{k}', 'chaos', SEED=str(k))      # 온갖 일이 정해진 차례로 마구 겹친다(59·174·747·3189 는 잘못을 찾아낸 차례)
if sys.argv[1:]: runs = [r for r in runs if any(x in r[0] or x in r[1] for x in sys.argv[1:])]

def go(r):
    name, args, env = r; home = os.path.join(OUT, 'home', name); shutil.rmtree(home, ignore_errors=True); os.makedirs(home)
    def run(*a): p = subprocess.run([os.path.join(BUILD, 'release/App'), *a], env={**os.environ, 'HOME': home, 'XDG_CONFIG_HOME': home, 'HROOT': home, **env, **({'TSAN_OPTIONS': 'suppressions=' + skip} if RACE else {})}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=200); return p.returncode, p.stdout.decode(errors='replace')
    try:
        first = run(env['FIRST'])[1] if 'FIRST' in env else ''       # 앞 이야기: 같은 폰에서 앱이 먼저 한 번 돈다
        code, text = run(*args); text = first + text
    except subprocess.TimeoutExpired as e: code, text = 'x', (e.stdout or b'').decode(errors='replace') + '\n틀림: 200초가 지나도 끝나지 않음\n'
    open(os.path.join(OUT, name + '.txt'), 'w', encoding='utf-8').write(text); return name, code, text
bad = 0
with ThreadPoolExecutor(3 * os.cpu_count() if RACE else len(runs) or 1) as pool:       # 거의 모두 기다리는 시간이라 나란히 돌려도 처리기를 쓰지 않는다
    for name, code, text in pool.map(go, runs):
        end = [x for x in text.splitlines() if x.startswith('끝')]; bad += code != 0
        print(('맞음 ' if code == 0 else '틀림 ') + name + ' · ' + (end[-1][2:] if end else f'끝까지 돌지 못함({code})'))
        if code: print('   ' + '\n   '.join(text.splitlines()[-40:]))
print(f'{len(runs)}가지 가운데 {bad}가지 틀림'); sys.exit(1 if bad else 0)
