#!/usr/bin/env python3
"""워치 에뮬레이터에서 워치 앱을 실제로 돌려 보는 시험. 폰 시험(emu.py)의 도구를 함께 쓴다.

쓰는 법: python3 watch.py [--out 폴더] [--phone]
  화면 여섯 가지 · 어두운 화면 · 표시와 알림과 떨림 · 소식이 끊겼을 때 · 앱이 꺼졌다 켜졌을 때 · 네모난 화면과 큰 글자 · 일한 양(배터리)
  --phone   폰 에뮬레이터도 켜져 있다. 폰 앱의 진짜 녹음기가 보낸 말을 그대로 워치에 넣어, 녹음기에서 워치 화면까지 본다"""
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

def logs(pat, since=0): return [(t, l.split(': ', 1)[-1]) for t, l in emu.logged(pat) if t > since]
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
    """시스템이 적어 둔 이 앱의 떨림. 판마다 모양이 달라 글을 그대로 둔다"""
    o = sh('dumpsys vibrator_manager 2>/dev/null || dumpsys vibrator')
    return [' '.join(l.split())[:420] for l in o.splitlines() if PKG in l and re.search(r'usage|status|effect|reason', l, re.I)]
def signs(): return {n['id']: n for n in emu.notes()}

# ---------------------------------------------------------------- 준비

def prepare():
    adb('root'); time.sleep(3); adb('wait-for-device'); emu.API = int(sh('getprop ro.build.version.sdk'))
    say('안드로이드', sh('getprop ro.build.version.release'), 'API', emu.API, sh('getprop ro.build.fingerprint'), '·', sh('getprop ro.build.characteristics'), '· adb', sh('id -un'), '·', sh('wm size'), sh('wm density'))
    say('Play 서비스', sh("dumpsys package com.google.android.gms | grep -m1 versionName"), '· 항상 켜진 화면', sh('settings get global ambient_enabled'), sh('settings get secure doze_always_on'), '· 맨 위', emu.top())
    sh('settings put global hide_error_dialogs 1; settings put system time_12_24 24; settings put global stem_unlock 0; cmd alarm set-timezone Asia/Seoul; setprop persist.sys.timezone Asia/Seoul; settings put system screen_off_timeout 600000')
    o = adb('install', '-r', '-t', os.path.join(emu.HERE, '..', 'wear/build/outputs/apk/debug/wear-debug.apk'), timeout=180); say('깔기', o.splitlines()[-1] if o else '')
    if 'Success' not in o: raise RuntimeError('깔지 못함')
    sh('logcat -G 8M; logcat -c'); pic('0-face')

def first():
    """처음 연 화면: 알림을 묻고, 녹음이 없으면 없다고 한다"""
    sh('am start -W -n %s' % ACT); time.sleep(2)
    if emu.API >= 33:
        n = until(lambda: emu.find(emu.ui(), rid='permission_allow_button'), 15); pic('1-ask'); check('처음 열면 알림 허용을 묻는다', n, n and n['text'])
        if n: emu.press(n); time.sleep(2)
        if 'granted=true' not in sh('dumpsys package %s | grep POST_NOTIFICATIONS' % PKG): sh('pm grant %s android.permission.POST_NOTIFICATIONS' % PKG)
    d = desc(); pic('1-idle'); check('녹음이 없을 때', d == '녹음 없음. 폰에서 녹음을 켜면 여기에 보입니다.' and emu.top() == ACT, d)

# ---------------------------------------------------------------- 화면 여섯 가지

