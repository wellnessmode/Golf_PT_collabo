#!/usr/bin/env python3
"""워치 에뮬레이터에서 워치 앱을 실제로 돌려 보는 시험. 폰 시험(emu.py)의 도구를 함께 쓴다.

쓰는 법: python3 watch.py [--out 폴더] [--phone | --pair]
  화면 여섯 가지 · 어두운 화면 · 표시와 알림과 떨림 · 소식이 끊겼을 때 · 앱이 꺼졌다 켜졌을 때 · 네모난 화면과 큰 글자 · 일한 양(배터리)
  --phone   폰 에뮬레이터도 켜져 있다. 폰 앱의 진짜 녹음기가 보낸 말을 그대로 워치에 넣어, 녹음기에서 워치 화면까지 본다
  --pair    워치 에뮬레이터가 하나 더 켜져 있다. 거기에 폰 앱을 깔고 두 Play 서비스를 진짜로 이어, 폰 앱이 보낸 말이 스스로 워치에 닿는지 본다"""
import base64, json, os, re, subprocess, sys, threading, time
import emu
from emu import say, check, part, fact, until, sh, adb

PHONE, WATCH = ['-s', 'emulator-5554'], ['-s', 'emulator-5556']
PKG = emu.PKG
ACT, FEED = PKG + '/kr.nationalgym.pt.wear.WatchActivity', PKG + '/kr.nationalgym.pt.wear.Feed'
MIN = 60000
N = [int(time.time() * 1000)]

def use(who): emu.SER[:] = who
def now(): return emu.phone_ms()

# ---------------------------------------------------------------- 폰의 말 넣기

def word(s, **k):
    N[0] += 1; t = k.pop('t', None) or now()
    return dict({'v': 1, 'n': N[0], 's': s, 'at': 0, 'end': 0, 'cutAt': 0, 'why': '', 'gap': 0, 'backAt': 0, 'lv': 0, 'dead': False, 't': t}, **k)
def cast(how, b='', more=''): return sh("am broadcast --include-stopped-packages -n %s --es how %s %s %s" % (FEED, how, "--es b '%s'" % b if b else '', more))
def feed(w, how='word'): return cast(how, base64.b64encode(json.dumps(w).encode()).decode())
def look(dim=False):
    o = cast('look', '', '--ez dim true' if dim else ''); m = re.search(r'data="Look\((.*)\)"', o, re.S)
    if not m: raise RuntimeError('워치 앱이 답하지 않음: ' + o[:300])
    return dict(re.findall(r'(\w+)=(.*?)(?=, \w+=|$)', m[1], re.S))

def logs(pat, since=0):
    """앱의 기록 가운데 since 뒤의 것. 시계가 되돌아간 앞의 기록(지금보다 앞날의 것)은 버린다"""
    n = now() + 1500; return [(t, l.split(': ', 1)[-1]) for t, l in emu.logged(pat) if since < t <= n]
def desc():
    n = [x for x in emu.ui() if x.get('package') == PKG and x.get('content-desc')]
    return n[0]['content-desc'] if n else ''

# ---------------------------------------------------------------- 그림

def grab():
    p = '/tmp/shot.png'; open(p, 'wb').write(adb('exec-out', 'screencap', '-p', raw=True))
    s = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', p], stdout=subprocess.PIPE).stdout.decode().strip().split(',')
    return int(s[0]), int(s[1]), subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE).stdout
