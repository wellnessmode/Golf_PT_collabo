#!/usr/bin/env python3
"""짝지은 아이폰·애플워치 시뮬레이터로 워치 앱을 시험한다. GitHub Actions 의 맥에서만 쓴다.
쓰는 법: python3 native/ios/tests/watch.py <Products> <결과 폴더> [포트]

  1. 화면: 디자인(native/shared/faces/apple-*.svg)의 숫자로 멈춰 세운 화면을 하나씩 찍고, 모든 크기의 워치를 한 장(faces.png)에 그린다.
  2. 잇기: 폰에서 진짜로 녹음을 켜고, 끊고, 잇고, 앱을 멎게 하고 없애면서 워치에 그대로 보이고 떨리는지 본다.
맥이 바쁘면 무엇이든 늦게 온다. 그래서 일이 생길 때까지 기다린 뒤, 두 앱이 스스로 적은 때(ms, 같은 맥의 시계)로만 판정한다."""
import json, os, plistlib, re, signal, subprocess, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PROD, OUT = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
PORT = int(sys.argv[3]) if len(sys.argv) > 3 else 8090
PHONE, WATCH = 'kr.nationalgym.pt', 'kr.nationalgym.pt.watchkitapp'
os.makedirs(OUT, exist_ok=True)
T0, bad, good = time.time(), [], []