def faces():
    """설계 그림(native/shared/faces/galaxy-*.svg)과 같은 때, 같은 값으로 맞추고 찍는다"""
    sh('settings put global auto_time 0; date 12251423%s.05' % sh('date +%Y')); time.sleep(1); say('워치 시각', sh('date'))
    t = now(); feed(word('rec', at=t - 1421500 + 1300, end=t - 1421500 + 1300 + 50 * MIN, lv=3, t=t)); time.sleep(0.6); p = pic('rec'); l = look(); d = desc()
    check('녹음 중', re.fullmatch(r'23:4\d', l['big']) and l['small'] == '26분 남음' and l['bars'] == '3', l)
    check('고리는 지난 만큼만 주황', near(on_ring(p, 60), AC) and near(on_ring(p, 165), AC) and near(on_ring(p, 178), OFF) and near(on_ring(p, 330), OFF) and sum(on_ring(p, 12)) < 60, [on_ring(p, x) for x in (60, 165, 178, 330, 12)])
    check('소리 막대 셋이 켜짐', [near(px(p, 92.8 + 9.5 * i, 150), AC) for i in range(5)] == [True] * 3 + [False] * 2, [px(p, 92.8 + 9.5 * i, 150) for i in range(5)])
    check('화면을 읽어 주는 말', d == '녹음 중. 23분 지남. 26분 남음.', d)
    a = t - 1421500; t = now(); feed(word('cut', at=a, end=a + 50 * MIN, cutAt=t - 71000, why='busy', t=t)); time.sleep(0.6); p = pic('cut'); l = look(); d = desc()
    check('녹음 멈춤', l['big'] == '녹음 멈춤' and re.fullmatch(r'1분 1\d초째', l['mid']) and l['small'] == '폰에서 앱을 여세요' and near(px(p, 15, 113), AC) and near(px(p, 113, 200), AC), l); check('화면을 읽어 주는 말(멈춤)', d == '녹음 멈춤. 1분째. 폰에서 앱을 여세요.', d)
    t = now(); feed(word('rec', at=a, end=a + 50 * MIN, gap=72400, backAt=t - 300, t=t)); time.sleep(0.6); p = pic('back'); l = look(); check('다시 녹음 중', l['face'] == 'BACK' and l['mid'] == '1분 12초 빠짐', l)
    l = until(lambda: (lambda x: x if x['face'] == 'REC' else None)(look()), 12); check('8초 뒤 보통 화면으로', l and now() - t < 11000, '%.1f초 뒤 %s' % ((now() - t) / 1000, l and l['face']))
    t = now(); feed(word('rec', at=t - 45 * MIN + 1300, end=t + 5 * MIN + 1300, lv=2, t=t)); time.sleep(0.6); p = pic('end'); l = look(); d = desc(); check('5분 남음', l['big'] == '5분 남음' and re.fullmatch(r'녹음 4[45]:\d\d', l['mid']) and near(on_ring(p, 295), AC) and near(on_ring(p, 310), OFF), l); check('화면을 읽어 주는 말(5분)', d.startswith('녹음 중. 5분 남음. 녹음 4'), d)
    t = now(); feed(word('rec', at=t - 1421500, end=t + 1580000, lv=0, dead=True, t=t)); time.sleep(0.6); pic('quiet'); l = look(); check('소리가 들어오지 않을 때', l['dead'] == 'true' and '소리가 들어오지 않습니다' in l['say'], l)
    t = now(); feed(word('rec', at=t - 1421500, end=t + 1580000, lv=3, t=t)); time.sleep(1); b = now(); say('소식을 끊음'); l = until(lambda: (lambda x: x if x['face'] == 'LOST' else None)(look()), 60, 1); s = (now() - t) / 1000
    check('45초 소식이 없으면 확인 안 됨', l and 44 <= s <= 49, '%.1f초 뒤 %s' % (s, l)); time.sleep(max(0, 61 - (now() - t) / 1000)); p = pic('lost'); l = look(); check('소식 없음 글', l['small'] == '1분째 소식 없음' and l['mid'] == '폰을 확인하세요', l); d = desc(); check('화면을 읽어 주는 말(확인 안 됨)', d == '확인 안 됨. 폰을 확인하세요. 1분째 소식 없음.', d)
    z = buzzes(b); check('소식 없음에 한 번 떨림', [x[1] for x in z] == ['LOST'] and not z[0][2], z); a = logs('ask', 0); fact('폰에 물어본 기록', a[-3:])