def pic(name):
    w, h, b = grab(); j = os.path.join(emu.OUT, name + '.jpg'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/shot.png', '-q:v', '3', j])
    say('화면 그림', name, '%dx%d' % (w, h), os.path.getsize(j) if os.path.exists(j) else 0)
    return w, h, b
def px(p, x, y):
    """설계 그림(226×226)의 자리에 있는 색"""
    w, h, b = p; k = min(w, h) / 226; i = (int((h - 226 * k) / 2 + y * k) * w + int((w - 226 * k) / 2 + x * k)) * 3; return tuple(b[i:i + 3])
def lit(p):
    """켜진 점의 비율. 어두운 화면에서는 15% 아래여야 한다. 둥근 화면 바깥도 셈에 넣지 않는다"""
    w, h, b = p; r = min(w, h) / 2; n = on = 0
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            if (x - w / 2) ** 2 + (y - h / 2) ** 2 > r * r: continue
            i = (y * w + x) * 3; n += 1; on += sum(b[i:i + 3]) > 90
    return on / n
def bright(p, x, y):
    """그 자리 둘레에서 가장 밝은 점. 요즘 워치(Wear OS 5 · 6)는 어두운 화면이 오래 이어지면 화면이 타지 않게 점무늬를 덧씌워 한 점만 보아서는 알 수 없다"""
    k = 226 / min(p[0], p[1]); return max((px(p, x + i * k, y + j * k) for i in (-1, 0, 1) for j in (-1, 0, 1)), key=sum)
def on_ring(p, deg):
    """맨 위에서 시계 방향으로 deg 도 돌아간 자리의 고리 색"""
    from math import radians, sin, cos
    return px(p, 113 + 107 * sin(radians(deg)), 113 - 107 * cos(radians(deg)))
near = lambda a, b, d=26: all(abs(x - y) <= d for x, y in zip(a, b))
AC, OFF, AC_DIM = (255, 107, 0), (43, 43, 48), (163, 69, 0)

# ---------------------------------------------------------------- 떨림과 알림

def buzzes(since):
    """앱이 떨리게 한 때와 종류(앱의 기록)"""
    return [(t, l.split()[1], '알림' in l) for t, l in logs('buzz ', since)]
def shaken():
    """시스템이 적어 둔 이 앱의 떨림: [(때, 결과, 쓰임, 모양)]. 결과가 finished 면 실제로 떨린 것이다. 시계가 되돌아간 앞의 기록(지금보다 앞날의 것)은 버린다"""
    out = []; n = sh("date '+%m-%d %H:%M:%S.999'")
    for l in sh('dumpsys vibrator_manager 2>/dev/null').splitlines():
        if PKG not in l or ' | ' not in l: continue
        f = [x.strip() for x in l.split(' | ')]; g = lambda k: next((x.split(':', 1)[1].strip() for x in f if x.startswith(k + ':')), '')
        out.append((f[0], next((x for x in f[1:4] if re.fullmatch(r'[a-z_]+', x) and x not in ('effect', 'external')), ''), g('usage'), g('played')))
    return sorted(x for x in set(out) if x[0] <= n)
def signs():
    """지금 떠 있는 것. 시스템이 저절로 만든 묶음 머리(0x200)도 센다. 하나도 없어야 한다"""
    return {n['id']: n for n in emu.notes()}
def ongoing(n): f = n['flags']; return 'ONGOING_EVENT' in f or f.startswith('0x') and int(f, 16) & 2
def when(f, n=10):
    """보일 것이 뜻한 대로 될 때까지 기다린다"""
    return until(lambda: (lambda x: x if f(x) else None)(look()), n, 0.1) or look()
def quiet_home():
    """시계 화면으로 나간다. 이미 시계 화면이면 누르지 않는다(거기서 누르면 앱 목록이 열린다)"""
    if emu.top().startswith(PKG): emu.key('KEYCODE_HOME')
    time.sleep(2)

# ---------------------------------------------------------------- 준비

def prepare():
    adb('root'); time.sleep(3); adb('wait-for-device'); emu.API = int(sh('getprop ro.build.version.sdk'))
    say('안드로이드', sh('getprop ro.build.version.release'), 'API', emu.API, sh('getprop ro.build.fingerprint'), '·', sh('getprop ro.build.characteristics'), '· adb', sh('id -un'), '·', sh('wm size'), sh('wm density'))
    say('Play 서비스', sh("dumpsys package com.google.android.gms | grep -m1 versionName"), '· 항상 켜진 화면', sh('settings get global ambient_enabled'), sh('settings get secure doze_always_on'), '· 맨 위', emu.top())
    sh('settings put global hide_error_dialogs 1; settings put system time_12_24 24; settings put global stem_unlock 0; settings put global auto_time 0; settings put global clockwork_auto_time 2; cmd alarm set-timezone Asia/Seoul; setprop persist.sys.timezone Asia/Seoul; settings put system screen_off_timeout 600000')
    o = adb('install', '-r', '-t', os.path.join(emu.HERE, '..', 'wear/build/outputs/apk/debug/wear-debug.apk'), timeout=180); say('깔기', o.splitlines()[-1] if o else '')
    if 'Success' not in o: raise RuntimeError('깔지 못함')
    # 에뮬레이터는 늘 충전기에 꽂혀 있다고 한다. 그대로 두면 시스템의 충전 화면이 앱을 덮는다
    sh('dumpsys battery unplug; dumpsys battery set level 80'); time.sleep(3)
    for _ in range(4):
        if 'harging' not in emu.top() and 'etupWizard' not in emu.top(): break
        emu.key('KEYCODE_HOME'); time.sleep(3)
    say('맨 위', emu.top(), '· 방해 금지', sh('settings get global zen_mode'), '· 극장 모드', sh('settings get global theater_mode_on')); sh('cmd notification set_dnd off')
    sh('logcat -G 8M; logcat -c'); pic('0-face')

def first():
    """처음 연 화면: 알림을 묻고, 녹음이 없으면 없다고 한다"""
    sh('am start -W -n %s' % ACT); time.sleep(2)
    if emu.API >= 33:
        o = until(lambda: 'GrantPermissions' in emu.top(), 15); pic('1-ask'); check('처음 열면 알림 허용을 묻는다', o, emu.top())
        u = lambda: next((x for x in emu.ui() if (x.get('text') or x.get('content-desc') or '').strip().lower() in ('allow', '허용') or x.get('resource-id', '').endswith('permission_allow_button')), None); n = until(u, 8)
        if n: emu.press(n); time.sleep(2); check('허용하면 앱으로 돌아옴', 'granted=true' in sh('dumpsys package %s | grep POST_NOTIFICATIONS' % PKG) and emu.top() == ACT, emu.top())
        else: say('단추를 찾지 못해 명령으로 허용', [(x.get('class', '').split('.')[-1], x.get('text'), x.get('content-desc'), x.get('resource-id'), x.get('bounds')) for x in emu.ui()][:20])
        if 'granted=true' not in sh('dumpsys package %s | grep POST_NOTIFICATIONS' % PKG): sh('pm grant %s android.permission.POST_NOTIFICATIONS' % PKG)
    d = until(desc, 20); pic('1-idle'); check('녹음이 없을 때', d == '녹음 없음. 폰에서 녹음을 켜면 여기에 보입니다.' and emu.top() == ACT, d)

# ---------------------------------------------------------------- 화면 여섯 가지

def fresh(clock=True):
    """앱을 새로 켠다. clock: 워치의 시각을 설계 그림과 같은 14:23 으로"""
    sh('am force-stop ' + PKG)
    if clock:
        t = int(time.time()) + 9 * 3600; t = t - t % 86400 + 14 * 3600 + 23 * 60 + 2 - 9 * 3600
        sh('logcat -c -b main; settings put global auto_time 0; cmd alarm set-time %d000; date @%d' % (t, t))      # 시각이 되돌아가므로 앞의 기록이 뒤의 것과 섞이지 않게 지운다
    sh('am start -W -n %s' % ACT); time.sleep(1); until(desc, 20)
def real():
    """시각을 진짜로 되돌린다. 바꾼 채로 오래 두면 워치가 스스로 바로잡아 시험 도중에 몇 시간이 건너뛴다"""
    t = int(time.time()); sh('cmd alarm set-time %d000; date @%d' % (t, t))
def slay():
    """시스템이 메모리를 비우느라 끄는 것처럼 앱의 프로세스를 끈다(root 가 안 되는 그림에서는 뒤에 있을 때만 된다)"""
    p = emu.pid(PKG); sh('kill -9 %s 2>/dev/null || am kill %s' % (p, PKG)); until(lambda: emu.pid(PKG) != p, 8); return p != emu.pid(PKG)

def faces():
    """설계 그림(native/shared/faces/galaxy-*.svg)과 같은 때, 같은 값으로 맞추고 찍는다"""
    fresh(); say('워치 시각', sh('date')); M = 50 * MIN
    t = now(); a = t - 1419500; feed(word('rec', at=a, end=a + M, lv=3, t=t)); l = when(lambda x: x['big'] == '23:41'); p = pic('rec'); d = desc()
    check('녹음 중', l['big'] == '23:41' and l['small'] == '26분 남음' and l['bars'] == '3', l)
    check('고리는 지난 만큼만 주황', near(on_ring(p, 60), AC) and near(on_ring(p, 165), AC) and near(on_ring(p, 178), OFF) and near(on_ring(p, 330), OFF) and sum(on_ring(p, 12)) < 60, [on_ring(p, x) for x in (60, 165, 178, 330, 12)])
    check('소리 막대 셋이 켜짐', [near(px(p, 92.8 + 9.5 * i, 150), AC) for i in range(5)] == [True] * 3 + [False] * 2, [px(p, 92.8 + 9.5 * i, 150) for i in range(5)])
    check('화면을 읽어 주는 말', d == '녹음 중. 23분 지남. 26분 남음.', d)
    t = now(); a = t - 1424000; feed(word('cut', at=a, end=a + M, cutAt=t - 70500, why='busy', t=t)); l = when(lambda x: x['mid'] == '1분 12초째'); p = pic('cut'); d = desc()
    check('녹음 멈춤', l['big'] == '녹음 멈춤' and l['mid'] == '1분 12초째' and l['small'] == '폰에서 앱을 여세요' and near(px(p, 15, 113), AC) and near(px(p, 113, 200), AC), l); check('화면을 읽어 주는 말(멈춤)', d == '녹음 멈춤. 1분째. 폰에서 앱을 여세요.', d)
    t = now(); a = t - 1428000; feed(word('rec', at=a, end=a + M, gap=72400, backAt=t, t=t)); time.sleep(0.5); p = pic('back'); l = look(); check('다시 녹음 중', l['face'] == 'BACK' and l['mid'] == '1분 12초 빠짐', l)
    l = when(lambda x: x['face'] == 'REC', 14); b = now(); check('8초 뒤 보통 화면으로', l['face'] == 'REC' and 7900 < b - t < 11000, '%.1f초 뒤 %s' % ((b - t) / 1000, l['face']))
    t = now(); a = t - 45 * MIN + 1500; feed(word('rec', at=a, end=a + M, lv=2, t=t)); l = when(lambda x: x['mid'] == '녹음 45:00'); p = pic('end'); d = desc(); check('5분 남음', l['face'] == 'END' and l['big'] == '5분 남음' and l['mid'] == '녹음 45:00' and near(on_ring(p, 295), AC) and near(on_ring(p, 310), OFF), l); check('화면을 읽어 주는 말(5분)', d == '녹음 중. 5분 남음. 녹음 45분.', d)
    t = now(); a = t - 1421500; feed(word('rec', at=a, end=a + M, lv=0, dead=True, t=t)); time.sleep(0.6); pic('quiet'); l = look(); check('소리가 들어오지 않을 때', l['dead'] == 'true' and '소리가 들어오지 않습니다' in l['say'], l)
    real(); fresh(False); t = now(); g = time.time(); a = t - 1421500; feed(word('rec', at=a, end=a + M, lv=3, t=t)); say('소식을 끊음'); l = until(lambda: (lambda x: x if x['face'] == 'LOST' else None)(look()), 60, 0.5)
    # 바뀐 때는 앱이 적은 것으로 잰다. 물어서 재면 3초 늦게 나온다: 45초에 울린 알람이 폰에 묻고 기다리는 동안 시험이 묻는 말도 줄을 선다
    z = buzzes(t); b = (z[0][0] - t) / 1000 if z else 0; check('45초 소식이 없으면 확인 안 됨', l and 45 <= b < 47.5, '%.1f초 뒤 %s' % (b, l)); time.sleep(max(0, 61 - time.time() + g)); p = pic('lost'); l = look(); check('소식 없음 글', l['small'] == '1분째 소식 없음' and l['mid'] == '폰을 확인하세요', l); d = desc(); check('화면을 읽어 주는 말(확인 안 됨)', d == '확인 안 됨. 폰을 확인하세요. 1분째 소식 없음.', d)
    z = buzzes(t); check('소식 없음에 한 번 떨림(보고 있으면 알림은 내지 않음)', [x[1:] for x in z] == [('LOST', False)], z)

# ---------------------------------------------------------------- 어두운 화면

def dozing(): return 'mWakefulness=Dozing' in sh('dumpsys power')
def ambient():
    """항상 켜진 화면: 앱이 그대로 보이고, 초가 없고, 1분에 한 번만 그린다"""
    fresh(False); t = now(); at = t - 23 * MIN - 32000; M = 50 * MIN; talk = lambda: feed(word('rec', at=at, end=at + M, lv=3, t=now())); talk(); time.sleep(1); emu.key('KEYCODE_SLEEP'); time.sleep(3); talk(); p = pic('dim'); l = look(True)
    say(sh('dumpsys power | grep -m1 mWakefulness='), '맨 위', emu.top(), '·', ' '.join(sh('dumpsys display | grep -E -m3 "mScreenState|mState="').split())[:200])
    if not dozing(): fact('어두운 화면', '이 에뮬레이터에서는 어두운 화면으로 가지 않음'); emu.key('KEYCODE_WAKEUP'); return
    n = lit(p); check('어두운 화면에서도 앱이 그대로 보임', emu.top() == ACT, emu.top()); check('어두운 화면은 거의 꺼져 있음(15% 아래)', 0.005 < n < 0.15, '켜진 점 %.1f%%' % (n * 100))
    check('어두운 화면의 고리는 가늘고 어두운 주황', near(on_ring(p, 100), AC_DIM, 60) and not near(px(p, 113, 9), AC), [on_ring(p, 100), on_ring(p, 220)]); check('초를 보이지 않음', l['big'] == '23분' and l['small'] == '26분 남음', l)
    f = lambda: int((re.search(r'Total frames rendered: (\d+)', sh('dumpsys gfxinfo ' + PKG)) or [0, -1])[1]); f0 = f(); c0 = emu.cpu(emu.pid(PKG)); a = time.time()
    while time.time() - a < 118: talk(); time.sleep(14.5)
    f1 = f(); check('어두운 동안 다시 그린 횟수: 말은 15초마다 닿아도 1분에 한두 번', 1 <= f1 - f0 <= 5, '%.0f초 동안 %d번, 프로세서 %.2f초' % (time.time() - a, f1 - f0, emu.cpu(emu.pid(PKG)) - c0)); l = look(True); p = pic('dim2'); check('2분 뒤의 어두운 화면', l['big'] == '25분' and emu.top() == ACT and dozing(), '%s %s' % (l['big'], emu.top()))
    t = now(); feed(word('cut', at=at, end=at + M, cutAt=t - 65000, why='busy', t=t)); time.sleep(2.5); p = pic('dim-cut'); l = look(True); check('어두운 화면에서 멈춤이 바로 보임', near(bright(p, 6, 113), AC, 90) and l['mid'] == '1분째' and lit(p) < 0.15, [bright(p, 6, 113), l['mid'], '%.1f%%' % (lit(p) * 100)]); z = buzzes(t); check('어두운 화면에서도 떨림', [x[1] for x in z] == ['CUT'], z)
    emu.key('KEYCODE_WAKEUP'); time.sleep(2); check('손목을 들면(깨우면) 앱이 그대로 있음', emu.top() == ACT and near(px(pic('awake'), 15, 113), AC), emu.top())

# ---------------------------------------------------------------- 시작 · 표시 · 알림 · 떨림

def flow():
    """폰의 말이 진짜 길(워치의 Play 서비스 → Ear)로 왔을 때: 화면이 스스로 열리는가, 표시 · 알림 · 떨림"""
    feed(word('off', why='user')); time.sleep(2.5); check('녹음이 끝나면 화면도 표시도 스스로 사라짐', emu.top() != ACT and not signs(), '%s %s' % (emu.top(), list(signs())))
    a = now(); at = a - 60000; end = at + 50 * MIN; feed(word('rec', at=at, end=end, lv=2, t=a), 'item'); s = until(lambda: signs().get(1), 15); g = logs('feed|face|open', a)
    check('놓아 둔 상태(데이터 항목)가 Play 서비스를 거쳐 앱에 닿음', any('face NONE → REC' in l for t, l in g), g); check('시계 화면의 표시(Ongoing Activity)', s and s['title'] == '녹음 중' and ongoing(s) and 'ongoingactivities' in s['raw'], s and (s['title'], s['text'], s['flags']))
    o = until(lambda: emu.top() == ACT, 6); check('녹음이 시작되면 화면이 스스로 열림', o, emu.top()); say([l.strip()[60:400] for l in sh('logcat -d -s ActivityTaskManager:* | grep -E "BAL|ackground activity|wear.WatchActivity" | tail -3').splitlines()]); time.sleep(1); pic('2-auto')
    t = now(); feed(word('rec', at=at, end=end, lv=5, t=t), 'self'); l = when(lambda x: x['bars'] == '5', 6); check('메시지도 Play 서비스를 거쳐 앱에 닿음(자기에게 보냄)', l['bars'] == '5', [l['bars'], logs('feed self', t)])
    quiet_home(); pic('3-home'); check('시계 화면으로 나가도 표시는 남음', emu.top() != ACT and 1 in signs(), emu.top())
    # 앱이 보이지 않을 때 끊김: 3초에 떨리고 알림, 이어지면 알림을 거두고 짧게
    c = now(); w = lambda: word('cut', at=at, end=end, cutAt=c, why='call', t=now()); feed(w(), 'self'); time.sleep(max(0, 3.2 - (now() - c) / 1000)); feed(w(), 'self'); time.sleep(1.5); pic('4-cut-alert'); s = signs(); z = buzzes(c); check('통화 때문에 멈췄으면 화면은 열지 않음(통화 화면을 가리지 않게)', emu.top() != ACT, emu.top())
    check('끊기고 3초 뒤 떨리고 알림', [x[1] for x in z] == ['CUT'] and z[0][2] and 2900 < z[0][0] - c < 6500 and 2 in s and s[2]['title'] == '녹음이 멈췄습니다' and s[2]['text'] == '폰에서 앱을 여세요.' and s[1]['title'] == '녹음 멈춤', '%s %s' % (z, {k: (v['title'], v['text']) for k, v in s.items()})); time.sleep(2)
    t = now(); feed(word('rec', at=at, end=end, gap=8000, backAt=t, t=t)); time.sleep(2); s = signs(); z = buzzes(t); check('이어지면 알림을 거두고 짧게 한 번', [x[1] for x in z] == ['BACK'] and list(s) == [1] and s[1]['title'] == '녹음 중', '%s %s' % (z, {k: (v['title'], v['text']) for k, v in s.items()}))
    t = now(); e2 = t + 5 * MIN - 1000; feed(word('rec', at=at, end=e2, gap=8000, backAt=t - 20000, t=t)); time.sleep(1.2); pic('4-end-alert'); s = signs(); z = buzzes(t); check('5분 남으면 짧게 한 번', [x[1] for x in z] == ['END'] and sorted(s) == [1, 4] and s[4]['title'] == '수업이 5분 남았습니다', '%s %s' % (z, {k: (v['title'], v['text']) for k, v in s.items()}))
    v = shaken()
    if v: check('시스템의 기록으로도 떨림: 멈춤은 두 번 세게, 나머지는 짧게', [(x[1], x[2]) for x in v[-3:]] == [('finished', 'ALARM')] * 3 and v[-3][3].count('Step') == 4 and 'amplitude=1.00' in v[-3][3], v[-3:]); say('알림의 떨림을 맡은 쪽', ' / '.join(x.strip()[:160] for x in sh("dumpsys notification | grep -i -E 'mListenerHints|hint|mSuppressedEffects|mDisableNotificationEffects|mZenMode=' | head -8").splitlines()))
    else: fact('시스템이 적어 둔 떨림', sh("dumpsys vibrator | grep -A6 -i -E 'previous|recent' | tail -8")[-700:])
    sh('cmd notification set_dnd priority'); time.sleep(1); c = now() - 4000; feed(word('cut', at=at, end=end, cutAt=c, why='busy', t=now())); time.sleep(2); y = shaken(); z = signs(); sh('cmd notification set_dnd off')
    if y: check('방해 금지에서도 멈춤은 떨림', y[-1] != v[-1] and y[-1][1:3] == ('finished', 'ALARM'), y[-1])
    # 통화가 아닌 까닭으로 끊겼는데 앱을 나가 있으면 화면이 열리고, 앱을 보면 글로 알린 것은 거둔다
    feed(word('rec', at=at, end=end, lv=2, t=now())); time.sleep(1); quiet_home(); c = now() - 4000; feed(word('cut', at=at, end=end, cutAt=c, why='busy', t=now()), 'self'); o = until(lambda: emu.top() == ACT, 8); time.sleep(1.5); pic('4-cut-open'); s = signs(); l = look(); check('앱을 나가 있을 때 끊기면 화면이 스스로 열림', o and l['face'] == 'CUT' and list(s) == [1], '%s %s %s, 그전에 떠 있던 것 %s' % (emu.top(), l['face'], list(s), list(z))); feed(word('rec', at=at, end=end, lv=2, t=now())); time.sleep(1); quiet_home()
    # 밖에서 여는 길 두 가지
    sh('am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d %s://now' % PKG); time.sleep(2); check('폰이 여는 주소로 열림', emu.top() == ACT, emu.top()); sh('am start -n %s' % ACT); time.sleep(1); n = len(re.findall(r'\* Hist +#\d+: ActivityRecord\{\w+ u0 %s' % re.escape(PKG), sh('dumpsys activity activities'))); check('화면은 늘 하나', n == 1, n)
    # 손목을 내리고 있을 때 시작: 어두운 화면 위로 열려 있다가, 손목을 들면 보인다
    feed(word('off', why='user')); time.sleep(2); quiet_home(); emu.key('KEYCODE_SLEEP'); time.sleep(3); t = now(); feed(word('rec', at=t, end=t + 50 * MIN, lv=2, t=t), 'item'); o = until(lambda: emu.top() == ACT, 8); w = sh('dumpsys power | grep -m1 mWakefulness='); pic('2-auto-dim'); emu.key('KEYCODE_WAKEUP'); e = time.time(); q = until(lambda: near(px(grab(), 92.8, 150), AC), 10, 0.2); d = time.time() - e; pic('2-auto-up'); check('화면이 꺼져 있을 때 시작해도, 손목을 들면 앱이 보임', o and q and emu.top() == ACT, '%s · %s · 깨우고 %.1f초 안에 그림에 보임' % (w, emu.top(), d))

def lost():
    """화면이 꺼져 있고 앱이 보이지 않을 때: 알람 하나가 소식이 끊긴 것을 알아낸다"""
    quiet_home(); t = now(); at = t - 10 * MIN; feed(word('rec', at=at, end=at + 50 * MIN, lv=2, t=t)); time.sleep(1); emu.key('KEYCODE_SLEEP')
    say('걸어 둔 알람', alarms()); z = until(lambda: buzzes(t), 110, 2); check('소식이 끊기면 알람이 깨워 한 번 떨리고 알림', z and z[0][1] == 'LOST' and 45000 <= z[0][0] - t < 52000 and z[0][2], '%s · 마지막 소식에서 %.1f초 뒤' % (z, (z[0][0] - t) / 1000 if z else 0))
    f = lambda s: 3 in s and s[3]['title'] == '폰 소식이 없습니다' and s[1]['title'] == '확인 안 됨' and s[1]['text'] == '폰을 확인하세요'; s = until(lambda: (lambda x: x if f(x) else None)(signs()), 6) or signs(); check('확인 안 됨으로 바뀜', f(s), {k: (v['title'], v['text']) for k, v in s.items()}); time.sleep(8); check('한 번만', len(buzzes(t)) == 1, buzzes(t))
    k = slay(); emu.key('KEYCODE_WAKEUP'); sh('am start -W -n %s' % ACT); time.sleep(2); l = look(); check("끊긴 줄 알면서 '녹음 중'이라고 하지 않음(앱이 꺼졌다 켜져도)", k and l['face'] in ('LOST', 'NONE'), '꺼짐 %s %s' % (k, l))
    a = now(); feed(word('rec', at=at, end=at + 50 * MIN, lv=2, t=a)); time.sleep(1.5); s = signs(); l = look(); check('소식이 돌아오면 바로 녹음 중, 떨리지 않음', l['face'] == 'REC' and 3 not in s and not buzzes(a), '%s %s %s' % (l['face'], list(s), buzzes(a)))

def killed():
    """멈춘 동안 워치 앱이 꺼졌다 켜져도 같은 일로 다시 떨리지 않는다"""
    quiet_home(); c = now() - 70000; at = c - 5 * MIN; w = lambda: word('cut', at=at, end=at + 50 * MIN, cutAt=c, why='busy', t=now()); a = now(); feed(w()); time.sleep(1.5); z = buzzes(a); k = slay(); feed(w()); time.sleep(1.5)
    y = buzzes(a); l = look(); check('앱이 꺼졌다 켜져도 두 번 떨리지 않음', [x[1] for x in z] == ['CUT'] and k and len(y) == 1 and l['face'] == 'CUT', '꺼짐 %s, %s → %s, %s' % (k, z, y, l['face'])); t = now(); feed(word('rec', at=at, end=at + 50 * MIN, gap=t - c, backAt=t, t=t)); time.sleep(1); check('이어짐은 알림', [x[1] for x in buzzes(t)] == ['BACK'], buzzes(t))
    # 폰의 말이 앱을 되살릴 때는 폰이 놓아 둔 묵은 상태부터 읽게 되기도 한다. 말이 곧 닿을 것이므로 소식이 끊겼다고 떨리면 안 된다
    feed(word('rec', at=at, end=at + 50 * MIN, lv=2, t=now() - 3 * MIN), 'item'); time.sleep(1.5); k = slay(); a = now(); f = when(lambda x: x['face'] != 'NONE', 8)['face']; time.sleep(2); g = look()['face']; feed(word('rec', at=at, end=at + 50 * MIN, lv=2, t=now())); time.sleep(1)
    check('되살아나며 묵은 상태를 먼저 읽어도 소식이 끊겼다고 떨리지 않음', k and f == g == look()['face'] == 'REC' and not buzzes(a), '꺼짐 %s, %s → %s, 떨림 %s' % (k, f, g, buzzes(a)))

def denied():
    """알림을 허용하지 않은 워치: 시계 화면의 표시와 알림 글은 뜨지 않는다. 그래도 화면은 스스로 열리고, 멈추면 떨린다"""
    if emu.API < 33: return
    # 워치 앱을 손으로 연 적이 없는 사람의 첫 수업: 스스로 열린 화면을 물음이 가리지 않는다. 손으로 열면 그때 묻는다
    P = PKG + ' android.permission.POST_NOTIFICATIONS'; feed(word('off', why='user'), 'item'); time.sleep(2); sh('pm revoke %s; pm clear-permission-flags %s user-set user-fixed' % (P, P)); quiet_home(); time.sleep(1)
    a = now(); feed(word('rec', at=a - MIN, end=a + 49 * MIN, lv=2, t=a), 'item'); o = until(lambda: emu.top() == ACT, 10); time.sleep(4); t = emu.top(); pic('7-not-asked'); check('알림을 아직 묻지 않은 워치: 스스로 열린 화면을 물음이 가리지 않음', o and t == ACT, t)
    sh('am start -n %s' % ACT); o = until(lambda: 'GrantPermissions' in emu.top(), 10); check('손으로 열면 그때 알림 허용을 묻는다', o, emu.top())
    feed(word('off', why='user'), 'item'); time.sleep(2); sh('pm set-permission-flags %s user-set user-fixed; am force-stop %s' % (P, PKG)); quiet_home(); time.sleep(1)
    try:
        a = now(); at = a - 60000; end = at + 50 * MIN; feed(word('rec', at=at, end=end, lv=2, t=a), 'item'); o = until(lambda: emu.top() == ACT, 10); l = when(lambda x: x['face'] == 'REC'); s = signs(); check('알림을 허용하지 않아도 화면은 스스로 열림', o and l['face'] == 'REC', '%s %s, 떠 있는 표시 %s' % (emu.top(), l['face'], list(s)))
        v = shaken(); c = now() - 4000; feed(word('cut', at=at, end=end, cutAt=c, why='busy', t=now())); time.sleep(2.5); z = buzzes(a); y = shaken(); check('알림을 허용하지 않아도 멈추면 떨림', [x[1] for x in z] == ['CUT'] and (not y or y[-1] not in v and y[-1][1] == 'finished') and not signs(), '%s %s' % (z, y[-1:]))
    finally: feed(word('off', why='user')); sh('pm clear-permission-flags %s user-set user-fixed; pm grant %s' % (P, P)); time.sleep(1)

# ---------------------------------------------------------------- 화면 크기와 글자 · 일한 양

def shapes():
    """네모난 화면과 큰 글자에서도 흐트러지지 않는다. 작고 둥근 화면은 다른 모양의 에뮬레이터로 본다(watch.sh)"""
    fresh(False); at = now() - 1421500; put = lambda s='rec', **k: feed(word(s, at=at, end=at + 50 * MIN, lv=3, t=now(), **k)); put(); time.sleep(1); pic('5-font-10'); sh('settings put system font_scale 1.3'); time.sleep(2.5); put(); time.sleep(1); p = pic('5-font-13'); sh('settings put system font_scale 1.0')
    check('글자 크기를 키워도 그대로', all(near(px(p, 92.8 + 9.5 * i, 150), AC) for i in range(3)) and near(on_ring(p, 60), AC) and sum(px(p, 60, 135)) < 60 and sum(px(p, 166, 135)) < 60, [px(p, 92.8, 150), px(p, 60, 135)]); time.sleep(1)
    sh('wm size 360x400'); time.sleep(3); put(); time.sleep(1); p = pic('6-square'); check('네모난 화면(360x400)에서도 한가운데에 온전히', near(on_ring(p, 90), AC, 40) and near(on_ring(p, 270), OFF, 40), [on_ring(p, 90), on_ring(p, 270)]); put('cut', cutAt=now() - 5000, why='call'); time.sleep(1); pic('6-square-cut'); put(); time.sleep(0.5)
    sh('wm size reset'); time.sleep(2)

def alarms(): return [' '.join(l.split())[:160] for l in sh('dumpsys alarm').splitlines() if re.match(r'^\s*(RTC|ELAPSED)\w* #\d+: Alarm\{.* %s\}' % re.escape(PKG), l)]
def cost():
    """배터리: 말 하나가 닿을 때 얼마나 일하는가. 화면은 꺼져 있고 앱은 보이지 않는다"""
    quiet_home(); at = now() - 10 * MIN; go = lambda: feed(word('rec', at=at, end=at + 50 * MIN, lv=2, t=now())); go(); time.sleep(1); emu.key('KEYCODE_SLEEP'); time.sleep(2); p = emu.pid(PKG); c = emu.cpu(p); time.sleep(20); i = emu.cpu(p) - c; c = emu.cpu(p)
    for k in range(40): go()
    u = emu.cpu(p) - c; m = sh('dumpsys meminfo ' + PKG); fact('일한 양', '말 하나에 프로세서 %.1fms, 말이 없는 20초 동안 %.0fms, 메모리 %s' % (u / 40 * 1000, i * 1000, (re.search(r'TOTAL(?: PSS)?:?\s+(\d+)', m) or [0, m[:120]])[1]))
    o = sh('dumpsys activity services ' + PKG); w = [l.strip()[:160] for l in sh('dumpsys power').splitlines() if PKG in l and 'WAKE_LOCK' in l]; check('띄워 둔 서비스도, 깨워 두는 것도 없음', 'isForeground=true' not in o and not w, w); check('화면이 꺼져 있는 동안 스스로 하는 일이 거의 없음', i <= 0.1, '%.0fms' % (i * 1000)); a = alarms(); check('걸어 둔 알람은 하나', len(a) == 1, a); emu.key('KEYCODE_WAKEUP'); time.sleep(1)
    feed(word('off', why='user')); time.sleep(1.5); check('끝나면 알람도 표시도 없음', not signs() and not alarms(), '%s %s' % (list(signs()), alarms()))

# ---------------------------------------------------------------- 폰 앱의 녹음기에서 워치 화면까지

LINK = {'on': True, 'n': 0, 'ms': []}
def relay():
    """폰 앱이 워치로 보내려고 만든 말(시험판의 기록)을 그대로 워치에 넣는다. 무선 구간만 빠져 있다"""
    p = subprocess.Popen(['adb', *PHONE, 'logcat', '-v', 'epoch', '-T', '1', '-s', 'ngpt:I'], stdout=subprocess.PIPE)
    for l in p.stdout:
        m = re.search(r'wrist [!.] (\{.*\})', l.decode('utf-8', 'replace'))
        if not m or not LINK['on']: continue
        b = base64.b64encode(m[1].encode()).decode(); a = time.time()
        subprocess.run(['adb', *WATCH, 'shell', "am broadcast --include-stopped-packages -n %s --es how word --es b '%s'" % (FEED, b)], stdout=subprocess.DEVNULL); LINK['n'] += 1; LINK['ms'].append(time.time() - a)

def both():
    use(PHONE); emu.prepare(); emu.open_app(); w = until(lambda: (lambda x: x if 'watch' in x else None)(emu.ok('info')), 20, 1) or {}; check('워치가 없으면 있다고 하지 않음', 'watch' in w and (w['watch'] is None or w['watch']['app'] is False), w.get('watch', '모름'))
    use(WATCH); d = now(); sh('date @%d' % (d // 1000 + 190)); use(PHONE); p = now(); use(WATCH); say('워치의 시계를 폰보다 %.0f초 빠르게' % ((now() - p) / 1000)); emu.key('KEYCODE_HOME'); feed(word('off', t=p)); threading.Thread(target=relay, daemon=True).start(); time.sleep(1); seen = lambda f, n=25: until(lambda: (lambda x: x if x['face'] == f else None)(look()), n, 0.3)
    use(PHONE); emu.start('w1', end=3000, begin=emu.phone_ms() - 5 * MIN); use(WATCH); l = seen('REC'); check('폰에서 켜면 워치에 녹음 중', l and l['big'].startswith('5:') and l['small'] == '50분 남음', l); time.sleep(8); l = look(); fact('소리 막대', l['bars']); pic('8-from-phone')
    use(PHONE); emu.home(); emu.RIV('cam-stay'); use(WATCH); l = seen('CUT'); check('폰의 마이크를 빼앗기면 워치에 녹음 멈춤', l and l['mid'].endswith('초째'), l); time.sleep(5); z = [x[1] for x in buzzes(d)]; check('떨림', z == ['CUT'], z)
    use(PHONE); emu.RIV('off'); use(WATCH); l = seen('BACK'); check('이어지면 다시 녹음 중', l and l['mid'].endswith('초 빠짐'), l); l = seen('REC', 14); use(PHONE); s = emu.rec(); p = emu.phone_ms(); use(WATCH); l = look(); a, b = map(int, l['big'].split(':')); e = (p - (s['marks'][0]['t'] - 5 * MIN)) / 1000 - (a * 60 + b); check('시계가 달라도 지난 시간이 폰과 같음', abs(e) < 3, '워치 %s, 차이 %.1f초' % (l['big'], e))
    LINK['on'] = False; l = seen('LOST', 70); check('길이 끊기면 확인 안 됨', l, l); LINK['on'] = True; l = seen('REC', 25); check('길이 돌아오면 녹음 중', l, l)
    use(PHONE); emu.front(); time.sleep(2); emu.ok('stop', {'rid': 'w1'}); use(WATCH); l = seen('NONE'); check('폰에서 끄면 워치도 끝', l and not signs(), l); fact('옮긴 말', '%d개, 하나에 %.0fms' % (LINK['n'], 1000 * sum(LINK['ms']) / max(1, len(LINK['ms']))))
    use(PHONE); g = [x for t, x in emu.logged('wrist')]; say('\n'.join(x[:260] for x in g[:12])); crash = sh('logcat -d -b crash'); check('폰 앱이 죽지 않음', PKG not in crash, crash[:3000] if PKG in crash else '')

# ---------------------------------------------------------------- 두 Play 서비스를 진짜로 잇기

GMS = 'com.google.android.gms'
def wear(): return sh('dumpsys activity service %s/.wearable.service.WearableService' % GMS)
def joined(): return 'IsConnected=true' in wear()
def ways():
    """두 Play 서비스가 지금 서로에게 닿는다고 하는가(폰, 워치)"""
    r = []
    for w in (PHONE, WATCH): use(w); o = wear(); r.append('IsConnected=true' in o and bool(re.search(r'NodeInfo\{.*\bhops=1\b', o)))
    return r
def plug():
    """두 기계의 5601 번을 잇는다. 어느 쪽이든 adb 가 다시 켜지면 풀린다"""
    use(PHONE); a = adb('forward', 'tcp:5601', 'tcp:5601'); use(WATCH); return a, adb('reverse', 'tcp:5601', 'tcp:5601')
def clock(): a = time.time(); t = now(); b = time.time(); return t - (a + b) * 500                      # 이 가상 기계의 시계 − 시험 컴퓨터의 시계
def pair():
    """폰 노릇을 하는 가상 기계도 워치 그림이다. 폰 그림의 Play 서비스는 짝을 맺어 주는 앱(스토어에서 계정으로 받는다)이 없으면 워치와 말하는 길을 열지 않는다.
    워치 에뮬레이터에는 5601 번으로 폰을 부르는 설정이 처음부터 들어 있다. 한쪽만 '받는 쪽'으로 바꾸고 두 기계의 5601 번을 잇는다.
    그 뒤로는 모두 진짜다: 폰 앱의 녹음기 → 폰 쪽 Play 서비스 → 워치 쪽 Play 서비스 → 워치 앱. 빠진 것은 블루투스뿐이다"""
    use(PHONE); adb('root'); time.sleep(3); adb('wait-for-device'); sh('dumpsys battery unplug; settings put system screen_off_timeout 600000; settings put global hide_error_dialogs 1; cmd notification set_dnd off')
    for w in (PHONE, WATCH): use(w); say(sh('getprop ro.build.fingerprint'), re.findall(r'ConnectionConfiguration\[.*?Role=\d', wear())[:1], re.findall(r"localNode: .*", wear())[:1])
    use(PHONE); db = '/data/data/%s/databases/connectionconfig.db' % GMS; sh('am force-stop ' + GMS); say('설정 고침', sh("sqlite3 %s \"update connectionConfigurations set role=2; select name,connectionType,role,connectionEnabled from connectionConfigurations;\"" % db)); sh('am force-stop ' + GMS); time.sleep(6)
    say('받는 쪽이 듣고 있는가', until(lambda: sh('ss -ltn | grep 5601'), 40, 2)); say(*plug()); ok = until(joined, 120, 3)
    for w in (PHONE, WATCH):
        use(w); o = wear(); say('이어짐', 'IsConnected=true' in o, sh('ss -tan | grep 5601')); say('\n'.join(l for l in o.splitlines() if re.search(r'Config:|Node|name|connected|Connection|putConn', l))[:2500])
    check('두 Play 서비스가 이어짐', ok, '')
    return ok
def able():
    """두 Play 서비스가 서로의 앱과 이름표를 아는가"""
    for w in (PHONE, WATCH): use(w); o = wear().splitlines(); say(w[1], '\n'.join(dict.fromkeys(l.strip()[:220] for i, l in enumerate(o) if re.search(r'ngpt|apabilit|initialSyncFinished|NodeInfo\{', l)))[:3500])
def cover():
    """폰 노릇을 하는 워치 그림은 이어졌다는 안내를 앱 위에 띄운다. 치우고 앱을 맨 위로"""
    for _ in range(6):
        emu.front(); time.sleep(3)
        if PKG in emu.top(): return True
        say('앱을 덮은 것', emu.top()); emu.key('KEYCODE_BACK'); time.sleep(1); emu.key('KEYCODE_HOME'); time.sleep(1)
    return False

def both_real():
    """진짜로 이은 두 기계에서 수업 하나: 켜기 → 끊김 → 이어짐 → 길이 끊김 → 돌아옴 → 끄기"""
    use(PHONE); o = adb('install', '-r', '-t', os.path.join(emu.HERE, '..', 'app/build/outputs/apk/debug/app-debug.apk'), timeout=180); say('폰 앱 깔기', o.splitlines()[-1]); o = adb('install', '-r', '-t', os.path.join(emu.HERE, '..', 'rival/build/outputs/apk/debug/rival-debug.apk'), timeout=180); say('다른 녹음 앱 깔기', o.splitlines()[-1])
    sh('for p in RECORD_AUDIO POST_NOTIFICATIONS; do pm grant %s android.permission.$p; done; pm grant %s android.permission.RECORD_AUDIO; logcat -c' % (PKG, emu.RIVAL)); o = cover(); pic('9-phone'); check('폰 앱이 화면에 있음', o, emu.top()); app = lambda: '"app":true' in (logs('watch ') or [(0, '')])[-1][1]; a = time.time(); until(lambda: app() or (sh('am force-stop ' + PKG), cover(), time.sleep(5)) and app(), 90, 1); check('info().watch: 이어져 있고 워치 앱도 있음', app(), '%.0f초 뒤 %s' % (time.time() - a, logs('watch ')[-1:])); able(); use(PHONE); cover()
    use(WATCH); quiet_home(); d1 = clock(); w0 = now(); use(PHONE); d0 = clock(); seen = lambda f, n=20: until(lambda: (lambda x: x if x['face'] == f else None)(look()), n, 0.2)
    def way(pat_w, pat_p):
        """폰이 말한 때부터 워치가 바뀐 때까지(ms)"""
        use(WATCH); w = logs(pat_w, w0); use(PHONE); p = logs(pat_p); return round((w[-1][0] - d1) - (p[-1][0] - d0)) if w and p else None
    for k in range(3):
        use(PHONE); rid = 'real%d' % k; n = now(); r = emu.rec('start', {'rid': rid, 'startAt': n - 5 * MIN, 'endAt': n + 45 * MIN, 'until': n + 50 * MIN, 'mic': ''}); say('켬', json.dumps(r, ensure_ascii=False)[:200]); use(WATCH); l = seen('REC')
        if l: break
        j = ways(); say('워치가 듣지 못함. 두 Play 서비스는 서로에게 닿는다고 하는가(폰, 워치):', j, adb('reverse', '--list')); use(PHONE); say(adb('forward', '--list'), logs('wrist')[-6:]); able()
        if all(j) or k == 2: break
        # 두 가상 기계 사이의 길이 저절로 풀렸다. 앱이 어찌할 수 없는 일이라 다시 잇고 새 수업으로 처음부터 한다
        use(PHONE); emu.rec('stop', {'rid': rid}); plug(); say('다시 이음', until(lambda: all(ways()), 150, 3))
    use(WATCH); check('폰에서 켜면 워치에 녹음 중(진짜 길)', l and l['big'].startswith('5:') and l['small'] == '45분 남음', l); o = until(lambda: emu.top() == ACT, 8); time.sleep(3); t = emu.top(); pic('9-watch'); check('워치 화면이 스스로 열리고, 워치 앱을 손으로 연 적이 없어도 가리는 것이 없음', o and t == ACT, t); fact('폰이 말한 뒤 워치가 바뀌기까지', '%s ms' % way('face NONE → REC', 'wrist ! .*"s":"rec"'))
    use(PHONE); say(logs('wrist open|wrist (놓|찾|보|닿)')); k = until(lambda: int(sh('stat -c %%Y /data/data/%s/no_backup/wrist-seen 2>/dev/null' % PKG) or 0), 8); check('워치가 받았다고 답함(seen)', k and k * 1000 >= n - 2000, k)
    emu.home(); emu.RIV('cam-stay'); use(WATCH); l = seen('CUT'); check('폰의 마이크를 빼앗기면 워치에 녹음 멈춤', l, l); time.sleep(4); check('떨림', [x[1] for x in buzzes(w0)] == ['CUT'], buzzes(w0)); fact('끊긴 뒤 워치가 바뀌기까지', '%s ms' % way('→ CUT', 'wrist ! .*"s":"cut"'))
    use(PHONE); emu.RIV('off'); use(WATCH); l = seen('BACK'); check('이어지면 다시 녹음 중', l and l['mid'].endswith('초 빠짐'), l); seen('REC', 14)
    t = now(); time.sleep(50); l = look(); check('15초마다 소식이 닿아 50초가 지나도 녹음 중', l['face'] == 'REC' and not logs('LOST', t), l['face'])
    sh('am force-stop ' + PKG); time.sleep(1); sh('am start -W -n %s' % ACT); l = look(); time.sleep(1); check('도중에 연 워치 앱도 바로 녹음 중', look()['face'] == 'REC', l)
    use(PHONE); p0 = emu.pid(PKG + ':rec'); m0 = emu.rec(); sh('am force-stop ' + GMS); adb('forward', '--remove', 'tcp:5601'); use(WATCH); t = now(); l = seen('LOST', 75); check('길이 끊기면 45초 뒤 확인 안 됨', l, '%.0f초 뒤 %s' % ((now() - t) / 1000, l)); plug(); l = seen('REC', 90); check('길이 돌아오면 녹음 중', l, l)
    use(PHONE); m1 = emu.rec(); check('폰의 Play 서비스가 꺼졌다 켜져도 녹음기는 그대로', p0 and emu.pid(PKG + ':rec') == p0 and m1['on'] and m1['cut'] == '' and len(m1['marks']) == len(m0['marks']) and m1['total'] > m0['total'], '녹음기 %s, %.0f초 더 저장, 표시 %d개' % (p0, (m1['total'] - m0['total']) / 16000, len(m1['marks']))); say(json.dumps(emu.rec('stop', {'rid': rid}), ensure_ascii=False)[:160]); use(WATCH); l = seen('NONE'); time.sleep(1.5); check('폰에서 끄면 워치도 끝', l and not signs() and emu.top() != ACT, '%s %s' % (l and l['face'], emu.top()))
    use(PHONE); crash = sh('logcat -d -b crash'); check('폰 앱이 죽지 않음', PKG not in crash, crash[:2000] if PKG in crash else ''); say('\n'.join(x[:240] for t, x in logs('wrist|watch')[:40])); able()

# ---------------------------------------------------------------- 돌리기

def main():
    a = sys.argv[1:]; emu.OUT = a[a.index('--out') + 1] if '--out' in a else 'out'; two = '--phone' in a; real = '--pair' in a; os.makedirs(emu.OUT, exist_ok=True)
    use(WATCH)
    try:
        prepare()
        if two: part('폰 앱의 녹음기에서 워치 화면까지', both); use(WATCH)
        elif real:
            if part('두 Play 서비스를 이음', pair): part('진짜로 이은 두 기계에서 수업 하나', both_real)
            use(WATCH)
        else:
            for n, f in (('처음', first), ('화면 여섯 가지', faces), ('어두운 화면', ambient), ('흐름', flow), ('소식이 끊김', lost), ('앱이 꺼짐', killed), ('알림을 허용하지 않음', denied), ('화면 크기와 글자', shapes), ('일한 양', cost)): part(n, f); emu.key('KEYCODE_WAKEUP')
    except Exception as e:
        import traceback; traceback.print_exc(); check('끝까지 돎', False, repr(e))
    use(WATCH); print('\n==== 워치 앱 기록 ====\n' + sh('logcat -d -s ngpt:* AndroidRuntime:E 2>/dev/null | grep -v beginning | cut -c1-220 | tail -120'))
    crash = sh('logcat -d -b crash'); check('워치 앱이 스스로 죽은 적이 없음', 'Process: ' + PKG not in crash, crash[:6000] if PKG in crash else '')
    bad = [r for r in emu.results if r[0] is False]; print('\n==== 워치 · API %d · 통과 %d · 실패 %d ====' % (emu.API, sum(1 for r in emu.results if r[0]), len(bad)))
    for o, n, d in emu.results: print({True: '통과', False: '실패', None: '잰 값'}[o], '|', n, '|', d)
    return 1 if bad else 0

if __name__ == '__main__': sys.exit(main())