def say(*a): print('%6.1f ' % (time.time() - T0) + ' '.join(str(x) for x in a), flush=True)
def cmd(*a, timeout=120):
    try: p = subprocess.run(a, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired: return 124, '%d초 안에 끝나지 않음' % timeout
    return p.returncode, (p.stdout + p.stderr).strip()
def sim(*a, timeout=120): return cmd('xcrun', 'simctl', *a, timeout=timeout)
def check(ok, what, more=''):
    (good if ok else bad).append(what); say('맞음' if ok else '틀림', what, more); return ok
def until(f, secs, every=0.5):
    end = time.time() + secs
    while True:
        try: v = f()
        except (OSError, ValueError, RuntimeError): v = None
        if v or time.time() > end: return v
        time.sleep(every)

# ---- 기기 ----

def devices():
    d = json.loads(sim('list', '-j')[1]); ver = lambda r: [int(x) for x in r['version'].split('.')]
    def pick(kind, names):
        for r in sorted((r for r in d['runtimes'] if r['isAvailable'] and r['identifier'].split('.')[-1].startswith(kind)), key=ver, reverse=True):
            for n in names:
                t = [k for k in r.get('supportedDeviceTypes', []) if re.fullmatch(n, k['name'])]
                if t: return r, max(t, key=lambda k: int(re.search(r'\d+', k['name'])[0]))
        raise SystemExit('쓸 수 있는 %s 시뮬레이터가 없습니다' % kind)
    out = []
    for kind, names in (('iOS', [r'iPhone \d+ Pro', r'iPhone \d+']), ('watchOS', [r'Apple Watch Series \d+ \(46mm\)', r'Apple Watch Series \d+ \(4\dmm\)'])):
        r, t = pick(kind, names); u = sim('create', 'NG-' + kind, t['identifier'], r['identifier'])[1].splitlines()[-1]
        out.append(u); say(kind, r['version'], t['name'], u)
        pref = os.path.expanduser('~/Library/Developer/CoreSimulator/Devices/%s/data/Library/Preferences' % u); os.makedirs(pref, exist_ok=True)
        with open(pref + '/.GlobalPreferences.plist', 'wb') as f: plistlib.dump({'AppleLanguages': ['ko-KR', 'en-US'], 'AppleLocale': 'ko_KR'}, f)
    c, o = sim('pair', out[1], out[0]); say('짝짓기', c, o)
    return out

# 처음 켠 시뮬레이터에서 시험과 상관없이 맥을 붙잡는 일꾼(sim.sh 의 idle 과 같은 까닭). 폰과 워치를 잇는 것은 남긴다
IDLE = 'suggestd mediaanalysisd photoanalysisd amsengagementd siriactionsd fitnessintelligenced fitnesscoachingd healthd newsd weatherd modelcatalogd intelligenceplatformd siriinferenced siriknowledged triald duetexpertd mobile.softwareupdated ecosystemanalyticsd icloudmailagent dataaccess.dataaccessd spotlightknowledged spotlightknowledged.updater'.split()
def calm(u, more=()):
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as p: list(p.map(lambda n: [sim('spawn', u, 'launchctl', x, 'system/com.apple.' + n) for x in ('disable', 'bootout')], [*IDLE, *more]))

def daemons(u, name, mins=4):
    """잇지 못할 때: 폰과 워치를 잇는 시스템 일꾼의 기록 끝부분"""
    o = sim('spawn', u, 'log', 'show', '--last', '%dm' % mins, '--style', 'compact', '--predicate', '(process == "wcd" OR process == "appconduitd" OR process == "PTLog" OR process == "PTWatch") AND (subsystem CONTAINS "wcd" OR subsystem CONTAINS "WatchConnectivity" OR subsystem CONTAINS[c] "conduit" OR category CONTAINS[c] "wc")', timeout=180)[1].splitlines()
    print('=== 시스템 %s %d줄' % (name, len(o))); print('\n'.join(x[:260] for x in o[-70:]))

def home(u, app):
    c, o = sim('get_app_container', u, app, 'data', timeout=60)
    if c: raise RuntimeError(o)
    return o.splitlines()[-1]
class Log:
    """앱이 스스로 적은 기록(probe.log): [(때 ms, 글)]"""
    def __init__(self, u, app): self.u, self.app, self.dir = u, app, None
    def all(self):
        if not self.dir: self.dir = home(self.u, self.app)
        try: t = open(self.dir + '/Documents/probe.log', encoding='utf-8').read()
        except OSError: return []
        return [(int(a), b) for a, _, b in (x.partition(' ') for x in t.splitlines()) if a.isdigit()]
    def since(self, t, r): return [(a, b) for a, b in self.all() if a >= t and re.search(r, b)]
    def wait(self, t, r, secs): v = until(lambda: self.since(t, r), secs); return v[0] if v else None
def now(): return int(time.time() * 1000)
def shot(u, name): c, o = sim('io', u, 'screenshot', os.path.join(OUT, name + '.png'), timeout=60); return c == 0 or say('그림을 찍지 못함', name, o[-200:])
def launch(u, app, *args, fresh=False): return sim('launch', *(['--terminate-running-process'] if fresh else []), u, app, *args, timeout=90)
def pid(u, app):
    for x in sim('spawn', u, 'launchctl', 'list')[1].splitlines():
        if 'UIKitApplication:' + app + '[' in x and x.split()[0].isdigit(): return int(x.split()[0])

def web(js, wait=30):
    """폰의 화면(웹)에서 돌린다"""
    r = urllib.request.Request('http://localhost:%d/run?wait=%d' % (PORT, wait), js.encode()); d = json.loads(urllib.request.urlopen(r, timeout=wait + 10).read())
    if d.get('err'): raise RuntimeError('화면 오류 %s %s' % (d['err'], d.get('msg')))
    return d.get('r')

# ---- 1. 화면 ----

FACES = ['rec', 'cut', 'back', 'end', 'dim', 'lost', 'none', 'dead', 'asking', 'unsure', 'dimcut']
def faces(w):
    for f in FACES:
        t = now(); c, o = launch(w, WATCH, '-ngFace', f, fresh=True)
        ok = LW.wait(t, '^화면 상태 active', 60); time.sleep(2.5); check(bool(ok) and shot(w, 'face-' + f), '화면 ' + f, '' if ok else o[-200:])
    t = now(); launch(w, WATCH, '-ngFace', 'rec', '-ngSheet', '1', fresh=True); g = LW.wait(t, '^그림 ', 120)
    if check(bool(g) and int(g[1].split()[1]) > 50_000, '모든 크기를 한 장에', g): cmd('cp', LW.dir + '/Documents/faces.png', OUT)

# ---- 2. 잇기 ----

def link(p, w):
    server = subprocess.Popen([sys.executable, os.path.join(HERE, 'server.py'), p, os.path.join(OUT, 'phone'), str(PORT)], stdout=open(os.path.join(OUT, 'server.log'), 'w'), stderr=subprocess.STDOUT)
    try: talk(p, w)
    except Exception:                       # 진짜 로그인 화면이 떴을 수도 있다(이름이 나온다). 알아볼 수 없게 줄여서만 남긴다
        f = os.path.join(OUT, 'phone.png'); sim('io', p, 'screenshot', f); cmd('sips', '--resampleWidth', '36', f); raise
    finally: server.terminate(); print('=== 시험 서버'); print(open(os.path.join(OUT, 'server.log'), encoding='utf-8').read()[-1500:])

def woke(p):
    """워치가 물었는데 폰의 앱이 켜지지 않았을 때: 시스템이 무엇을 했는지. 물음이 폰에 닿기는 했으면 True"""
    o = sim('spawn', p, 'log', 'show', '--last', '4m', '--info', '--style', 'compact', '--predicate', '(process == "wcd" AND eventMessage CONTAINS[c] "%s") OR (process == "wcd" AND (eventMessage CONTAINS[c] "launch" OR eventMessage CONTAINS "PayloadSendType")) OR (process == "runningboardd" AND eventMessage CONTAINS "app<%s(" AND (eventMessage CONTAINS "launch" OR eventMessage CONTAINS "xited" OR eventMessage CONTAINS "erminat"))' % (PHONE, PHONE), timeout=180)[1].splitlines()
    print('=== 폰을 깨우는 일 %d줄' % len(o)); print('\n'.join(x[:330] for x in o[:25] + o[25:][-35:])); return any('PayloadSendType: Message' in x or 'sendMessage' in x or 'attempting launch' in x for x in o)
def busy(what):
    say(what, '짐', cmd('sysctl', '-n', 'vm.loadavg')[1], '바쁜 것', ', '.join(re.sub(r'^\s*([\d.]+)\s+.*?([^/]+)$', r'\2 \1', x) for x in cmd('ps', '-Aro', 'pcpu=,comm=')[1].splitlines()[:16]))
def rest(secs):
    """처음 켠 두 기기는 한동안 맥을 다 차지한다. 가라앉을 때까지(길어야 secs 초) 기다린다"""
    until(lambda: float(re.findall(r'[\d.]+', cmd('sysctl', '-n', 'vm.loadavg')[1])[0]) < 25, secs, 10); busy('쉼')

def talk(p, w):
    sig = lambda n: sim('spawn', p, 'notifyutil', '-p', 'ng.' + n)
    # 주소는 켤 때 주지 않고 폰에 적어 둔다: 워치가 물어 시스템이 화면 밖에서 켠 앱도 시험 화면을 연다
    for k, v in (('ngURL', 'http://localhost:%d/t/page.html' % PORT), ('ngSynth', '1')): sim('spawn', p, 'defaults', 'write', PHONE, k, v)
    open_ = lambda **k: launch(p, PHONE, **k)
    t = now(); launch(w, WATCH, fresh=True); a = LW.wait(t, '^폰과 이음', 60); say('워치', a)
    if not a: launch(w, WATCH, fresh=True); a = LW.wait(t, '^폰과 이음', 200); say('워치 앱을 다시 켬', a)      # 막 깔고 처음 켠 앱을 시스템이 알아보지 못한 때
    t = now(); say('폰', open_(fresh=True)[1][-120:]); ready = until(lambda: web("return window.NGNative ? 'ios' : ''", 6) == 'ios', 120)
    b = LP.wait(t, '^워치 있음$', 300); say('폰', LP.since(t, '^워치'))
    if not check(bool(ready), '폰의 앱이 뜸') or not check(bool(a and b), '폰이 워치와 워치 앱을 알아봄', '%s %s' % (a, b)): daemons(p, '폰', 12); daemons(w, '워치', 12); return
    say('info', web("return N.call('info')")); near = LP.wait(t, '^워치 앱이 앞에 나옴', 60); say('폰', near)

    # 켜기
    t = now(); web("return N.call('start', { rid: 'w1', startAt: Date.now() - 60000, endAt: Date.now() + 3000000, until: Date.now() + 4500000, mic: '' })", 40)
    x, y = LP.wait(t, '^워치에 말함 rec', 30), LW.wait(t, '^들음 rec', 30); z = LW.wait(t, '^보임 rec', 10)
    if not check(bool(x and y and z), '켜면 바로 워치에 보임', '%s → %s → %s' % (x, y, z)): return
    say('말이 가는 데 %dms' % (y[0] - x[0])); time.sleep(3); shot(w, 'live-rec')

    # 폰의 앱이 화면을 떠나도 15초마다 온다
    # 시뮬레이터 사이의 길은 말을 30초쯤 모아 한꺼번에 건네기도 한다. 폰이 말한 때는 폰의 기록으로, 닿았는지는 워치의 기록으로 본다
    say('다른 앱', launch(p, 'com.apple.Preferences')[1][-80:]); time.sleep(3); t = now(); time.sleep(80); u = now(); n = lambda a: int(re.search(r'n=(\d+)', a)[1])
    g = [(a, n(b)) for a, b in LP.since(t, '^워치에 (말함|답함) rec') if a <= u]; d = [y[0] - x[0] for x, y in zip(g, g[1:])]
    check(len(g) >= 5 and all(v < 18_500 for v in d), '폰을 떠나도 15초마다 말함', d)
    until(lambda: {b for _, b in g} <= {n(b) for _, b in LW.since(t, '^(들음|답 .*) rec')}, 60); h = {n(b): a for a, b in LW.since(t, '^(들음|답 .*) rec')}
    check(all(b in h for _, b in g) and not LW.since(t, 'lost$'), '한 말이 모두 워치에 닿고 그동안 확인 안 됨이 없음', '걸린 시간 %s' % [h[b] - a for a, b in g if b in h])

    # 통화 → 멈춤 → 이어짐
    t = now(); sig('call'); x, y, z = LP.wait(t, '^워치에 말함 cut', 30), LW.wait(t, '^들음 cut', 60), LW.wait(t, '^떨림 cut', 60); k = LW.wait(t, '^(놓아 둔 것|들음|답 .*) cut', 5); time.sleep(1); shot(w, 'live-cut')
    if check(bool(x and y and z), '통화가 오면 멈춤이 보이고 떨림', '%s → %s → %s' % (x, y, z)): check(max(x[0] + 1_000, k[0] - 100) <= z[0] < max(x[0] + 5_500, k[0] + 1_500), '멈추고 3초쯤에(그보다 늦게 알았으면 알자마자) 떨림', '%dms, 워치에 닿은 때 %dms' % (z[0] - x[0], k[0] - x[0]))
    time.sleep(8); t = now(); sig('hangup'); time.sleep(1); sig('ended'); y, z, s = LW.wait(t, '^들음 rec', 60), LW.wait(t, '^떨림 back', 30), LW.wait(t, '^보임 back', 10); shot(w, 'live-back'); e = LW.wait(t, '^보임 rec', 20)
    if check(bool(y and z and s and e), '이어지면 보이고 떨림', '%s → %s → %s' % (s, z, e)): check(7_000 < e[0] - s[0] < 10_500, '8초 동안 보임', '%dms' % (e[0] - s[0]))

    # 손목을 내림 → 어두운 화면. 분까지만 보이고 떨리지 않는다. 다시 들면 초까지 보인다. 2분이 지나면 워치가 스스로 시계로 돌아가므로 그 전에 든다
    t = now(); say('어둡게', always(w)); d = LW.wait(t, '^화면 상태 inactive', 30)
    if check(bool(d), '손목을 내림', d):
        time.sleep(35); shot(w, 'live-dim'); g = [b for _, b in LW.since(d[0], '^어두운 그림') if 'PT 수업일지' not in b]
        check(bool(g) and all(re.search(r' \d+분$', b) for b in g), '어두운 화면에는 분까지만', '%d장 가운데 확인 안 됨 %d장 %s' % (len(g), sum('확인 안 됨' in b for b in g), g[-3:]))
        check(not LW.since(d[0], '^떨림'), '어두운 동안 떨리지 않음'); say('어두운 동안 닿은 소식', [(round((a - d[0]) / 1000), b[:12]) for a, b in LW.since(d[0], '^(놓아 둔 것|들음) ')])
        t = now(); say('밝게', always(w)); y = LW.wait(t, '^화면 상태 active', 30)
        if not y: say('시계로 돌아가 있어 다시 엶', launch(w, WATCH)); y = LW.wait(t, '^화면 상태 active', 60)
        z = LW.wait(t, '^들음 rec|^답 .* rec', 60); time.sleep(2); shot(w, 'live-raised'); check(bool(y and z), '손목을 들면 다시 보임', '%s → %s' % (y, z))

    # 끝나기 5분 전
    open_(); until(lambda: web("return document.hidden ? '' : 'ok'", 6) == 'ok', 60)
    t = now(); web("return N.call('plan', { rid: 'w1', startAt: Date.now() - 2700000, endAt: Date.now() + 303000, until: Date.now() + 4500000 })"); y = LW.wait(t, '^떨림 end', 90); k = next(((a, b) for a, b in LW.since(t, '^(놓아 둔 것|들음|답 .*) rec') if int(re.search(r't=(\d+)', b)[1]) >= t), None); time.sleep(1); shot(w, 'live-end')      # 새 끝 시각을 담은 말이 닿은 때
    # 새 끝 시각이 5분 전보다 늦게 닿았으면 닿자마자 떨린다
    check(bool(y and k) and max(t + 2_000, k[0] - 100) <= y[0] < max(t + 5_500, k[0] + 1_500), '끝나기 5분 전에 떨림', '%s, 새 끝 시각이 닿음 %s' % (y and y[0] - t, k and k[0] - t))

    # 워치 앱을 나중에 열어도 바로 보인다
    web("return N.call('stop', { rid: 'w1' })"); sim('terminate', w, WATCH); time.sleep(3); until(lambda: web("return document.hidden ? '' : 'ok'", 6) == 'ok', 60)
    t = now(); web("return N.call('start', { rid: 'w2', startAt: Date.now() - 600000, endAt: Date.now() + 2400000, until: Date.now() + 4500000, mic: '' })", 40); x = LP.wait(t, '^워치에 놓음 rec', 30); time.sleep(20)
    # 폰의 말이 워치 앱을 화면 밖에서 먼저 켜 놓기도 한다. 앱이 앞에 나온 때부터 센다
    t = now(); launch(w, WATCH); a, y, z = LW.wait(t, '^화면 상태 active', 60), LW.wait(t, '^보임 rec', 60), LW.wait(t, '^답 ', 60); k = LW.since(t - 30_000, '^놓아 둔 것'); time.sleep(1); shot(w, 'live-later')
    if check(bool(x and a and y), '나중에 연 워치 앱에도 바로 보임', '%s → %s, 놓아 둔 것 %s, 답 %s' % (a, y, k, z)): check(y[0] - a[0] < 3_000, '열고 보이기까지', '%dms' % (y[0] - a[0]))
    t = now(); web("return N.call('stop', { rid: 'w2' })"); y = LW.wait(t, '^보임 none', 90); check(bool(y), '끄면 녹음 없음', y); shot(w, 'live-none')
    web("return N.call('start', { rid: 'w3', startAt: Date.now() - 2400000, endAt: Date.now() + 1200000, until: Date.now() + 4500000, mic: '' })", 40); LW.wait(t, '^보임 rec', 90)

    # 폰의 앱이 갑자기 없어짐 → 워치가 묻고 → 시스템이 앱을 화면 밖에서 켜고 → 멈췄다고 답한다
    launch(p, 'com.apple.Preferences'); time.sleep(3); t = now(); os.kill(pid(p, PHONE), signal.SIGKILL); say('폰의 앱을 없앰')
    y, z = LP.wait(t, '^앱 시작', 150), LW.wait(t, '^답 .*cut', 60); s = LW.wait(t, '^보임 cut', 10); time.sleep(1); shot(w, 'live-died')
    # 시뮬레이터 사이의 길이 막혀 물음이 폰에 닿지도 않는 때가 있다. 그때는 앱 탓이 아니므로 틀렸다고 하지 않고 알 수 없다고 적는다
    if y or woke(p): check(bool(y and z and s), '폰의 앱이 없어지면 물어서 깨우고 멈췄다고 보임', '%s → %s → %s' % (y, z, s))
    else: say('알 수 없음 폰의 앱이 없어지면 물어서 깨움: 물음이 폰의 시스템에 닿지 않음')
    t = now(); open_(); y = LW.wait(t, '^보임 none', 60); check(bool(y), '앱을 열면 꺼진 것을 앎', y)
    until(lambda: web("return document.hidden ? '' : 'ok'", 6) == 'ok', 60)
    t = now(); web("return N.call('start', { rid: 'w4', startAt: Date.now() - 2400000, endAt: Date.now() + 1200000, until: Date.now() + 4500000, mic: '' })", 40); LW.wait(t, '^보임 rec', 90)

    # 폰의 앱이 멎음 → 묻고 → 45초에 확인 안 됨 → 다시 돌면 이어짐
    k = pid(p, PHONE); last = LW.since(0, '^(들음|답) ')[-1][0]; t = now(); os.kill(k, signal.SIGSTOP); say('폰의 앱을 멎게 함', k)
    y, z = LW.wait(t, '^물음', 60), LW.wait(t, '^떨림 lost', 90); last = max([int(re.search(r't=(\d+)', b)[1]) if b[0] == '놓' else a for a, b in LW.since(0, '^(들음|답|놓아 둔 것) ') if '묵은' not in b and (z is None or a < z[0])]); time.sleep(1); shot(w, 'live-lost')      # 놓아 둔 것은 폰이 적은 때의 소식이다
    if check(bool(y and z), '소식이 없으면 먼저 묻고 확인 안 됨', '%s → %s' % (y, z)): check(31_000 < y[0] - last < 36_000 and 44_000 < z[0] - last < 48_500, '32초에 묻고 45초에 떨림', '%d %d' % (y[0] - last, z[0] - last))
    t = now(); os.kill(k, signal.SIGCONT); y = LW.wait(t, '^보임 (rec|end)', 60); check(bool(y), '다시 돌면 이어서 보임', y)
    say('info', web("return N.call('info')"))

def always(w):
    """시뮬레이터 창의 'Toggle Always On' 단추. 손목을 내린 것처럼 화면이 어두워지고, 다시 누르면 켜진다"""
    return cmd('osascript', '-e', """tell application "Simulator" to activate
tell application "System Events" to tell process "Simulator"
  set v to first window whose name contains "NG-watchOS"
  perform action "AXRaise" of v
  set r to ""
  repeat with e in (UI elements of toolbar 1 of v)
    set l to {contents of e}
    try
      set l to l & (UI elements of e)
    end try
    repeat with x in l
      try
        set h to (description of x as text) & "/" & (help of x as text) & "/" & (name of x as text)
        set r to r & h & "; "
        if h contains "Always On" then
          click x
          return "눌렀음"
        end if
      end try
    end repeat
  end repeat
  return "없음 " & r
end tell""", timeout=90)

def explore(p, w):
    """이 맥에서 무엇이 되는지 알아본다(NG_EXPLORE=1 일 때만)"""
    t = now(); launch(w, WATCH, '-ngFace', 'rec', fresh=True); LW.wait(t, '^화면 상태 active', 120)
    for i in range(2): t = now(); say('어둡게/밝게', always(w)); time.sleep(12); say(LW.since(t, '^(화면|어두운)')); shot(w, 'aod%d' % i); cmd('screencapture', '-x', os.path.join(OUT, 'mac%d.png' % i))
    say('글자 크기', sim('ui', w, 'content_size', 'accessibility-extra-extra-extra-large'), sim('ui', w, 'content_size')); launch(w, WATCH, '-ngFace', 'rec', fresh=True); time.sleep(8); shot(w, 'big'); sim('ui', w, 'content_size', 'large')

if __name__ == '__main__':
    p, w = devices(); LP, LW = Log(p, PHONE), Log(w, WATCH)
    for u, k in ((p, ()), (w, ())): say('켬', sim('boot', u, timeout=300)); calm(u, k)
    for u in (p, w): say('다 켜짐', sim('bootstatus', u, '-b', timeout=600)[1][-160:], cmd('sysctl', '-n', 'vm.loadavg')[1]); calm(u)
    busy('켠 뒤'); rest(480); say(cmd('memory_pressure', '-Q')[1][-60:])
    for u, a in ((p, 'Debug-iphonesimulator/PTLog.app'), (w, 'Debug-watchsimulator/PTWatch.app')):
        for i in range(8):
            c, o = sim('install', u, os.path.join(PROD, a), timeout=180)
            if c == 0: break
            say('설치 다시', o[-200:]); time.sleep(10)
        check(c == 0, '설치 ' + a)
    sim('privacy', p, 'grant', 'microphone', PHONE)
    say('시뮬레이터 창', cmd('open', '-a', cmd('xcode-select', '-p')[1] + '/Applications/Simulator.app', '--args', '-CurrentDeviceUDID', w)); time.sleep(20)      # 어두운 화면 단추가 여기에 있다
    for f in ([explore] if os.environ.get('NG_EXPLORE') == '1' else []) + [link]:
        try: f(p, w)
        except Exception as e: check(False, f.__name__ + ' 가 도중에 멈춤', '%s %s' % (type(e).__name__, e))
    busy('이은 뒤'); faces(w)
    for n, l in (('폰', LP), ('워치', LW)):
        a = [x for x in l.all() if '화면 상태' not in x[1]]; print('=== %s 앱의 기록 %d줄' % (n, len(a))); print('\n'.join('%.1f %s' % ((t / 1000 - T0), s[:200]) for t, s in a[-260:]))
    say('맞음 %d · 틀림 %d' % (len(good), len(bad)), bad); sys.exit(1 if bad else 0)