def ambient():
    """항상 켜진 화면: 앱이 그대로 보이고, 초가 없고, 1분에 한 번만 그린다"""
    t0 = t = now(); at = t - 23 * MIN - 20000; talk = lambda: feed(word('rec', at=at, end=at + 50 * MIN, lv=3, t=now())); talk(); time.sleep(1); emu.key('KEYCODE_SLEEP'); time.sleep(4)
    w = sh('dumpsys power | grep -m1 mWakefulness='); p = pic('dim'); say(w, '맨 위', emu.top(), sh('dumpsys display | grep -m3 -i "mScreenState\\|mState="'))
    if 'Dozing' not in w: fact('어두운 화면', '이 에뮬레이터에서는 어두운 화면으로 가지 않음: ' + w); emu.key('KEYCODE_WAKEUP'); return
    n = lit(p); check('어두운 화면에서도 앱이 그대로 보임', emu.top() == ACT, emu.top()); check('어두운 화면은 거의 꺼져 있음(15% 아래)', 0.005 < n < 0.15, '켜진 점 %.1f%%' % (n * 100))
    check('어두운 화면의 고리는 가늘고 어두운 주황', near(on_ring(p, 100), AC_DIM, 60) and not near(px(p, 113, 9), AC), [on_ring(p, 100), on_ring(p, 220)]); l = look(True); check('초를 보이지 않음', re.fullmatch(r'2\d분', l['big']), l['big'])
    f = lambda: int((re.search(r'Total frames rendered: (\d+)', sh('dumpsys gfxinfo ' + PKG)) or [0, -1])[1]); f0 = f(); c0 = emu.cpu(emu.pid(PKG)); a = time.time()
    while time.time() - a < 62: talk(); time.sleep(15)
    f1 = f(); check('어두운 동안 다시 그린 횟수: 말은 15초마다 닿아도 1분에 한두 번', 1 <= f1 - f0 <= 5, '%.0f초 동안 %d번, 프로세서 %.2f초' % (time.time() - a, f1 - f0, emu.cpu(emu.pid(PKG)) - c0)); pic('dim2')
    t = now(); feed(word('cut', at=at, end=at + 50 * MIN, cutAt=t - 65000, why='busy', t=t)); time.sleep(3); p = pic('dim-cut'); check('어두운 화면에서 멈춤이 바로 보임', near(px(p, 6, 113), AC, 60) and look(True)['mid'] == '1분째' and lit(p) < 0.15, [px(p, 6, 113), look(True)['mid'], '%.1f%%' % (lit(p) * 100)])
    emu.key('KEYCODE_WAKEUP'); time.sleep(2); check('손목을 들면(깨우면) 앱이 그대로 있음', emu.top() == ACT and near(px(pic('awake'), 15, 113), AC), emu.top())
    t = now(); feed(word('rec', at=at, end=at + 50 * MIN, gap=9000, backAt=t, t=t)); time.sleep(1)

def flow():
    """폰의 말이 진짜 길(워치의 Play 서비스 → Ear)로 왔을 때: 화면이 스스로 열리는가, 표시 · 알림 · 떨림"""
    feed(word('off', why='user')); time.sleep(2); check('녹음이 끝나면 화면도 표시도 스스로 사라짐', emu.top() != ACT and not signs(), '%s %s' % (emu.top(), list(signs())))
    a = now(); at = a - 60000; end = at + 50 * MIN; feed(word('rec', at=at, end=end, lv=2, t=a), 'item'); s = until(lambda: signs().get(1), 15); g = logs('feed|face|open', a); say(g)
    check('놓아 둔 상태(데이터 항목)가 Play 서비스를 거쳐 앱에 닿음', any('face NONE → REC' in l for t, l in g), g)
    check('시계 화면의 표시(Ongoing Activity)', s and s['title'] == '녹음 중' and 'ONGOING_EVENT' in s['flags'] and 'ongoingactivities' in s['raw'], s and (s['title'], s['text'], s['flags'])); o = emu.top()
    b = [l.strip()[:300] for l in sh('logcat -d -s ActivityTaskManager:* ActivityStarter:* | grep -i -E "background activity|BAL|wear.WatchActivity" | tail -6').splitlines()]; fact('녹음이 시작될 때 화면이 스스로 열렸는가', '%s · %s' % ('열림' if o == ACT else '열리지 않음(맨 위 %s)' % o, b)); time.sleep(1); pic('2-auto')
    r = feed(word('rec', at=at, end=end, lv=5, t=now()), 'self'); time.sleep(2); fact('자기에게 보낸 메시지', logs('feed self', a))
    emu.key('KEYCODE_HOME'); time.sleep(3); pic('3-home'); say('맨 위', emu.top())
    # 앱이 보이지 않을 때 끊김: 3초에 떨리고 알림, 이어지면 알림을 거두고 짧게
    c = now(); w = lambda: word('cut', at=at, end=end, cutAt=c, why='call', t=now()); feed(w()); time.sleep(max(0, 3.2 - (now() - c) / 1000)); feed(w()); time.sleep(1.5); s = signs(); z = buzzes(c)
    check('끊기고 3초 뒤 떨리고 알림', [x[1] for x in z] == ['CUT'] and z[0][2] and 2900 < z[0][0] - c < 6500 and 2 in s and s[2]['title'] == '녹음이 멈췄습니다' and s[2]['text'] == '폰에서 앱을 여세요.' and s[1]['title'] == '녹음 멈춤', '%s %s' % (z, {k: (v['title'], v['text']) for k, v in s.items()})); pic('4-cut-alert')
    v = shaken(); fact('시스템이 적어 둔 떨림', v[-3:])
    time.sleep(2); t = now(); feed(word('rec', at=at, end=end, gap=8000, backAt=t, t=t)); time.sleep(2); s = signs(); z = buzzes(t); check('이어지면 알림을 거두고 짧게 한 번', [x[1] for x in z] == ['BACK'] and list(s) == [1] and s[1]['title'] == '녹음 중', '%s %s' % (z, [(v['title'], v['text']) for v in s.values()]))
    t = now(); e2 = t + 5 * MIN - 1000; feed(word('rec', at=at, end=e2, gap=8000, backAt=t - 20000, t=t)); time.sleep(2); s = signs(); z = buzzes(t); check('5분 남으면 짧게 한 번', [x[1] for x in z] == ['END'] and 4 in s and s[4]['title'] == '수업이 5분 남았습니다', '%s %s' % (z, [(v['title'], v['text']) for v in s.values()]))
    # 표시를 누르면 앱이 열린다
    sh('am start -n %s -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d %s://now' % (ACT, PKG)); time.sleep(2); check('폰이 여는 주소로 열림', emu.top() == ACT, emu.top()); sh('am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d %s://now' % PKG); time.sleep(1); check('화면은 늘 하나', sh('dumpsys activity activities').count('* Hist') >= 1 and len(re.findall(r'\* Hist +#\d+: ActivityRecord\{\w+ u0 %s' % re.escape(PKG), sh('dumpsys activity activities'))) == 1, '')

def lost():
    """화면이 꺼져 있고 앱이 보이지 않을 때: 알람 하나가 소식이 끊긴 것을 알아낸다"""
    emu.key('KEYCODE_HOME'); time.sleep(1); t = now(); at = t - 10 * MIN; feed(word('rec', at=at, end=at + 50 * MIN, lv=2, t=t)); time.sleep(1); emu.key('KEYCODE_SLEEP')
    say(' '.join(sh("dumpsys alarm | grep -A4 '%s' | head -12" % PKG).split())[:600]); z = until(lambda: buzzes(t), 110, 2); check('소식이 끊기면 알람이 깨워 한 번 떨리고 알림', z and z[0][1] == 'LOST' and 45000 <= z[0][0] - t < 90000 and z[0][2], '%s · 마지막 소식에서 %.1f초 뒤' % (z, (z[0][0] - t) / 1000 if z else 0))
    s = signs(); check('확인 안 됨으로 바뀜', 3 in s and s[3]['title'] == '폰 소식이 없습니다' and s[1]['title'] == '확인 안 됨' and s[1]['text'] == '폰을 확인하세요', {k: (v['title'], v['text']) for k, v in s.items()}); time.sleep(8); check('한 번만', len(buzzes(t)) == 1, buzzes(t))
    sh('kill -9 ' + emu.pid(PKG)); time.sleep(1); emu.key('KEYCODE_WAKEUP'); sh('am start -W -n %s' % ACT); time.sleep(2); l = look(); fact('끊긴 채로 앱이 꺼졌다가 다시 열면', l); check("끊긴 줄 알면서 '녹음 중'이라고 하지 않음", l['face'] in ('LOST', 'NONE'), l)
    a = now(); feed(word('rec', at=at, end=at + 50 * MIN, lv=2, t=a)); time.sleep(1.5); s = signs(); check('소식이 돌아오면 바로 녹음 중, 떨리지 않음', look()['face'] == 'REC' and 3 not in s and not buzzes(a), '%s %s' % (list(s), buzzes(a)))

def killed():
    """멈춘 동안 워치 앱이 꺼졌다 켜져도 같은 일로 다시 떨리지 않는다"""
    emu.key('KEYCODE_HOME'); c = now() - 70000; at = c - 5 * MIN; w = lambda: word('cut', at=at, end=at + 50 * MIN, cutAt=c, why='busy', t=now()); a = now(); feed(w()); time.sleep(1.5); z = buzzes(a); sh('kill -9 ' + emu.pid(PKG)); time.sleep(1.5); g = emu.pid(PKG); feed(w()); time.sleep(1.5)
    check('앱이 꺼졌다 켜져도 두 번 떨리지 않음', [x[1] for x in z] == ['CUT'] and not g and len(buzzes(a)) == 1 and look()['face'] == 'CUT', '%s → %s' % (z, buzzes(a))); t = now(); feed(word('rec', at=at, end=at + 50 * MIN, gap=t - c, backAt=t, t=t)); time.sleep(1); check('이어짐은 알림', [x[1] for x in buzzes(t)] == ['BACK'], buzzes(t))

def shapes():
    """네모난 화면 · 작은 화면 · 큰 글자에서도 흐트러지지 않는다"""
    sh('am start -W -n %s' % ACT); t = now(); at = t - 1421500; put = lambda s='rec', **k: feed(word(s, at=at, end=at + 50 * MIN, lv=3, t=now(), **k)); put(); time.sleep(1); a = grab(); sh('settings put system font_scale 1.3'); time.sleep(2); put(); time.sleep(1); b = pic('5-font'); sh('settings put system font_scale 1.0')
    d = sum(abs(x - y) > 60 for x, y in zip(a[2][::7], b[2][::7])) / len(a[2][::7]); check('글자 크기를 키워도 그대로', d < 0.03, '다른 점 %.2f%%' % (d * 100)); time.sleep(1)
    for n, z in (('6-square', '360x400'), ('7-small', '320x320')):
        sh('wm size ' + z); time.sleep(3); put(); time.sleep(1); p = pic(n); check(z + ' 화면에서도 한가운데에 온전히', near(on_ring(p, 90), AC, 40) and near(on_ring(p, 270), OFF, 40), [on_ring(p, 90), on_ring(p, 270)]); put('cut', cutAt=now() - 5000, why='call'); time.sleep(1); pic(n + '-cut'); put(); time.sleep(0.5)
    sh('wm size reset'); time.sleep(2)

def cost():
    """배터리: 말 하나가 닿을 때 얼마나 일하는가. 화면은 꺼져 있고 앱은 보이지 않는다"""
    emu.key('KEYCODE_HOME'); at = now() - 10 * MIN; go = lambda how: feed(word('rec', at=at, end=at + 50 * MIN, lv=2, t=now()), how); go('word'); time.sleep(1); emu.key('KEYCODE_SLEEP'); time.sleep(2); p = emu.pid(PKG); c = emu.cpu(p); a = now(); time.sleep(20); i = emu.cpu(p) - c; c = emu.cpu(p)
    for k in range(30): go('word')
    u = emu.cpu(p) - c; fact('일한 양', '말 하나에 프로세서 %.0fms, 말이 없는 20초 동안 %.0fms, 메모리 %s' % (u / 30 * 1000, i * 1000, ' '.join(sh("dumpsys meminfo %s | grep 'TOTAL PSS\\|TOTAL:'" % PKG).split())[:80]))
    o = sh('dumpsys activity services ' + PKG); w = sh("dumpsys power | grep -i '%s' | grep -i lock" % PKG); check('띄워 둔 서비스도, 깨워 두는 것도 없음', 'isForeground=true' not in o and not w, w[:200]); check('화면이 꺼져 있는 동안 스스로 하는 일이 거의 없음', i <= 0.1, '%.0fms' % (i * 1000)); n = len(re.findall(r'Late', sh('dumpsys alarm | grep -A3 "RTC\\|ELAPSED" | grep -i Late'))); fact('걸어 둔 알람', sh("dumpsys alarm | grep -c '%s/kr.nationalgym.pt.wear.Late'" % PKG)); emu.key('KEYCODE_WAKEUP'); time.sleep(1)
    feed(word('off', why='user')); time.sleep(1.5); check('끝', not signs(), list(signs()))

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
    use(PHONE); emu.prepare(); emu.open_app(); a = time.time(); w = emu.ok('info'); fact('워치가 없는 폰의 info().watch', '%s · 답하는 데 %.2f초' % (json.dumps(w['watch']), time.time() - a)); check('워치가 없으면 있다고 하지 않음', w['watch'] is None or w['watch']['app'] is False, w['watch'])
    use(WATCH); d = now(); sh('date @%d' % (d // 1000 + 190)); use(PHONE); p = now(); use(WATCH); say('워치의 시계를 폰보다 %.0f초 빠르게' % ((now() - p) / 1000)); emu.key('KEYCODE_HOME'); feed(word('off')); threading.Thread(target=relay, daemon=True).start(); time.sleep(1); seen = lambda f, n=25: until(lambda: (lambda x: x if x['face'] == f else None)(look()), n, 0.3)
    use(PHONE); emu.start('w1', end=3000, begin=emu.phone_ms() - 5 * MIN); use(WATCH); l = seen('REC'); check('폰에서 켜면 워치에 녹음 중', l and l['big'].startswith('5:') and l['small'] == '50분 남음', l); time.sleep(8); l = look(); fact('소리 막대', l['bars']); pic('8-from-phone')
    use(PHONE); emu.home(); emu.RIV('cam'); use(WATCH); l = seen('CUT'); check('폰의 마이크를 빼앗기면 워치에 녹음 멈춤', l and l['mid'].endswith('초째'), l); time.sleep(5); z = [x[1] for x in buzzes(d)]; check('떨림', z == ['CUT'], z)
    use(PHONE); emu.RIV('off'); use(WATCH); l = seen('BACK'); check('이어지면 다시 녹음 중', l and l['mid'].endswith('초 빠짐'), l); l = seen('REC', 14); use(PHONE); s = emu.rec(); p = emu.phone_ms(); use(WATCH); l = look(); a, b = map(int, l['big'].split(':')); e = (p - (s['marks'][0]['t'] - 5 * MIN)) / 1000 - (a * 60 + b); check('시계가 달라도 지난 시간이 폰과 같음', abs(e) < 3, '워치 %s, 차이 %.1f초' % (l['big'], e))
    LINK['on'] = False; l = seen('LOST', 70); check('길이 끊기면 확인 안 됨', l, l); LINK['on'] = True; l = seen('REC', 25); check('길이 돌아오면 녹음 중', l, l)
    use(PHONE); emu.front(); time.sleep(2); emu.ok('stop', {'rid': 'w1'}); use(WATCH); l = seen('NONE'); check('폰에서 끄면 워치도 끝', l and not signs(), l); fact('옮긴 말', '%d개, 하나에 %.0fms' % (LINK['n'], 1000 * sum(LINK['ms']) / max(1, len(LINK['ms']))))
    use(PHONE); g = [x for t, x in emu.logged('wrist')]; say('\n'.join(x[:260] for x in g[:12])); crash = sh('logcat -d -b crash'); check('폰 앱이 죽지 않음', PKG not in crash, crash[:3000] if PKG in crash else '')

def probe():
    """두 에뮬레이터의 Play 서비스를 이을 길이 있는지 살펴본다(README 의 '확인한 것')"""
    for n, w in (('폰', PHONE), ('워치', WATCH)):
        use(w); say('====', n, sh('getprop ro.build.fingerprint')); say(sh('pm list packages | grep -i -E "wear|companion|gms"'))
        say(sh("ls -la /data/data/com.google.android.gms/databases | grep -i -E 'wear|node|connect|config|datalayer' | head -20")[:1500])
        say(sh("dumpsys activity service com.google.android.gms/.wearable.service.WearableService | head -80")[:5000])
        say(sh("for d in /data/data/com.google.android.gms/databases/*onnection*onfig* /data/data/com.google.android.gms/databases/node.db; do echo == $d; sqlite3 $d .schema 2>&1 | head -20; done")[:3000]); say(sh('ss -ltn 2>/dev/null | head; netstat -ltn 2>/dev/null | head')[:800])

# ---------------------------------------------------------------- 돌리기

def main():
    a = sys.argv[1:]; emu.OUT = a[a.index('--out') + 1] if '--out' in a else 'out'; two = '--phone' in a; os.makedirs(emu.OUT, exist_ok=True)
    use(WATCH)
    try:
        prepare()
        if two: part('폰 앱의 녹음기에서 워치 화면까지', both); part('두 에뮬레이터를 잇는 길', probe); use(WATCH)
        else:
            for n, f in (('처음', first), ('화면 여섯 가지', faces), ('어두운 화면', ambient), ('흐름', flow), ('소식이 끊김', lost), ('앱이 꺼짐', killed), ('화면 크기와 글자', shapes), ('일한 양', cost)): part(n, f); emu.key('KEYCODE_WAKEUP')
    except Exception as e:
        import traceback; traceback.print_exc(); check('끝까지 돎', False, repr(e))
    use(WATCH); print('\n==== 워치 앱 기록 ====\n' + sh('logcat -d -s ngpt:* AndroidRuntime:E 2>/dev/null | grep -v beginning | cut -c1-220 | tail -120'))
    crash = sh('logcat -d -b crash'); check('워치 앱이 스스로 죽은 적이 없음', 'Process: ' + PKG not in crash, crash[:6000] if PKG in crash else '')
    bad = [r for r in emu.results if r[0] is False]; print('\n==== 워치 · API %d · 통과 %d · 실패 %d ====' % (emu.API, sum(1 for r in emu.results if r[0]), len(bad)))
    for o, n, d in emu.results: print({True: '통과', False: '실패', None: '잰 값'}[o], '|', n, '|', d)
    return 1 if bad else 0

if __name__ == '__main__': sys.exit(main())
