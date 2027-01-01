#!/usr/bin/env python3
"""에뮬레이터에서 앱을 실제로 돌려 보는 시험. 파이썬에 처음부터 들어 있는 것만 쓴다.

쓰는 법: python3 emu.py <묶음> [--min 분] [--out 폴더] [--only 토막,토막]      토막은 이 파일 안의 함수 이름(page_first,page_bat 따위)
  keep    녹음이 이어지는가: 홈 · 다른 앱 · 화면 끔 · 잠든 폰(doze) · 앱을 밀어서 닫기 · 마이크를 꽂고 뺌
  cut     끊김과 이어짐: 통화 · 다른 녹음 앱 · 마이크 사용 끄기 · 녹음기 꺼짐 · 화면 쪽 꺼짐 · 시각 알림
  page    화면: 허용 묻기 · 바깥 링크 · 창 · 자판 · 뒤로 · 인터넷 없음 · 파일 · 공유
  old     웹뷰가 오래되어 화면을 열 수 없는 에뮬레이터(안드로이드 10~12): 안내 화면과, 화면 없이 부리는 녹음기

시험용 화면(native/shared/selftest.html)을 이 프로그램이 내보내고, 그 화면에 일을 시키고 답을 받는다.
모든 수치는 기록에 그대로 찍는다. 하나라도 실패하면 1 로 끝난다."""
import array, base64, json, os, re, socket, struct, subprocess, sys, threading, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PKG = 'kr.nationalgym.pt.trial'
ACT = PKG + '/kr.nationalgym.pt.MainActivity'
RIVAL = 'kr.nationalgym.pt.rival'
REC = '/data/data/%s/no_backup/rec' % PKG           # 폰에 저장된 소리(시험판도 디버거가 붙지 않으므로 에뮬레이터의 root 로 본다)
PORT = 8080
OUT = 'out'
T0 = time.time()
results = []

# ---------------------------------------------------------------- 기록

def say(*a): print('%6.1f ' % (time.time() - T0) + ' '.join(str(x) for x in a), flush=True)
def check(name, ok, detail=''):
    results.append((bool(ok), name, str(detail))); say('[통과]' if ok else '[실패]', name, '·', detail); return bool(ok)
ONLY = []
def part(name, f, *a):
    """한 토막이 넘어져도 나머지는 마저 돌린다"""
    if ONLY and f.__name__ not in ONLY + ['<lambda>']: return
    say('----', name)
    try: return f(*a)
    except Exception as e:
        import traceback; traceback.print_exc(file=sys.stdout); check(name + ': 끝까지 돎', False, repr(e)); stuck('-%d' % len(results))
def fact(name, detail): results.append((None, name, str(detail))); say('[잰 값]', name, '·', detail)

# ---------------------------------------------------------------- 폰

SER = []                                              # 가상 기계가 둘이면 어느 쪽인지(watch.py 가 폰과 워치를 오가며 쓴다)
def adb(*a, timeout=60, raw=False):
    p = subprocess.run(['adb', *SER, *a], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=timeout)
    return p.stdout if raw else p.stdout.decode('utf-8', 'replace').strip()
def sh(c, timeout=60): return adb('shell', c, timeout=timeout)
def emu(*a): return adb('emu', *a)
def pid(name): return sh('pidof ' + name).split(' ')[0]
def key(k): sh('input keyevent ' + str(k))
def phone_ms(): return int(sh('date +%s%3N'))
API = 0

def disk(rid):
    """폰에 실제로 저장된 샘플 수와 폰 시각(ms). 앱에 묻지 않고 파일 크기를 잰다"""
    o = sh('date +%%s%%3N; ls -l %s/%s' % (REC, rid))
    t, n = 0, 0
    for l in o.splitlines():
        if re.match(r'^\d{13}$', l.strip()): t = int(l)
        p = l.split()
        if len(p) >= 8 and p[-1].endswith('.pcm'): n = max(n, int(p[-1][:-4]) + int(p[4]) // 2)
    return t, n
def files(rid):
    o = sh('ls %s/%s' % (REC, rid)).split()
    b = b''
    for f in sorted(x for x in o if x.endswith('.pcm')): b += adb('exec-out', 'cat', '%s/%s/%s' % (REC, rid, f), raw=True, timeout=120)
    return b

def notes(chan=None):
    """지금 떠 있는 이 앱의 알림: [{id, chan, title, text, flags, raw}]"""
    o = sh('dumpsys notification --noredact')
    i = o.find('Notification List:')
    out = []
    if i < 0: return out
    body = re.split(r'\n  (?=\S)', o[i:], maxsplit=1)[0]
    for r in body.split('NotificationRecord(')[1:]:
        if ('pkg=' + PKG + ' ') not in r[:300]: continue
        g = lambda p: (re.search(p, r) or [None, ''])[1]
        n = {'id': int(g(r' id=(\d+)') or 0), 'chan': g(r'channel=(\w+)'), 'title': g(r'android\.title=\w+ \((.*?)\)\n'), 'text': g(r'android\.text=\w+ \((.*?)\)\n'), 'flags': g(r'flags=(\S+)'), 'raw': r}
        if 'GROUP_SUMMARY' in n['flags']: GROUPED.append(n['flags']); continue      # 폰이 저절로 만든 묶음 머리. 우리가 낸 알림이 아니다
        if chan is None or n['chan'] == chan: out.append(n)
    return out
GROUPED = []

def shot(name, width=432):
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, name + '.png')
    open(p, 'wb').write(adb('exec-out', 'screencap', '-p', raw=True))
    j = os.path.join(OUT, name + '.jpg')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-vf', 'scale=%d:-1' % width, '-q:v', '5', j])
    say('화면 그림', name, os.path.getsize(j) if os.path.exists(j) else 0)

def stuck(k=''):
    """넘어진 때의 화면을 남긴다. 작업 기록은 누구나 볼 수 있고, 그때 앱이 진짜 주소를 열고 있으면 로그인 화면에 사람 이름이 보인다.
    그래서 그림은 글자를 읽을 수 없게 작게 줄이고, 화면의 글은 로그인 화면이 아닐 때만 적는다"""
    try:
        shot('99-stuck' + k, 36); say('맨 위', top()); t = [n['text'] for n in ui() if n.get('text')]
        say('화면의 글', '로그인 화면이라 적지 않음' if any(w in x for x in t for w in ('로그인', '비밀번호')) else [x[:60] for x in t[:40]])
    except Exception as e: say('화면을 남기지 못함', repr(e)[:120])

def ui(read=False):
    """지금 화면의 글과 자리. read: 화면 읽기(TalkBack)가 읽을 것만.
    웹뷰는 화면 읽기가 묻기 시작해야 글을 준비하고, 한동안 묻지 않으면 다시 접어 둔다. 그래서 오랜만의 첫 물음에는 빈 화면으로 답한다. 그럴 때는 잠깐 뒤에 다시 묻는다(세 번까지)"""
    bare = 0
    for _ in range(9):
        sh('rm -f /sdcard/u.xml; uiautomator dump %s /sdcard/u.xml' % ('--compressed' if read else ''))
        x = sh('cat /sdcard/u.xml')
        try: t = ET.fromstring(x) if x.startswith('<?xml') else None
        except ET.ParseError: t = None
        n = None if t is None else [n.attrib for n in t.iter('node')]
        if n and bare < 3 and any(w.get('class') == 'android.webkit.WebView' and not any(k.get('text') for k in w.iter('node') if k is not w) for w in t.iter('node')): bare += 1; time.sleep(1); continue
        if n is not None:
            # 갓 켠 에뮬레이터가 느려서 뜨는 '홈 화면이 응답하지 않음' 창이 앱을 가리면 치우고 다시 본다(우리 앱의 것이면 그대로 둔다)
            w = find(n, like="isn't responding"); b = w and 'PT' not in w['text'] and find(n, text='Wait')
            if not b: return n
            say('다른 앱의 창을 치움', w['text']); press(b)
        time.sleep(1)
    return []
def press(n): a = list(map(int, re.findall(r'\d+', n['bounds']))); sh('input tap %d %d' % ((a[0] + a[2]) // 2, (a[1] + a[3]) // 2))
def find(nodes, text=None, rid=None, like=None):
    for n in nodes:
        if text is not None and n.get('text') == text or rid is not None and n.get('resource-id', '').endswith(rid) or like is not None and like in n.get('text', ''): return n
def tap(text=None, rid=None, like=None, wait=12):
    end = time.time() + wait
    while time.time() < end:
        n = find(ui(), text, rid, like)
        if n: press(n); time.sleep(1); return n
        time.sleep(0.5)
    return None
def seek(like, wait=30):
    """목록을 내려 가며 찾아 누른다"""
    end = time.time() + wait; w, h = map(int, re.findall(r'\d+', sh('wm size').splitlines()[-1]))
    while time.time() < end:
        n = find(ui(), like=like)
        if n: press(n); time.sleep(1); return n
        sh('input swipe %d %d %d %d 400' % (w // 2, h * 3 // 4, w // 2, h // 3)); time.sleep(1)
    return None
def top():
    o = sh('dumpsys activity activities')
    m = re.search(r'(?:topResumedActivity|mResumedActivity|ResumedActivity)[=:].*? ([\w.]+/[\w.$]+)', o)
    return m[1] if m else ''

# ---------------------------------------------------------------- 시험용 화면과 말하기

class Page:
    def __init__(self): self.cond = threading.Condition(); self.cur = None; self.todo = []; self.done = {}; self.seq = 0; self.blobs = {}; self.seen = {}; self.down = False; self.code = 0; self.given = {}; self.turn = {}; self.open = set()
    def ask(self, page):
        """화면이 일을 달라고 길게 묻는다. 새로 열린 화면이 있으면 옛 화면에는 주지 않는다.
        화면은 맡은 일을 끝내고 답을 보낸 뒤에야 다시 묻는다. 답 없이 다시 물었으면 맡긴 말이 가다가 없어진 것이므로 그 일을 다시 준다
        (안드로이드 16은 뒤로 간 앱의 인터넷을 끊는다. 길게 묻던 연결이 그때 소리 없이 죽는다)"""
        with self.cond:
            if page not in self.seen: self.seen[page] = time.time(); self.cur = page
            n = self.turn[page] = self.turn.get(page, 0) + 1; g = self.given.pop(page, None); self.cond.notify_all()
            if g and g['i'] in self.open: say('맡긴 말이 없어져 다시 줌'); self.todo.insert(0, g)
            end = time.time() + 20
            while time.time() < end:
                if page != self.cur or n != self.turn[page]: return {}
                if self.todo: g = self.given[page] = self.todo.pop(0); return g
                self.cond.wait(1)
            return {}
    def result(self, i, o):
        with self.cond: self.done[i] = o; self.given = {k: g for k, g in self.given.items() if g['i'] != i}; self.cond.notify_all()
    def js(self, code, timeout=40):
        with self.cond:
            self.seq += 1; i = self.seq; self.open.add(i); self.todo.append({'i': i, 'js': code}); self.cond.notify_all(); end = time.time() + timeout
            while i not in self.done:
                if time.time() > end: self.open.discard(i); self.todo = [t for t in self.todo if t['i'] != i]; raise TimeoutError('화면이 답하지 않음(%s): %s' % ('맡아 갔음' if any(g['i'] == i for g in self.given.values()) else '맡아 가지 않음', code[:90]))
                self.cond.wait(0.5)
            self.open.discard(i); o = self.done.pop(i)
        if o and 'e' in o: raise RuntimeError('화면 오류: %s (%s)' % (o['e'], code[:90]))
        return (o or {}).get('r')
    def fresh(self, old, timeout=60):
        """old 가 아닌 새 화면이 열릴 때까지"""
        end = time.time() + timeout
        with self.cond:
            while self.cur == old and time.time() < end: self.cond.wait(0.5)
            return self.cur if self.cur != old else None
P = Page()

# 진짜 저장 서버(worker)가 다른 주소의 화면에 허락하는 머리말 그대로. page_api 가 쓴다
CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': re.search(r"'Access-Control-Allow-Headers'\s*:\s*'([^']*)'", open(os.path.join(ROOT, 'worker', 'golf-pt-storage-worker.js'), encoding='utf-8').read())[1]}
API_SEEN = []

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def out(self, b, t='application/json', code=200, more={}):
        try:
            self.send_response(code); self.send_header('Content-Type', t); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store')
            for k in more: self.send_header(k, more[k])
            self.end_headers(); self.wfile.write(b)
        except OSError: pass
    def do_OPTIONS(self): API_SEEN.append(('물음', self.headers.get('Access-Control-Request-Headers'))); self.out(b'', more=CORS)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = dict(urllib.parse.parse_qsl(u.query))
        if P.down: self.close_connection = True; self.connection.close(); return
        if P.code and not u.path.startswith('/cmd'): return self.out(('<!doctype html><title>오류</title><body style="background:#fff"><h1>%d</h1>' % P.code).encode(), 'text/html; charset=utf-8', P.code)
        if u.path == '/cmd': return self.out(json.dumps(P.ask(q.get('page', ''))).encode())
        if u.path == '/sw.js': return self.out(b"self.addEventListener('install', e => self.skipWaiting()); self.addEventListener('fetch', e => { if (e.request.url.endsWith('/from-sw')) e.respondWith(new Response('sw')); else if (e.request.mode === 'navigate' && e.request.url.includes('/two.html')) e.respondWith(caches.open('c').then(c => fetch(e.request).then(r => { if (!r.ok) return c.match('/two'); c.put('/two', r.clone()); return r; }, () => c.match('/two')))); });", 'text/javascript')
        if u.path in ('/', '/selftest.html', '/two.html'): return self.out(open(os.path.join(ROOT, 'native', 'shared', 'selftest.html'), 'rb').read(), 'text/html; charset=utf-8')
        self.out(b'no', 'text/plain', 404)
    def do_POST(self):
        u = urllib.parse.urlparse(self.path); q = dict(urllib.parse.parse_qsl(u.query)); b = self.rfile.read(int(self.headers.get('Content-Length') or 0))
        if u.path == '/res': P.result(int(q['i']), json.loads(b or b'null'))
        elif u.path == '/blob': P.blobs[q['name']] = b
        elif u.path == '/api': API_SEEN.append(('요청', self.headers.get('X-Requested-With'))); return self.out(json.dumps({'size': len(b), 'type': self.headers.get('Content-Type')}).encode(), more=CORS)
        self.out(b'{}')

def call(m, a=None, timeout=40):
    r = P.js('return await T.call(%s, %s);' % (json.dumps(m), json.dumps(a or {})), timeout)
    return r
def ok(m, a=None, timeout=40):
    r = call(m, a, timeout)
    if 'ok' not in r: raise RuntimeError('%s 실패: %s' % (m, r))
    return r['ok']
def state(): return ok('state')
def events(since=0): return [e for e in P.js('return T.ev;') if e['t'] >= since]
def open_app(host='10.0.2.2', wait=90, page='selftest.html'):
    old = P.cur
    sh("am start -W -n %s -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -d 'http://%s:%d/%s?run=1'" % (ACT, host, PORT, page), 90)
    p = P.fresh(old, wait)
    if not p: shot('99-no-page'); say(sh('logcat -d -t 80 -s ngpt:* chromium:* AndroidRuntime:E cr_*:*')); raise RuntimeError('화면이 열리지 않음')
    return p
def front():
    """아이콘을 누른 것처럼 앱을 앞으로"""
    sh('am start -n %s -a android.intent.action.MAIN -c android.intent.category.LAUNCHER' % ACT)
def home(): key('KEYCODE_HOME'); time.sleep(1)
def start(rid, mic='', until=4200, end=3000, begin=None, again=False):
    n = phone_ms()
    return P.js('return await T.start(%s);' % json.dumps({'rid': rid, 'startAt': begin or n, 'endAt': n + end * 1000, 'until': n + until * 1000, 'mic': mic, 'again': again}), 40)
def until(f, timeout, step=0.5):
    end = time.time() + timeout
    while time.time() < end:
        v = f()
        if v: return v
        time.sleep(step)
    return None
def alerts(): return notes('alert')
def lock(): key('KEYCODE_SLEEP'); time.sleep(2)
def unlock():
    """화면을 켜고 잠금을 푼다. 앱이 맨 위에 있었으면 다시 보인다"""
    key('KEYCODE_WAKEUP'); time.sleep(1.5); sh('wm dismiss-keyguard'); time.sleep(1.5)
def grows(rid, sec):
    """sec 초 동안 폰에 저장된 소리(초)와 흐른 시간(초)"""
    a, na = disk(rid); time.sleep(sec); b, nb = disk(rid); return (nb - na) / 16000, (b - a) / 1000
def rec(m='state', a=None):
    """녹음기 프로세스에 바로 묻는다(에뮬레이터의 root 만 되는 길). 새 웹뷰는 보이지 않는 웹 화면을 1분 뒤 통째로 재우므로,
    앱이 뒤에 있는 동안의 일은 웹 화면에 묻지 않고 이 길로 본다"""
    o = sh("content call --uri content://%s.rec --method %s --arg '%s'" % (PKG, m, json.dumps(a or {})))
    r = re.search(r'[{ ]r=(?=[\[{])', o); e = re.search(r'[{ ]err=(\w+)', o)
    if r: return json.JSONDecoder().raw_decode(o[r.end():])[0]
    if e: return {'err': e[1], 'raw': o[:300]}
    raise RuntimeError('녹음기가 답하지 않음: ' + o[:300])
def logged(pat):
    """앱이 남긴 기록: [(폰 시각 ms, 글)]"""
    return [(int(float(l.split()[0]) * 1000), l) for l in sh('logcat -d -v epoch -s ngpt:*').splitlines() if re.match(r'^\s*\d+\.\d+ ', l) and re.search(pat, l)]

def deaths(since=0):
    """이 앱의 프로세스가 꺼진 때와 까닭을 폰이 적어 둔 것: [(폰 시각 ms, 글)]"""
    out = []
    for l in sh('logcat -d -b events -v epoch').splitlines():
        m = re.match(r'^\s*(\d+\.\d+) .*?(am_kill|am_proc_died|am_crash|am_anr) *: (.*)$', l)
        if m and PKG in m[3] and float(m[1]) * 1000 > since: out.append((int(float(m[1]) * 1000), m[2] + ' ' + m[3].replace(PKG, '')))
    return out
def exits():
    """같은 것을 시스템이 까닭까지 적어 둔 것(안드로이드 11부터)"""
    out = []
    for b in sh('dumpsys activity exit-info %s' % PKG).split('ApplicationExitInfo #')[1:]:
        b = ' '.join(b.split()); g = lambda k: (re.search(r'\b%s=(.*?)(?= \w+=|$)' % k, b) or [None, ''])[1]
        out.append('%s pid %s %s · %s · %s · %s' % (g('timestamp'), g('pid'), g('process').replace(PKG, '') or '화면', g('reason'), g('subreason'), g('description')))
    return out
def rang(since=0):
    """알림마다 폰이 실제로 한 일: [(폰 시각 ms, 알림 번호, 진동, 소리, 약하게 한 정도, 소리 내지 않은 까닭)]. 앞의 둘은 1 이면 한 것, 뒤의 둘은 0 이면 제 세기(옛 판에는 없어 0)"""
    out = []
    for l in sh('logcat -d -b events -v epoch').splitlines():
        m = re.match(r'^\s*(\d+\.\d+) .*?notification_alert *: \[\d+\|%s\|(\d+)\|[^,]*,([\d,]+)\]' % re.escape(PKG), l)
        if m and float(m[1]) * 1000 > since and int(m[2]) >= 100: v = list(map(int, m[3].split(','))) + [0, 0]; out.append((int(float(m[1]) * 1000), int(m[2]), v[0], v[1], v[3], v[4]))
    return out
def mute():
    """폰이 알림 소리를 통째로 막아 두었는가(안드로이드 12L 에뮬레이터가 그렇다). 그러면 어느 앱의 알림도 울리지 않아 세기를 볼 수 없다"""
    return 'mDisableNotificationEffects=true' in sh('dumpsys notification') and '막은 쪽: ' + ' / '.join(x.strip()[:150] for x in sh("dumpsys statusbar | grep -A8 'mDisableRecords'").splitlines()[:9])
def strong(name, r, n, yes):
    if yes: check(name, True, r); return
    m = mute()
    if m: fact(name + ' (이 에뮬레이터에서는 볼 수 없음)', m)
    else: check(name, False, r); hush(n)
def hush(n):
    """알림이 소리도 진동도 내지 않았으면 까닭을 찾을 거리를 남긴다"""
    if n: say('소리 내지 않은 알림', [l.strip()[:200] for l in n['raw'].splitlines() if re.search(r'mIntercept|mSound|mVibrat|mImportance|mAlert|groupKey|mLight|category', l)][:16])
    say(sh("settings get global zen_mode; settings get system notification_sound; dumpsys notification | grep -i -E 'mDisableNotificationEffects|mCallState|Hints|Suppressor|mInterruptionFilter|ringer' | head -12; dumpsys audio | grep -A3 -E 'STREAM_(NOTIFICATION|RING|ALARM)'; cmd vibrator_manager list; dumpsys vibrator_manager | grep -i -E 'capab|ringer|intensity|status' | head -12"))

SOUND = []; HUSH = [0, 0]
def sound_go(): SOUND.append(subprocess.Popen([sys.executable, os.path.join(HERE, 'mic.py'), '8554'], stdout=open('/tmp/mic.log', 'a'), stderr=subprocess.STDOUT))
def sound_on(ask):
    """에뮬레이터 마이크에 1초마다 '딱' 소리를 들려준다(mic.py). 마이크가 한 번 열린 뒤에 넣어야 들어가므로 녹음을 켠 다음에 부른다. 넣지 못해도 시험은 샘플 수로 이어 간다"""
    a = time.time(); HUSH[:] = [0, 0]; sound_go(); s = until(lambda: ask()['pk'] > 0.003, 25); say('마이크에 소리 넣기:', '%.0f초 만에 들어감' % (time.time() - a) if s else '들어가지 않음 ' + open('/tmp/mic.log').read()[-300:]); return s
def sound_keep(rid):
    """에뮬레이터가 넣어 준 소리를 어느 틈에 받지 않게 되는 일이 있다. 저장된 파일의 끝 1초를 보고(앱에는 묻지 않는다) 두 번 이어서 비어 있으면 다시 넣는다(세 번까지)"""
    if not SOUND or HUSH[1] == 3: return
    b = adb('exec-out', 'f=$(ls %s/%s/*.pcm | tail -1); tail -c 32000 $f' % (REC, rid), raw=True); x = array.array('h', b[:len(b) // 2 * 2]); HUSH[0] = HUSH[0] + 1 if x and max(max(x), -min(x)) < 60 else 0
    if HUSH[0] > 1: HUSH[0] = 0; HUSH[1] += 1; SOUND.pop().kill(); say('마이크에 넣던 소리가 멎어 다시 넣음'); time.sleep(1); sound_go()
def sound_off():
    for p in SOUND: p.kill()
    SOUND.clear(); say('마이크에 소리 넣기 끝:', open('/tmp/mic.log').read()[-400:].replace('\n', ' · '))

# ---------------------------------------------------------------- 준비

def prepare(grant=True):
    global API
    adb('root'); time.sleep(3); adb('wait-for-device')
    API = int(sh('getprop ro.build.version.sdk')); say('adb', sh('id -un'))
    say('안드로이드', sh('getprop ro.build.version.release'), 'API', API, sh('getprop ro.build.fingerprint'))
    for s in ('window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'): sh('settings put global %s 0' % s)
    # 갓 켠 에뮬레이터가 느려서 '홈 화면이 응답하지 않음' 창이 앱을 가리는 일이 있다. 그런 창은 띄우지 않는다(우리 앱이 멎었는지는 끝에서 기록으로 본다)
    sh('settings put global hide_error_dialogs 1'); until(lambda: 'aunche' in top(), 60, 2); say('홈 화면', top())
    sh('svc power stayon false; settings put system screen_off_timeout 1800000; settings put secure immersive_mode_confirmations confirmed; locksettings set-disabled false')
    for a in ('app/build/outputs/apk/debug/app-debug.apk', 'rival/build/outputs/apk/debug/rival-debug.apk'):
        p = os.path.join(HERE, '..', a)
        o = adb('install', '-r', '-t', p, timeout=180); say('깔기', os.path.basename(p), o.splitlines()[-1] if o else '')
        if 'Success' not in o: raise RuntimeError('깔지 못함')
    if grant:
        sh('pm grant %s android.permission.RECORD_AUDIO' % PKG)
        if API >= 33: sh('pm grant %s android.permission.POST_NOTIFICATIONS' % PKG)
    sh('pm grant %s android.permission.RECORD_AUDIO' % RIVAL)
    # 옛 웹뷰(115 이하)는 Play 서비스의 글꼴 창고를 쥔 채 놓지 않아, 갓 켠 에뮬레이터에서 Play 서비스가 스스로 다시 켜질 때 화면 쪽 프로세스가 함께 꺼진다.
    # 녹음은 그대로 이어지지만(README) 화면에 물어볼 수 없게 되므로 글꼴 창고를 막아 둔다. 요즘 웹뷰에는 없는 일이다.
    v = re.search(r'Current WebView package[^(]*\(name, version\): \([\w.]+, (\d+)', sh('dumpsys webviewupdate')); say('웹뷰', v and v[1])
    if v and 100 <= int(v[1]) < 116: say(sh('pm disable com.google.android.gms/.fonts.provider.FontsProvider'))
    adb('reverse', 'tcp:%d' % PORT, 'tcp:%d' % PORT)
    sh('logcat -G 8M; logcat -c')
    threading.Thread(target=ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever, daemon=True).start()

# ---------------------------------------------------------------- 녹음이 이어지는가

def cpu(p):
    f = sh('cat /proc/%s/stat' % p).rsplit(') ', 1)
    if len(f) < 2: return 0.0
    v = f[1].split(); return (int(v[11]) + int(v[12])) / 100.0

def keep(minutes):
    rid = 'keep'
    th = threading.Thread(target=lambda: (time.sleep(0.7), shot('0-splash'))); th.start(); open_app(); th.join()
    i = P.js('for (var k = 0; k < 50 && !T.info; k++) await new Promise(function (r) { setTimeout(r, 100); }); return T.info;'); fact('폰 정보', json.dumps(i, ensure_ascii=False))      # 화면이 막 열린 참이라 아직 답을 받기 전일 수 있다
    shot('1-app')
    a = phone_ms(); r = start(rid); check('켜짐', 'ok' in r and r['ok']['on'] and r['ok']['cut'] == '', json.dumps(r, ensure_ascii=False)[:300]); sound_on(state)
    mark = state()['marks'][0]; t0 = mark['t']; fact('켜 달라고 한 때부터 첫 소리까지', '%.1f초' % ((t0 - a) / 1000))
    j = jobs(); check('녹음을 켜자마자 3일 뒤에 지울 일을 맡김(수업 중에 폰이 꺼지고 앱을 다시 열지 않아도)', len(j) == 1 and 'PERSISTED' in j[0] and re.search(r'Minimum latency: \+(2d23h|3d0h)', j[0]), [t.strip()[:120] for t in '\n'.join(j).splitlines() if 'latency' in t or 'JOB' in t])
    rec = pid(PKG + ':rec'); c0 = cpu(rec); m0 = phone_ms()
    # 5초마다 폰에 저장된 크기를 재서, 어느 순간에도 멈추지 않는지 본다
    log, stop = [], threading.Event()
    every = 5 if minutes <= 10 else 20
    def watch():
        while not stop.is_set():
            try: t, n = disk(rid); log.append((t, n)); sound_keep(rid)
            except Exception as e: say('재지 못함', e)
            stop.wait(every)
    th = threading.Thread(target=watch, daemon=True); th.start()
    k = minutes * 60 / 320.0
    phases = [('앱을 보고 있음', 20 * k), ('홈으로 나감', 45 * k), ('다른 앱을 씀', 45 * k), ('화면을 끔', 60 * k), ('폰이 잠듦(doze)', 75 * k), ('앱을 밀어서 닫음', 45 * k), ('앱을 다시 엶', 25 * k)]
    beats = []; old = P.cur
    for name, sec in phases:
        a, na = disk(rid)
        if name.startswith('홈'):
            # 여기부터 잠든 폰까지는 화면에 말을 걸지 않는다. 인터넷도 쓰지 않는 조용한 화면의 시계가 얼마나 드물어지는지 본다
            try: P.js('T.still = true; T.quiet = Date.now() + %d; return 1;' % (sum(x[1] for x in phases[1:5]) * 1000 + 8000))
            except TimeoutError as e: say(e, '맨 위', top(), deaths())
            home()
        elif name.startswith('다른'): sh('am start -W -n %s/.RivalActivity --es src none' % RIVAL)
        elif name.startswith('화면을 끔'):
            shot('2-other-app'); sh('cmd statusbar expand-notifications'); time.sleep(2); shot('3-shade'); sh('cmd statusbar collapse')
            key('KEYCODE_SLEEP'); time.sleep(2); say('화면', sh('dumpsys power | grep -m1 mWakefulness='))
        elif name.startswith('폰이'):
            sh('dumpsys battery unplug'); say(sh('dumpsys deviceidle force-idle')); time.sleep(1); say('deviceidle', sh('dumpsys deviceidle get deep'), '화면', sh('dumpsys power | grep -m1 mWakefulness='))
        elif name.startswith('앱을 밀어서'):
            key('KEYCODE_WAKEUP'); time.sleep(3); shot('4-lock'); sh('dumpsys deviceidle unforce; dumpsys battery reset; wm dismiss-keyguard'); time.sleep(2)
            back = phone_ms(); front(); r = P.js('return {now: Date.now(), life: T.life, beat: [%s], ev: T.ev.slice(-12).map(function (e) { return [e.t, e.ev, e.on, e.cut, e.total, e.hidden]; })};' % ', '.join('T.beat(%d, %d)' % (x, y) for n, x, y in beats), 150)
            for (n, x, y), v in zip(beats, r['beat']): fact('웹 화면의 시계: ' + n, json.dumps(v))
            fact('웹 화면이 재워지고 깨어난 때(홈으로 나간 때부터 초)', json.dumps([[k, round((t - beats[1][1]) / 1000, 1)] for k, t in r['life']])); fact('돌아와서 웹 화면이 답하기까지', '%.1f초' % ((phone_ms() - back) / 1000)); fact('웹 화면이 받은 소식', json.dumps(r['ev'])); home()
            o = sh('am stack list'); m = re.search(r'taskId=(\d+): %s/' % re.escape(PKG), o)
            check('돌아왔을 때 보던 화면이 그대로 있음(다시 열리지 않음)', P.cur == old, '%s → %s, 꺼진 기록 %s' % (old, P.cur, deaths()))
            check('최근 앱 목록에 있음', m, ''); say(sh('am stack remove %s' % (m[1] if m else '0'))); time.sleep(2)
            check('밀어서 닫음: 화면이 사라짐', 'MainActivity' not in sh('dumpsys activity activities | grep %s' % PKG), 'pid 화면=%s 녹음기=%s' % (pid(PKG), pid(PKG + ':rec')))
        elif name.startswith('앱을 다시'):
            open_app(); s = state()
            check('다시 열면 같은 녹음에 붙음', s['on'] and s['rid'] == rid and s['cut'] == '' and len([x for x in s['marks'] if x['k'] != 'sync']) == 1, json.dumps({x: s[x] for x in ('on', 'rid', 'cut', 'total')}))
        time.sleep(max(0, sec - (phone_ms() - a) / 1000.0))
        b, nb = disk(rid)
        real, wall = (nb - na) / 16000.0, (b - a) / 1000.0
        check('이어짐: ' + name, abs(real - wall) < 1.5, '%.1f초 동안 %.1f초 저장(차이 %+.2f초)' % (wall, real, real - wall))
        beats.append((name, a, b))
        if name.startswith('폰이'):
            say('녹음 중 깨어 있음 표시', sh('dumpsys power | grep ngpt:rec | head -2'))
    stop.set(); th.join(30)
    # 재는 순간마다 '켠 때부터 흐른 시간'과 견준다
    dev = [(n / 16.0) - (t - t0) for t, n in log if t > t0 + 3000]
    step = [log[j + 1][1] - log[j][1] for j in range(len(log) - 1)]
    check('한 순간도 멈추지 않음', dev and min(dev) > -1500 and max(dev) < 1000 and min(step) > 0, '%d번 잼, 켠 때부터의 시간과의 차이 %.0f~%.0f ms, 한 번에 늘어난 샘플 %d~%d' % (len(log), min(dev), max(dev), min(step), max(step)))
    p2 = pid(PKG + ':rec'); m1 = phone_ms()
    check('녹음기 프로세스가 한 번도 바뀌지 않음', p2 == rec, '%s → %s' % (rec, p2))
    if p2 == rec: fact('녹음기가 쓴 CPU', '%.0f초 동안 %.1f초(%.1f%%)' % ((m1 - m0) / 1000, cpu(rec) - c0, (cpu(rec) - c0) * 100000 / (m1 - m0)))
    s = ok('stop', {'rid': rid}); t, n = disk(rid); sound_off()
    check('끄기', not s['on'] and s['end'] == 'user' and s['total'] == n, 'total=%d 파일=%d (%.1f초)' % (s['total'], n, n / 16000))
    check('표시', [x['k'] for x in s['marks'] if x['k'] != 'sync'] == ['start'], json.dumps(s['marks']))
    fact('시각 맞춤(sync) 표시와 샘플 시계의 차이', json.dumps([round(x['t'] - t0 - x['o'] / 16) for x in s['marks']]) + ' ms')
    whole(rid, s)
    packs(rid, s)
    part('소리를 줄이다가 앱이 꺼짐', leftover, rid, s)
    part('마이크를 꽂고 뺌', plug)
    part('3일이 지난 녹음', tidy)

def leftover(rid, s):
    """소리를 줄이는 도중에 화면 쪽이 꺼지면 줄이던 파일이 남는다. 회원의 소리이므로 앱을 다시 켤 때 지운다"""
    d = '/data/data/%s/cache' % PKG; P.js('T.call("pack", %s); return 1;' % json.dumps({'rid': rid, 'off': 0, 'len': min(9600000, s['total'])}))
    o = sh('for i in $(seq 300); do ls %s | grep -q ^pack && break; sleep 0.02; done; kill -9 $(pidof %s); ls -l %s | grep pack' % (d, PKG, d)); time.sleep(1); open_app(); b = until(lambda: 'pack' not in sh('ls ' + d), 10); check('줄이다 만 소리는 앱을 다시 켜면 지움', 'pack' in o and b, '%s → %s' % (' '.join(o.split()), sh('ls ' + d).split()))
def jobs():
    """폰에 맡겨 둔 지우는 일(Tidy)"""
    return [b for b in re.split(r'\n(?= *JOB )', sh('dumpsys jobscheduler %s' % PKG)) if 'kr.nationalgym.pt.Tidy' in b and b.lstrip().startswith('JOB')]
def tidy():
    """3일이 지난 녹음은 앱을 열지 않아도 폰이 지운다. 하나를 3일에서 90초 모자란 때의 것으로 고쳐 두고, 앱을 모두 끈 채 기다린다"""
    # 안드로이드 17은 때가 된 일을 세 개 모일 때까지, 길면 31분 미뤘다가 함께 부른다(그대로 두고 기다려 보니 28분 늦게 불렀다). 시험에서는 모으지 않고 바로 부르게 한다
    if API >= 37: sh('cmd device_config put jobscheduler min_ready_cpu_only_jobs_count 1; cmd device_config put jobscheduler max_cpu_only_job_batch_delay_ms 0')
    for r in ('old3', 'new3'): x = start(r); time.sleep(2.5); ok('stop', {'rid': r})
    job = jobs; own = lambda: sh('ls ' + REC).split(); j0 = job(); check('녹음이 끝나면 지울 일을 맡김(하나, 폰을 껐다 켜도 남음)', len(j0) == 1 and 'PERSISTED' in j0[0], (j0 or [sh('dumpsys jobscheduler %s | head -30' % PKG)])[0][:700])
    home(); f = REC + '/old3/log'; back = 3 * 86400000 - 90000; l = [re.sub(r'(?<= )(1[78]\d{11})(?= )', lambda m: str(int(m[1]) - back), x) for x in sh('cat ' + f).splitlines()]; say(l)
    for n in (PKG, PKG + ':rec'): sh('kill -9 $(pidof %s)' % n)
    sh("printf '%%s\\n' %s > %s" % (' '.join("'%s'" % x for x in l), f)); sh('logcat -c -b main; logcat -c -b events'); x = rec('list'); a = time.time(); had = own(); check('아직 3일이 되지 않았으면 그대로 둠', {'new3', 'old3'} <= {i['rid'] for i in x} and {'new3', 'old3'} <= set(had), [[i['rid'], i['startAt']] for i in x])
    sh('kill -9 $(pidof %s:rec)' % PKG); time.sleep(1); say('프로세스', [pid(PKG), pid(PKG + ':rec')], [t.strip()[:120] for t in '\n'.join(job()).splitlines() if re.search(r'Minimum latency|Earliest|run time|Enqueue', t)]); bad = []; most = []
    def look(): most.append(notes()); 'RecService' in sh('dumpsys activity services %s' % PKG) and bad.append('RecService'); return 'old3' not in own()
    g = until(look, 360 if API >= 37 else 240, 2); d = time.time() - a; time.sleep(2); j = job(); w = [t.split('am_proc_start: ')[-1] for t in sh('logcat -d -b events -s am_proc_start').splitlines() if PKG + ':rec' in t]      # 녹음기 프로세스를 폰이 무엇 때문에 켰는가
    check('3일이 지나면 앱을 열지 않아도 그 녹음만 지움', g and set(own()) == set(had) - {'old3'} and any('Tidy' in t for t in w), '맡기고 %.0f초 뒤(90초가 남아 있었다), %s → %s, 폰이 켠 까닭 %s' % (d, had, own(), w)); check('그러는 동안 알림도 앞면 서비스도 화면도 없음', not any(most) and not bad and pid(PKG) == '', [most[-1:], bad, pid(PKG)]); check('남은 녹음을 지울 일을 다시 맡김', len(j) == 1, [t.strip()[:120] for t in '\n'.join(j).splitlines() if 'latency' in t or 'Earliest' in t])
    open_app(); ok('drop', {'rid': 'new3'}); ok('drop', {'rid': 'keep'}); check('지울 것이 없으면 맡긴 일도 거둠', not job(), len(job()))

# ---------------------------------------------------------------- 마이크를 꽂고 뺌

class Jack:
    """마이크 달린 이어폰을 꽂고 빼는 단자. 에뮬레이터에는 그런 단자가 없어, 안드로이드에 들어 있는 uinput 명령으로 하나 만든다(root).
    그다음은 진짜 폰과 같다: 시스템이 알아차려 소리 장치에 잇고 앱에 알린다. 만든 단자는 이 명령이 끝날 때 없어진다"""
    p = None
    def tell(self, d): self.p.stdin.write((json.dumps(dict({'id': 1}, **d)) + '\n').encode()); self.p.stdin.flush()
    def open(self):
        if not self.p:
            self.p = subprocess.Popen(['adb', 'shell', 'uinput', '-'], stdin=subprocess.PIPE, stdout=open(os.path.join(OUT, 'uinput.txt'), 'wb'), stderr=subprocess.STDOUT)
            self.tell({'command': 'register', 'name': 'Test Jack', 'vid': 1, 'pid': 1, 'bus': 'usb', 'configuration': [{'type': 100, 'data': [5]}, {'type': 109, 'data': [2, 4]}]}); time.sleep(3)          # 스위치(EV_SW) 두 개: 이어폰(2) · 마이크(4)
    def __call__(self, on): self.open(); self.tell({'command': 'inject', 'events': [5, 2, on, 5, 4, on, 0, 0, 0]}); time.sleep(0.2)
    def close(self):
        if self.p: self.p.stdin.close(); self.p.wait(20)
jack = Jack()
def declare(module):
    """에뮬레이터의 소리 장치 목록에는 유선 마이크가 없다. 목록 파일의 module 에 하나 적은 것을 덮어씌우고(root) 소리 서버를 꺼서 다시 읽게 한다"""
    sh('for i in 1 2 3; do umount /vendor/etc/r_submix_audio_policy_configuration.xml /vendor/etc/primary_audio_policy_configuration.xml; done 2>/dev/null')
    f = sh("grep -rl 'module name=\"%s\"' /vendor/etc /odm/etc 2>/dev/null | head -1" % module); x = sh('cat ' + f) if f else ''
    y = x.replace('</devicePorts>', '<devicePort tagName="Plug Mic" type="AUDIO_DEVICE_IN_WIRED_HEADSET" role="source"/></devicePorts>', 1); y = re.sub(r'(<route type="mix" sink="(?:primary|r_submix) input"\s*sources=")', r'\1Plug Mic,', y, count=1)
    if y.count('Plug Mic') == 2:
        p = os.path.join(OUT, 'plug.xml'); open(p, 'w').write(y); adb('push', p, '/data/local/tmp/plug.xml'); say(f, sh('chmod 644 /data/local/tmp/plug.xml; chcon u:object_r:vendor_configs_file:s0 /data/local/tmp/plug.xml; mount -o bind /data/local/tmp/plug.xml %s; grep -c Plug %s' % (f, f)))
    else: say('소리 장치 목록을 고치지 못함', module, f, len(x))
    p = pid('audioserver'); sh('kill -9 ' + p); q = until(lambda: (lambda x: x if x not in ('', p) else None)(pid('audioserver')), 15)
    return y.count('Plug Mic') == 2, bool(until(lambda: 'Plug Mic' in sh('dumpsys media.audio_policy'), 10)), p, q
def plug():
    """유선 마이크를 꽂으면 그것으로, 빼면 폰 마이크로 바꾸어 이어 가는가. 꽂혀 있지만 폰이 열지 못하는 마이크에 붙들리지 않는가.
    그 준비로 소리 서버를 껐다 켜는데, 진짜 폰에서도 가끔 있는 일이라 녹음을 켜 둔 채로 해서 스스로 이어지는지도 본다"""
    rid = 'plug'; r = start(rid); check('켜짐(마이크 꽂기 시험)', 'ok' in r and r['ok']['on'], r.get('err', '')); time.sleep(4)
    off = lambda s: s['marks'][-1]['t'] + (s['total'] - s['marks'][-1]['o']) / 16 - s['now']                      # 마지막 표시부터 센 시각과 지금의 차이(ms)
    lost = lambda s0, s: (s['now'] - s0['now'] - (s['total'] - s0['total']) / 16) / 1000                           # 두 때 사이에 들어오지 않은 소리(초). 1초가 안 되는 빈틈은 표시에 나오지 않아 시계로 잰다
    def moved(name, ext, s0, a):
        """s0 뒤 a 때 한 일로 표시가 늘며 ext 인 마이크로 옮겨 가고, 그 뒤로도 시각이 맞는가"""
        n = len(s0['marks'])
        s = until(lambda: (lambda x: x if x['cut'] == '' and x['ext'] == ext and len(x['marks']) > n else None)(rec()), 15, 0.1); d = 0
        if s: d = (s['marks'][-1]['t'] - a) / 1000; time.sleep(3)
        s = rec(); return check(name, s['on'] and s['cut'] == '' and len(s['marks']) > n and s['label'] == ('유선 마이크' if ext else '폰 내장 마이크') and lost(s0, s) < 3 and abs(off(s)) < 1500, '%.1f초 만에 %s, 빠진 시간 %.2f초, 3초 뒤 시각 차이 %.0fms, 켠 길 %s' % (d, s['label'], lost(s0, s), off(s), [l.split(': ', 1)[-1] for t, l in logged(' mic ') if t > a][:4]))
    def now(): return rec(), phone_ms()
    for module in ('r_submix', 'primary'):                          # 앞의 것은 열리는 마이크(빈 소리), 뒤의 것은 폰이 열지 못하는 마이크가 된다
        s0 = rec(); a = phone_ms(); wrote, seen, p, q = declare(module); s = until(lambda: (lambda x: x if x['cut'] == '' and x['now'] - a > 5000 and abs(off(x)) < 1500 else None)(rec()), 40, 0.5)
        check('소리 서버가 꺼졌다 켜져도 스스로 이어짐', s and s['on'] and s['rid'] == rid and q and s['total'] > s0['total'] > 16000, '소리 서버 %s → %s, 빠진 시간 %.2f초, 표시 %d개' % (p, q, lost(s0, s), len(s['marks'])) if s else json.dumps(rec(), ensure_ascii=False)[:300])
        if wrote: jack.open()
        w = now(); m = wrote and (jack(1), until(lambda: [x for x in ok('mics') if x['id'] == 'wired'], 12))[1]
        if not m:
            fact('마이크를 꽂고 뺌', '이 에뮬레이터에서는 흉내 내지 못함(%s, 목록 파일을 고침 %s, 소리 서버가 그것을 읽음 %s) · %s' % (module, wrote, seen, open(os.path.join(OUT, 'uinput.txt')).read()[-300:] if jack.p else ''))
            say(sh("getevent -lp 2>/dev/null | grep -B8 -A3 SW_ | tr -s ' ' | head -40; logcat -d | grep -iE 'uinput|Test Jack|AudioJack|WiredAccessory|WIRED_HEADSET|Plug Mic|InputsForDevice|AudioDeviceInventory' | tail -30; dumpsys media.audio_policy | grep -i -B2 -A4 'plug mic' | head -30")); jack.p and jack(0); continue
        if module == 'r_submix':
            moved('유선 마이크를 꽂으면 그것으로 바꾸어 이어 감', True, *w)
            w = now(); start(rid, mic='phone'); moved('꽂은 채로 폰 마이크를 고르면 폰 마이크로', False, *w)
            w = now(); start(rid); moved('다시 폰이 정하게 하면 꽂은 마이크로', True, *w)
            w = now(); jack(0); moved('빼면 폰 마이크로 이어 감', False, *w)
        else:
            moved('폰이 열지 못하는 마이크를 꽂으면 폰 마이크로 이어 감', False, *w); check('그런 마이크는 목록에서도 고른 것으로 보이지 않음', [x['id'] for x in ok('mics') if x['cur']] == ['phone'], ok('mics'))
            jack(0); time.sleep(4); s = rec(); check('그 마이크를 빼도 이어짐', s['on'] and s['cut'] == '' and not s['ext'] and abs(off(s)) < 1500, '%s, 표시 %d개, 시각 차이 %.0fms' % (s['label'], len(s['marks']), off(s)))
    s = ok('stop', {'rid': rid}); t, n = disk(rid); check('꽂고 뺀 녹음이 모두 남음', s['total'] == n and s['end'] == 'user', 'total=%d 파일=%d 표시 %s' % (s['total'], n, [x['k'] for x in s['marks']])); ok('drop', {'rid': rid}); jack.close()

def whole(rid, s):
    a, n, t = b'', 0, time.time()
    while n < s['total']: k = min(9600000, s['total'] - n); n += P.js('return await T.ship(%s, %d, %d, "whole");' % (json.dumps(rid), n, k), 300); a += P.blobs.pop('whole')          # 10분씩
    t = time.time() - t; b = files(rid)
    check('read 가 저장된 것과 한 바이트도 다르지 않음', a == b and n == s['total'], '%d 바이트, 읽어서 보내는 데 %.1f초' % (len(a), t))
    listen(a)

def listen(b):
    """컴퓨터가 들려준 소리(1초마다 '딱')가 제 간격으로 들어왔는지. 소리가 없으면 그렇다고 적는다"""
    x = array.array('h', b); pk = max(max(x), -min(x)) if x else 0
    if pk < 300: fact('마이크 소리', '에뮬레이터 마이크가 빈 소리만 줌(가장 큰 값 %d). 이어짐은 샘플 수로만 확인함' % pk); return
    w = 80; at = []; last = -99999; th = pk * 0.35; loud = []
    for i in range(0, len(x) - w, w):
        c = x[i:i + w]; m = max(max(c), -min(c))
        if m > 60: loud.append(i)
        if m > th:
            if i - last > 8000: at.append(i)
            last = i
    d = [at[j + 1] - at[j] for j in range(len(at) - 1)]; good = [v for v in d if abs(v - 16000) <= 480]
    hole = [(round(loud[j] / 16000, 1), round((loud[j + 1] - loud[j]) / 16000, 2)) for j in range(len(loud) - 1) if loud[j + 1] - loud[j] > 1600]
    fact('마이크 소리', '%.0f초 녹음에 진짜 소리(가장 큰 값 %d)가 %.1f초부터 %.1f초까지 들어옴. 1초마다 들려준 딱 소리 %d번(평균 %.4f초마다), 간격이 1초±0.03초인 것 %d/%d, 벗어난 간격(초) %s · 0.1초 넘게 빈 곳(자리, 길이 초) %s' % (len(x) / 16000, pk, loud[0] / 16000, loud[-1] / 16000, len(at), (at[-1] - at[0]) / 16000 / max(1, len(at) - 1) if at else 0, len(good), len(d), [round(v / 16000, 2) for v in d if abs(v - 16000) > 480][:20], hole[:20]))

def ticks(f):
    """토막마다 적힌 시각이 고른가"""
    d = [int(x.split(',')[0]) for x in subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'packet=duration', '-of', 'csv=p=0', f], stdout=subprocess.PIPE).stdout.decode().split() if x.split(',')[0].isdigit()]
    return '토막 %d개, 길이가 1024 가 아닌 것 %d개' % (len(d), sum(1 for x in d if x != 1024))

def edges(rid, total):
    """크기 0.1 의 소리를 줄였다 풀어, 앞에 붙은 빈 소리와 뒤에서 잘린 것이 얼마인지 샘플로 잰다"""
    bad = []
    for n in (4000, 16000, 16384, 30001, total):
        r = P.js('return await T.pack(%s, %d, %d, "e");' % (json.dumps(rid), total - n, n), 60); f = os.path.join(OUT, 'e.m4a'); open(f, 'wb').write(P.blobs.pop('e'))
        x = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 's16le', '-ac', '1', '-ar', '16000', '-'], stdout=subprocess.PIPE).stdout; x = struct.unpack('<%dh' % (len(x) // 2), x); on = [i for i, v in enumerate(x) if abs(v) > 1638]
        a, z = (on[0], on[-1]) if on else (0, 0); fact('줄인 파일의 앞뒤(%d 샘플)' % n, 'ffmpeg: 앞 빈 소리 %d, 소리 %d, 뒤 %d · 웹뷰: 앞 %d, 소리 %d, 뒤 %d · %s' % (a, z - a + 1, len(x) - 1 - z, r['a'], r['z'] - r['a'] + 1, r['back'] - 1 - r['z'], ticks(f)))
        if z - a + 1 < n - 64 or r['z'] - r['a'] + 1 < n - 64: bad.append(n)
    check('줄인 파일에 앞뒤가 잘리지 않고 다 들어감', not bad, '모자란 길이: %s' % bad)

def packs(rid, s):
    for sec in (1, 60, min(600, s['total'] // 16000)):
        n = sec * 16000; r = P.js('return await T.pack(%s, %d, %d, "p%d");' % (json.dumps(rid), max(0, s['total'] - n), n, sec), 180); f = os.path.join(OUT, 'p%d.m4a' % sec); os.makedirs(OUT, exist_ok=True); open(f, 'wb').write(P.blobs.pop('p%d' % sec))
        o = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 's16le', '-ac', '1', '-ar', '16000', '-'], stdout=subprocess.PIPE, stderr=subprocess.PIPE); back = len(o.stdout) // 2
        probe = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_name,profile,sample_rate,channels,bit_rate,start_time,duration', '-of', 'compact', f], stdout=subprocess.PIPE).stdout.decode().strip() + ' · ' + ticks(f)
        check('pack %d초' % sec, r['len'] == n and abs(back - n) <= 3200 and abs(r['back'] - n) <= 3200, '%d바이트(%.0fkbps) %dms 걸림 · 넣은 %d, ffmpeg 로 푼 것 %d(%+.0fms), 웹뷰가 푼 것 %d(%+.0fms) · %s' % (r['bytes'], r['bytes'] * 8 / 1000 / sec, r['ms'], n, back, (back - n) / 16, r['back'], (r['back'] - n) / 16, probe))

# ---------------------------------------------------------------- 끊김과 이어짐

def cutcase(name, why, make, undo, hold, alert_text, slow=6):
    """앱이 뒤에 있는 동안 make 로 끊고 hold 초 뒤 undo 로 푼다. 때는 모두 폰의 시계로 잰다. slow 초 안에 이어져야 한다"""
    s0 = rec(); a = phone_ms(); make()
    s = until(lambda: (lambda x: x if x['cut'] else None)(rec()), 15, 0.2)
    if not check(name + ': 끊김을 안다', s and s['cut'] == why and s['on'], '까닭 %s, 소리는 %.1f초 만에 끊김' % (s and s['cut'], ((s or {}).get('cutAt', a) - a) / 1000)):
        undo(); time.sleep(3); return
    n = until(alerts, 12); at = [t for t, l in logged('alert cut 1 ') if t > a]
    check(name + ': 알림', n and at and n[0]['title'] == '녹음이 멈췄습니다' and n[0]['text'] == alert_text, '끊긴 때부터 %.1f초 뒤 %s' % (((at or [0])[-1] - s['cutAt']) / 1000, [(x['title'], x['text']) for x in n or []]))
    r = rang(a)
    if why == 'call': fact(name + ': 통화하는 동안의 알림에 폰이 한 일(때, 번호, 진동, 소리, 약하게, 까닭)', r)
    else: strong(name + ': 제 세기로 진동과 소리', r, n[0], r and r[0][2] and r[0][3] and not r[0][4])
    on = notes('rec'); check(name + ': 늘 떠 있는 표시', on and on[0]['title'] == '녹음 멈춤', [x['title'] for x in on])
    time.sleep(max(0, hold - (phone_ms() - a) / 1000)); m = rec(); c = phone_ms(); u = undo(); c = u if isinstance(u, int) else c   # undo 가 때를 주면 그때부터 잰다
    s2 = until(lambda: (lambda x: x if x['cut'] == '' and len(x['marks']) > len(s0['marks']) else None)(rec()), 30, 0.2)
    if not check(name + ': 저절로 이어짐', s2 and s2['on'], '푼 때부터 %.1f초 만에' % (((s2 or {'marks': [{'t': c}]})['marks'][-1]['t'] - c) / 1000)): return
    k = s2['marks'][-1]; prev = s2['marks'][-2]; gap = k['t'] - (prev['t'] + (k['o'] - prev['o']) / 16)
    check(name + ': 표시(marks)', k['k'] == 'back' and abs(k['t'] - c) < slow * 1000 and k['o'] == m['total'], '%d번째 샘플부터, 빠진 시간 %.1f초(끊은 때부터 푼 때까지 %.1f초)' % (k['o'], gap / 1000, (c - a) / 1000))
    time.sleep(3); s3 = rec()
    check(name + ': 이어진 뒤에도 시각이 맞음', abs((k['t'] + (s3['total'] - k['o']) / 16) - s3['now']) < 1500 and s3['total'] > k['o'], '차이 %.0fms' % (k['t'] + (s3['total'] - k['o']) / 16 - s3['now']))
    check(name + ': 알림을 거둠', not alerts() and notes('rec')[0]['title'] == 'PT 수업 녹음 중', [x['title'] for x in notes()])
    return s2

RIV = lambda how: sh('am start -n %s/.RivalActivity --es src %s' % (RIVAL, how))

def cut():
    open_app(); rid = 'cut'
    r = start(rid); check('켜짐', 'ok' in r and r['ok']['on'], json.dumps(r, ensure_ascii=False)[:200]); time.sleep(3); home(); time.sleep(2)
    part('전화', cut_call)
    part('다른 녹음 앱', cut_rival)
    part('마이크 사용 끄기', cut_privacy)
    part('저장 공간', cut_disk)
    part('끄기', cut_end, rid)
    part('누르자마자 잠금', cut_locked)
    part('시각 알림', cut_clock)
    part('화면 쪽이 꺼짐', cut_page)
    part('녹음기가 꺼짐', cut_kill)
    part('앱을 보고 있을 때 녹음기가 꺼짐', cut_seen)
    part('작업 관리자에서 끄기', cut_stopapp)
    part('시험용 소리', synth)

def cut_call():
    """울리는 동안은 이어지고, 받으면 끊기고, 끝나면 이어진다"""
    emu('gsm', 'call', '01000000000'); time.sleep(5); s = rec(); check('전화가 울리는 동안은 이어짐', s['cut'] == '', sh('dumpsys audio | grep -i -m3 " mode"').replace('\n', ' / ')[:200])
    shot('5-call')
    mode = lambda: (re.findall(r'Actual mode = (\w+)', sh('dumpsys audio')) or [''])[0]
    def bye():
        """끊으라고 한 뒤에도 흉내 폰은 한동안 통화 중이다(2~7초). 이어지는 데 걸린 시간은 폰이 통화를 다 정리한 때부터 잰다"""
        a = phone_ms(); emu('gsm', 'cancel', '01000000000')
        if not mode(): return a
        until(lambda: 'IN_CALL' not in mode(), 15, 0.1); c = phone_ms(); fact('통화: 폰이 통화를 정리하는 데 걸린 시간', '%.1f초' % ((c - a) / 1000)); return c
    cutcase('통화', 'call', lambda: emu('gsm', 'accept', '01000000000'), bye, 25, '통화가 끝나면 이어서 녹음합니다. 이어지지 않으면 앱을 여세요.')
    time.sleep(2); home()

def cut_rival():
    """보통 녹음 앱에는 지지 않고, 동영상 찍기(CAMCORDER)에는 진다. 우리 앱을 열면 되찾는다"""
    n0 = len(rec()['marks']); a = phone_ms(); RIV('mic'); time.sleep(8); s = rec(); d = '저쪽 기록: %s' % sh('logcat -d -s rival:I').splitlines()[-1:]
    check('보통 녹음 앱이 켜져도 이쪽은 이어짐', s['cut'] == '' and len(s['marks']) == n0, d)
    RIV('off'); until(lambda: rec()['cut'] == '', 10); time.sleep(2); home(); a = phone_ms()
    cutcase('동영상 찍는 앱', 'busy', lambda: RIV('cam'), lambda: RIV('off'), 72, '다른 앱이 마이크를 쓰고 있습니다. 그 앱을 닫거나 이 앱을 여세요.')
    at = [t for t, l in logged('alert cut [12] ') if t > a]; r = rang(a)
    check('1분 뒤 한 번 더 알림', len(at) == 2 and 60000 < at[1] - at[0] < 65000, '앞의 알림에서 %.1f초 뒤' % ((at[-1] - at[0]) / 1000 if at else 0))
    strong('두 번째 알림도 제 세기로 진동과 소리', r, None, len(r) == 2 and r[1][2] and r[1][3] and not r[1][4])
    home(); a = phone_ms(); sh('cmd notification set_dnd priority'); dnd = sh('settings get global zen_mode') == '1'; RIV('cam-stay'); s = until(lambda: (lambda x: x if x['cut'] == 'busy' else None)(rec()), 10); time.sleep(4); n = alerts(); t = phone_ms(); front(); s2 = until(lambda: (lambda x: x if x['cut'] == '' else None)(rec()), 10, 0.2)
    check('다른 앱이 뒤에서 계속 쥐고 있어도 이 앱을 열면 되찾음', s and s2, '알림 %s, 연 뒤 %.1f초 만에, 저쪽 기록 %s' % ([x['title'] for x in n], (((s2 or {'marks': [{'t': t}]})['marks'][-1]['t']) - t) / 1000, sh('logcat -d -s rival:I').splitlines()[-2:])); r = rang(a)
    if dnd: strong('방해 금지(알람은 허용)에서도 끊김을 진동과 소리로 알림', r, n and n[0], r and r[0][2] and r[0][3] and not r[0][4]); sh('cmd notification set_dnd off')
    else: say('이 판은 명령으로 방해 금지를 켤 수 없음')
    RIV('off'); time.sleep(1); home(); time.sleep(2)

def cut_privacy():
    if API < 31: return
    cutcase('마이크 사용 끄기(빠른 설정)', 'perm', lambda: sh('cmd sensor_privacy enable 0 microphone'), lambda: sh('cmd sensor_privacy disable 0 microphone'), 10, '앱을 열고 녹음 표시를 확인하세요.')

def cut_disk():
    """폰의 저장 공간을 정말로 채웠다가(20MB 만 남김) 비운다"""
    room = lambda: int(sh('df -k /data | tail -1').split()[3]) // 1024
    def fill(): a = room(); sh('fallocate -l %dM /data/local/tmp/fill' % (a - 20)); say('폰에 남은 공간 %dMB → %dMB' % (a, room()))
    try: cutcase('저장 공간', 'disk', fill, lambda: sh('rm -f /data/local/tmp/fill'), 12, '폰의 저장 공간이 모자랍니다. 사진이나 동영상을 지우면 이어집니다.', 16)
    finally: sh('rm -f /data/local/tmp/fill')

def cut_end(rid):
    front(); time.sleep(2); s0 = rec(); a = phone_ms(); start(rid); time.sleep(1); same0 = len(rec()['marks']) == len(s0['marks']); r = start(rid, again=True); s = until(lambda: (lambda x: x if x['cut'] == '' and len(x['marks']) > len(s0['marks']) else None)(rec()), 10, 0.1); time.sleep(2); s1 = rec(); k = s1['marks'][-1]
    check('이어지고 있을 때 다시 켜면 그대로, again 이면 마이크를 새로 엶', same0 and s and k['k'] == 'back' and s1['cut'] == '' and abs(k['t'] + (s1['total'] - k['o']) / 16 - s1['now']) < 1500, '빠진 시간 %.2f초, 켠 길 %s' % ((s1['now'] - s0['now'] - (s1['total'] - s0['total']) / 16) / 1000, [l.split(': ', 1)[-1] for t, l in logged(' mic ') if t > a]))
    w = state(); r = rec(); same = lambda x: [x['on'], x['rid'], x['cut'], [[m['k'], m['o'], m['t']] for m in x['marks']]]
    check('앱을 열면 웹 화면이 아는 것과 녹음기의 것이 같음', same(w) == same(r), json.dumps(same(w)))
    s = ok('stop', {'rid': rid}); check('끊김을 겪은 녹음의 표시', [m['k'] for m in s['marks'] if m['k'] != 'sync'][:1] == ['start'] and s['total'] == disk(rid)[1], json.dumps([[m['k'], m['o']] for m in s['marks']]))
    time.sleep(1); check('끄면 표시도 사라짐', not notes(), [x['title'] for x in notes()])
    whole(rid, s); home()

def cut_locked():
    """수업 시작을 누르자마자 폰을 잠금. 웹 앱처럼, 켜기 전에 잠깐 무엇을 기다리고 거절되면 화면이 다시 보일 때 스스로 켠다"""
    want = [('녹음이 켜지지 않았습니다', '앱을 여세요. 열면 녹음을 시작합니다.')]; have = lambda: [(x['title'], x['text']) for x in alerts()]; front(); time.sleep(2); n = phone_ms(); arg = {'rid': 'hidden', 'startAt': n, 'endAt': n + 3000000, 'until': n + 3600000, 'mic': ''}
    P.js('T.late = []; (async function () { await new Promise(function (r) { setTimeout(r, 4000); }); for (;;) { var r = await T.start(%s); T.late.push(r.err || "ok"); if (r.err !== "back") return; await new Promise(function (r) { var t = setInterval(function () { if (!document.hidden) { clearInterval(t); r(); } }, 300); }); } })(); return 1;' % json.dumps(arg)); lock()
    a = until(have, 10); r = rec(); check('누르자마자 잠그면 켜지지 않고 알림', a == want and not r['on'] and not notes('rec'), '%s on=%s' % (a, r['on'])); r = rec('start', arg); time.sleep(1); check('녹음기도 화면에 없으면 켜지 않고, 알림은 하나', r.get('err') == 'back' and have() == want, [r.get('err'), have()])
    unlock(); s = until(lambda: (lambda x: x if x['on'] and x['rid'] == 'hidden' else None)(rec()), 15); time.sleep(1); check('앱이 다시 보이면 웹 화면이 켜고 알림은 거둠', s and not have() and P.js('return T.late;') == ['back', 'ok'], [P.js('return T.late;'), have()])
    ok('stop', {'rid': 'hidden'}); ok('drop', {'rid': 'hidden'}); home()

def cut_clock():
    """끝날 시각 · 소리 없음 60초(이어지면 1분 뒤와 3분 뒤에 다시. AlertsTest) · 스스로 끄기"""
    front(); time.sleep(3)
    r = start('clock', mic='test:0', end=30, until=85); check('시험용 빈 소리로 켜짐', 'ok' in r, r.get('err', '')); t0 = r['ok']['marks'][0]['t']; e0 = r['ok']['endAt']; home()
    when = lambda k: ([t for t, l in logged('alert %s ' % k) if t > t0] or [0])[-1]
    n = until(lambda: [x for x in alerts() if x['title'] == '수업 시간이 끝났습니다'], 45); check('끝날 시각 알림', n and n[0]['text'] == '앱을 열어 수업을 종료하세요. 녹음은 아직 켜져 있습니다.', '정한 때보다 %+.1f초' % ((when('end') - e0) / 1000))
    n = until(lambda: [x for x in alerts() if x['title'] == '소리가 들어오지 않습니다'], 45); check('소리 없음 알림(60초)', n and n[0]['text'] == '마이크 전원과 연결을 확인하세요.', '켠 지 %.1f초' % ((when('dead') - t0) / 1000)); sh('cmd statusbar expand-notifications'); time.sleep(2); shot('6-alerts'); sh('cmd statusbar collapse')
    n = until(lambda: [x for x in alerts() if x['title'] == '녹음을 껐습니다'], 45); s = rec(); check('스스로 끄고 알림', n and s['end'] == 'until' and not s['on'], 'total=%.1f초, 정한 때보다 %+.1f초' % (s['total'] / 16000, (when('until') - s['until']) / 1000))
    time.sleep(1); check('끈 뒤에는 녹음 서비스도 표시도 없음', 'RecService' not in sh('dumpsys activity services %s' % PKG) and not notes('rec'), '')
    front(); time.sleep(2); check('앱을 열면 알림을 거둠', not alerts(), '')

def cut_page():
    """화면 쪽 프로세스와 웹 화면을 그리는 프로세스가 꺼짐"""
    rid = 'crash'; start(rid); time.sleep(3); w = pid(PKG); rp = pid(PKG + ':rec'); a, na = disk(rid); sh('kill -9 ' + w); time.sleep(8); b, nb = disk(rid)
    check('화면 쪽이 갑자기 꺼져도 이어짐', pid(PKG + ':rec') == rp and abs((nb - na) / 16 - (b - a)) < 1500, '%.1f초 동안 %.1f초 저장, 녹음기 pid %s' % ((b - a) / 1000, (nb - na) / 16000, rp))
    open_app(); s = state(); check('다시 열어 붙음', s['on'] and s['rid'] == rid and len(s['marks']) == 1, 'total=%d' % s['total'])
    # 폰은 화면이 다 멈추고 볼 것을 맡긴(onSaveInstanceState) 뒤에야 뒤에 있는 앱을 끈다. 느린 에뮬레이터에서는 거기까지 몇 초가 걸려, 맡긴 것을 보고 끈다
    kept = lambda: any(re.match(r'#\d+: ActivityRecord\{[^}]*%s/' % re.escape(PKG), b) and 'aveState=true' in b for b in re.split(r'Hist +', sh('dumpsys activity activities')))
    P.js('location.hash = "#/here"; return 1;'); old = P.cur; t = time.time(); home(); k = until(kept, 25); t = time.time() - t; time.sleep(1); sh('kill -9 ' + pid(PKG)); time.sleep(3); front(); p = P.fresh(old, 40); h = p and P.js('return location.hash;'); s = state() if p else {}
    check('뒤에 있는 동안 화면 쪽이 꺼졌으면 보던 곳으로 다시 열리고 녹음은 이어짐', p and h == '#/here' and s['on'] and len(s['marks']) == 1, '화면 %s → %s, 주소 %s, 홈으로 나가고 %.1f초 뒤에 화면이 멈춤(%s)' % (old, p, h, t, '맡김' if k else '맡긴 것이 보이지 않음')); say(' / '.join(l.split(': ', 1)[-1] for _, l in logged(' screen ')[-5:]))
    P.js('location.hash = "#/there"; return 1;'); old = P.cur; o = sh('ps -A -o PID,NAME | grep -i sandboxed'); say(o)
    for l in o.splitlines(): sh('kill -9 ' + l.split()[0])
    p = P.fresh(old, 40); h = p and P.js('return location.hash;'); s = state() if p else {}; check('그리는 프로세스가 죽어도 보던 곳으로 새 화면이 뜨고 녹음은 이어짐', p and h == '#/there' and s['on'] and len(s['marks']) == 1, 'pid 화면 %s, 화면 %s → %s, 주소 %s' % (pid(PKG), old, p, h)); say(' / '.join(l.split(': ', 1)[-1] for _, l in logged(' screen ')[-3:]))

def cut_kill():
    """녹음기 프로세스가 갑자기 꺼짐: 앱이 뒤에 있을 때"""
    rid = 'crash'; home(); time.sleep(4); before = rec(); a = phone_ms(); sh('kill -9 ' + pid(PKG + ':rec')); time.sleep(0.5); t, n = disk(rid)
    at = before['marks'][-1]; lost = (a - (at['t'] + n / 16)) / 1000; check('녹음기가 갑자기 꺼져도 마지막 1초까지 남음', lost < 1.0, '꺼진 때보다 %.2f초 앞까지 저장됨' % lost)
    al = until(alerts, 100); check('녹음기가 꺼진 것을 알림', al and al[0]['title'] == '녹음이 멈췄습니다' and al[0]['text'] == '앱을 열고 녹음 표시를 확인하세요.', '%.0f초 뒤' % ((phone_ms() - a) / 1000))
    front(); time.sleep(3); e = until(lambda: [x for x in events(a) if x['ev'] == 'state' and x['on'] is False], 15); check('웹 화면도 꺼진 것을 앎', e and e[0]['end'] == 'err', '꺼진 뒤 %.1f초에 받음 %s' % ((e[0]['t'] - a) / 1000 if e else 0, json.dumps(e, ensure_ascii=False)[:200]))
    l = [x for x in ok('list') if x['rid'] == rid]; check('목록에 그대로 있음', l and l[0]['total'] == n and not l[0]['on'], 'total=%s 파일=%d t1 은 꺼진 때보다 %.2f초 앞' % (l and l[0]['total'], n, (a - l[0]['t1']) / 1000 if l else 0))
    r = start(rid); time.sleep(3); s = state(); check('같은 녹음에 이어 붙임', s['on'] and [m['k'] for m in s['marks']] == ['start', 'start'] and s['marks'][1]['o'] == n, json.dumps(s['marks']))

def cut_seen():
    """앱을 보고 있을 때 녹음기가 꺼짐: 보는 동안에는 웹 화면이 말한다. 이어서 녹음하지 않은 채 화면을 끄면 그때 알린다"""
    rid = 'crash'; have = lambda: [(x['title'], x['text']) for x in alerts()]; want = [('녹음이 멈췄습니다', '앱을 열고 녹음 표시를 확인하세요.')]; front(); time.sleep(2)
    def die():
        a = phone_ms(); sh('kill -9 ' + pid(PKG + ':rec')); e = until(lambda: [x for x in events(a) if x['ev'] == 'state' and x['on'] is False], 15); time.sleep(3); return e
    e = die(); check('보고 있을 때 꺼지면 웹 화면만 앎', e and e[0]['end'] == 'err' and not have(), [e and e[0]['end'], have()])
    lock(); a = until(have, 10); time.sleep(2); check('그대로 화면을 끄면 알림 하나', a == want and have() == want, have()); unlock(); lock(); time.sleep(4); b = have(); unlock(); check('한 번 알린 것은 거두고 다시 알리지 않음', b == [], b)
    r = start(rid); time.sleep(2); lock(); time.sleep(4); b = have(); s = rec(); unlock(); check('이어서 녹음했으면 알리지 않음', 'ok' in r and s['on'] and s['cut'] == '' and b == [], [s['on'], s['cut'], b])
    die(); ok('stop', {'rid': rid}); lock(); time.sleep(4); b = have(); unlock(); check('수업을 끝냈으면 알리지 않음', b == [], b)
    start(rid); time.sleep(2)

def cut_stopapp():
    """앱 통째로 꺼짐(폰의 '실행 중인 앱'에서 중지). 시스템이 되살리지 않으므로 알람이 알린다"""
    rid = 'crash'; home(); time.sleep(3); t, n = disk(rid); a = phone_ms(); o = sh('cmd activity stop-app %s' % PKG); time.sleep(1); say('stop-app', o, 'pid', pid(PKG + ':rec'))
    if pid(PKG + ':rec'): say('이 판에는 앱을 통째로 끄는 명령이 없음'); front(); time.sleep(2); ok('stop', {'rid': rid})
    else: al = until(alerts, 200, 1); d = (phone_ms() - a) / 1000; check('작업 관리자에서 끄면 1분 30초 안에 알림', al and al[0]['title'] == '녹음이 멈췄습니다' and d <= 95, '%.0f초 뒤 %s' % (d, al and al[0]['title']))
    open_app(); l = {x['rid']: x for x in ok('list')}; check('모두 남아 있음', l.get(rid, {}).get('total', 0) >= n and 'cut' in l and 'clock' in l, json.dumps({k: [v['total'], v['kept'], v['on'], v['end']] for k, v in l.items()}))
    for k in l: ok('drop', {'rid': k})
    check('지우면 목록과 파일이 함께 사라짐', ok('list') == [] and sh('ls ' + REC) == '', '')

def synth():
    """시험용 소리(샘플마다 값이 정해져 있다)로 한 샘플도 빠지지 않는지, 크기 값이 맞는지"""
    rid = 'synth'; front(); time.sleep(1); r = start(rid, mic='test'); home(); time.sleep(20); key('KEYCODE_SLEEP'); time.sleep(20); key('KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); front(); time.sleep(2); s = ok('stop', {'rid': rid})
    x = struct.unpack('<%dh' % s['total'], files(rid)); bad = sum(1 for i, v in enumerate(x) if v != i * 7919 % 20011 - 10005)
    check('시험용 소리: 한 샘플도 빠지거나 겹치지 않음', s['total'] > 600000 and bad == 0, '%d 샘플(%.1f초) 가운데 다른 것 %d' % (len(x), len(x) / 16000, bad))
    P.js('return await T.ship("synth", 100000, 50001, "part");', 60); check('가운데를 읽어도 그대로', P.blobs.pop('part') == struct.pack('<50001h', *x[100000:150001]), '')
    r = start('level', mic='test:0.1'); time.sleep(2); s = state(); check('크기 값(0.1 크기의 400Hz)', abs(s['pk'] - 0.1) < 0.002 and abs(s['rms'] - 0.0707) < 0.002 and abs(s['lv'] - 2 / 3) < 0.01, 'pk=%s rms=%s lv=%s' % (s['pk'], s['rms'], s['lv'])); time.sleep(2); s = ok('stop', {'rid': 'level'}); edges('level', s['total'])
    # 조금씩 지우기: 1분 조각이 통째로 지나가야 지워진다
    k = ok('free', {'rid': rid, 'off': 300000})['kept']; g = call('read', {'rid': rid, 'off': 0, 'len': 10}); check('free 뒤', k == 0 or g.get('err') == 'gone', 'kept=%d %s' % (k, g if k else ''))
    ok('free', {'rid': rid, 'off': len(x)}); g = call('read', {'rid': rid, 'off': 0, 'len': 10}); check('모두 지운 자리를 읽으면 gone', g.get('err') == 'gone', json.dumps(g, ensure_ascii=False))
    for i in ('synth', 'level'): ok('drop', {'rid': i})
    g = call('start', {'rid': '../x', 'startAt': 1, 'endAt': 1, 'until': 1}); check('이상한 이름은 받지 않음', g.get('err') == 'err', json.dumps(g, ensure_ascii=False))

# ---------------------------------------------------------------- 웹뷰가 오래된 에뮬레이터

def who():
    """마이크를 막고 있는 것이 무엇인지 볼 거리"""
    say('도우미 앱', sh('settings get secure assistant; settings get secure voice_interaction_service').replace('\n', ' · '), '맨 위', top())
    for t, c in (('녹음 기록', "dumpsys audio | sed -n '/RecordActivityMonitor/,/^$/p' | tail -40; dumpsys audio | grep -i ' rec ' | tail -20"), ('마이크를 쓰는 앱들', "dumpsys media.audio_policy | grep -i -A60 'record client\\|AudioRecordClient\\|Inputs dump' | head -80"),
                 ('마이크 기록(앱별)', 'dumpsys media.audio_flinger | grep -i -B2 -A12 "input thread" | head -60'), ('프로세스', "dumpsys activity processes | grep -E 'Proc #|Proc +[0-9]+:' | head -14")): print('  -- %s\n%s' % (t, sh(c)))

def old():
    """안드로이드 10~12 에뮬레이터에 든 웹뷰는 너무 오래되어 다리를 넣지 못한다(진짜 폰의 웹뷰는 Play 스토어가 새것으로 바꿔 둔다).
    안내 화면이 나오는지 보고, 녹음기는 화면을 거치지 않고 바로 부려서 본다"""
    front(); time.sleep(8); u = ui(); shot('1-old-webview')
    check('웹뷰가 오래되었으면 안내', find(u, 'Android System WebView 를 업데이트하세요') and find(u, 'Play 스토어 열기'), '%s · 웹뷰 %s' % ([n['text'] for n in u if n.get('text')], sh('dumpsys webviewupdate | grep -m1 "Current WebView package"')))
    n = phone_ms(); r = rec('start', {'rid': 'old', 'startAt': n, 'endAt': n + 3000000, 'until': n + 3600000, 'mic': ''}); check('켜짐', r.get('on') and r['cut'] == '', json.dumps(r, ensure_ascii=False)[:200]); time.sleep(3); t0 = r['marks'][0]['t']; me = pid(PKG + ':rec'); sound_on(rec)
    for name, sec, do in (('앱을 보고 있음', 10, lambda: None), ('홈으로 나감', 30, home), ('다른 앱을 씀', 30, lambda: sh('am start -W -n %s/.RivalActivity --es src none' % RIVAL)), ('화면을 끔', 30, lambda: key('KEYCODE_SLEEP')), ('폰이 잠듦(doze)', 45, lambda: sh('dumpsys battery unplug; dumpsys deviceidle force-idle'))):
        do(); time.sleep(1); a, na = disk('old'); time.sleep(sec); b, nb = disk('old'); check('이어짐: ' + name, abs((nb - na) / 16 - (b - a)) < 1500, '%.1f초 동안 %.1f초 저장(차이 %+.2f초)' % ((b - a) / 1000, (nb - na) / 16000, (nb - na) / 16000 - (b - a) / 1000))
        if name.startswith('홈') and rec()['cut']: who()
    say('deviceidle', sh('dumpsys deviceidle get deep')); key('KEYCODE_WAKEUP'); time.sleep(2); shot('4-lock'); sh('dumpsys deviceidle unforce; dumpsys battery reset; wm dismiss-keyguard'); time.sleep(2); home()
    t, k = disk('old'); check('켠 때부터 모두 들어 있음', abs(k / 16 - (t - t0)) < 1500 and pid(PKG + ':rec') == me, '%.1f초 가운데 %.1f초, 녹음기 pid %s' % ((t - t0) / 1000, k / 16000, me))
    part('전화', cut_call); part('다른 녹음 앱', cut_rival); part('마이크 사용 끄기', cut_privacy)
    r = rec('start', {'rid': 'hidden', 'startAt': 1, 'endAt': 1, 'until': phone_ms() + 60000, 'mic': ''}); check('화면에 없으면 켜지 않음', r.get('err') == 'back', r)
    a = phone_ms(); s0 = rec(); sh('kill -9 ' + pid(PKG + ':rec')); time.sleep(0.5); t, k = disk('old'); al = until(alerts, 100); at = s0['marks'][-1]; lost = (a - (at['t'] + (k - at['o']) / 16)) / 1000; check('녹음기가 갑자기 꺼지면 마지막 1초까지 남고 알림', al and lost < 1.0, '꺼진 때보다 %.2f초 앞까지 저장, %.0f초 뒤 알림 %s' % (lost, (phone_ms() - a) / 1000, [x['title'] for x in al or []]))
    front(); time.sleep(3); l = rec('list'); check('목록에 그대로 있음', len(l) == 1 and l[0]['rid'] == 'old' and l[0]['total'] == k and not l[0]['on'], json.dumps(l, ensure_ascii=False)[:300]); sound_off(); listen(files('old')); rec('drop', {'rid': 'old'}); check('지우면 목록과 파일이 함께 사라짐', rec('list') == [] and sh('ls ' + REC) == '', '')

# ---------------------------------------------------------------- 화면

def page():
    for n, f in (('인터넷 없음', page_offline), ('처음 켜기', page_first), ('가려지지 않음', page_box), ('크기 바뀜', page_size), ('뒤로', page_back), ('밖으로', page_out), ('묻는 창', page_dialog),
                 ('내보내기와 공유', page_save), ('큰 파일 내보내기', page_save_big), ('저장하다가 앱이 꺼짐', page_save_killed), ('자료의 사본', page_keep), ('파일 고르기', page_pick), ('카메라와 서비스 워커', page_cam), ('저장 서버 부르기', page_api), ('서버 오류 때 둔 사본', page_saved), ('화면이 새로 만들어짐', page_rebuilt), ('Play 서비스가 꺼졌다 켜짐', page_play), ('설정', page_settings), ('배터리 제한됨', page_bat), ('마이크 목록', page_mics), ('워치를 알아보는 동안', page_info), ('이번만 허용', page_once)):
        if ONLY and f.__name__ not in ONLY: continue
        part(n, f)
        if not P.cur: raise RuntimeError('화면이 한 번도 열리지 않아 그만둠')
        part(n + ' 뒤', lambda: (front(), time.sleep(1), P.js('T.still = false; return 1;', 20)))
    part('재워진 웹 화면', page_asleep)
    part('진짜 주소', page_live)
    part('웹뷰가 없다가 생김', page_noweb)

def page_offline():
    """처음 켤 때 인터넷이 없음"""
    P.down = True
    sh("am start -W -n %s -d 'http://localhost:%d/selftest.html?run=1'" % (ACT, PORT)); time.sleep(5); u = ui(); shot('7-offline')
    check('처음 켤 때 인터넷이 없으면 안내', find(u, '인터넷 연결을 확인하세요') and find(u, '다시 시도'), [n['text'] for n in u if n.get('text')])
    P.down = False; old = P.cur; tap('다시 시도'); p = P.fresh(old, 30); check('다시 시도', p, '')
    page_trouble()
    i = P.js('return Object.assign({ua: navigator.userAgent}, T.info);'); check('이름표(User-Agent)', re.search(r' NGPT/\d+\.\d+\.\d+', i['ua']) and 'Chrome/' in i['ua'], i['ua']); check('아직 묻지 않음', i['mic'] == 'ask' and i['notif'] == ('ask' if API >= 33 else 'ok'), json.dumps({k: i[k] for k in ('mic', 'notif', 'bat', 'batFree', 'web', 'osVer', 'model')}))
def page_trouble():
    """서버가 오류를 답함. 그 글은 보통 문서처럼 열리고 '다 열림'까지 오지만, 우리 웹 앱이 아니므로 안내가 덮고 있어야 한다. 덮인 글은 화면 읽기에도 읽히지 않아야 한다"""
    said = lambda: [n['text'] for n in ui(True) if n.get('text')]
    for code in (503, 404):
        P.code = code; old = P.cur; sh("am start -W -n %s -d 'http://localhost:%d/selftest.html?run=1'" % (ACT, PORT)); time.sleep(5); u = said(); shot('7-trouble-%d' % code); check('서버가 %d 로 답하면 안내와 다시 시도' % code, '화면을 열지 못했습니다' in u and '다시 시도' in u and str(code) not in u, u)
        tap('다시 시도'); time.sleep(4); u = said(); check('아직 고쳐지지 않았으면 안내 그대로', '화면을 열지 못했습니다' in u, u); P.code = 0; tap('다시 시도'); p = P.fresh(old, 30); time.sleep(2); u = said(); check('고쳐진 뒤 다시 시도하면 열림', p and '화면을 열지 못했습니다' not in u and '설치형 앱 시험 화면' in u, u[:4])
def page_saved():
    """서버가 오류를 답해도 서비스 워커가 둔 사본으로 열리면, 멀쩡한 화면을 안내로 덮지 않는다"""
    old = P.cur; P.js('setTimeout(function () { location.href = "/two.html?run=1"; }, 50); return 1;'); P.fresh(old, 30); time.sleep(1); P.code = 503; old = P.cur; P.js('setTimeout(function () { location.reload(); }, 50); return 1;'); p = P.fresh(old, 30); P.js('T.still = true; return 1;'); time.sleep(4); u = [n['text'] for n in ui() if n.get('text')]; shot('7-saved'); P.code = 0
    check('오류 때 둔 사본으로 열린 화면은 덮지 않음', p and '화면을 열지 못했습니다' not in u and '설치형 앱 시험 화면' in u, u[:4]); open_app('localhost')
def page_first():
    """마이크를 묻고, 켜진 뒤에 알림을 묻는다. 알림을 거절해도 녹음은 이어진다"""
    old = P.cur; res = []; n = phone_ms(); js = 'return await T.start(%s);' % json.dumps({'rid': 'first', 'startAt': n, 'endAt': n + 3000000, 'until': n + 3600000, 'mic': ''})
    th = threading.Thread(target=lambda: res.append(P.js(js, 90))); th.start()
    a = tap(rid='permission_allow_foreground_only_button', wait=30); check('마이크를 묻는 창', a, a and a['text']); th.join(60)
    check('허용하면 켜짐', res and 'ok' in res[0] and res[0]['ok']['on'], json.dumps(res, ensure_ascii=False)[:160])
    if API >= 33:
        a = tap(rid='permission_deny_button', wait=30); check('알림을 묻는 창(켜진 뒤에)', a, a and a['text']); time.sleep(3); s = state(); check('알림을 거절해도 녹음은 이어짐', s['on'] and s['cut'] == '' and s['total'] > 16000, 'total=%d' % s['total'])
        check('알림 상태', ok('info')['notif'] in ('ask', 'no'), ok('info')['notif']); sh('pm grant %s android.permission.POST_NOTIFICATIONS' % PKG); r = ok('ask', {'what': 'notif'}); check('허용한 뒤 ask', r['state'] == 'ok', r); time.sleep(2); check('허용하면 표시가 뜸', notes('rec'), '')
    if API >= 36:
        r = notes('rec')[0]; fact('크게 보이는 표시(Live Update)', 'flags=%s promoted=%s · %s' % (r['flags'], bool(re.search('PROMOTED_ONGOING', r['flags'])), [l.strip()[:120] for l in r['raw'].splitlines() if 'romot' in l][:6])); home(); time.sleep(3); shot('8-home-chip'); front(); time.sleep(2)
def page_box():
    """상태 표시줄 · 아래 막대 · 자판이 웹 화면을 가리지 않는다"""
    g = P.js('var c = document.createElement("canvas"); return {w: innerWidth, h: innerHeight, dpr: devicePixelRatio, top: getComputedStyle(document.body).paddingTop};'); sz = list(map(int, re.findall(r'\d+', sh('wm size').splitlines()[-1]))); st = sh('dumpsys window | grep -m4 -E "statusBars|navigationBars"'); check('위아래 막대에 가리지 않음', g['h'] * g['dpr'] < sz[1] - 40 and g['top'] == '14px', '%s 화면 %s' % (json.dumps(g), sz))
    P.js('T.still = true; document.getElementById("in").focus(); return 1;'); b = P.js('var r = document.getElementById("in").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];'); bar = sz[1] - g['h'] * g['dpr']
    n = find(ui(), rid='in') or {}; q = list(map(int, re.findall(r'\d+', n.get('bounds', '[0,0][0,0]')))); sh('input tap %d %d' % ((q[0] + q[2]) // 2, (q[1] + q[3]) // 2)); time.sleep(3); sh('input text hello'); time.sleep(1); k = P.js('var e = document.getElementById("in"), r = e.getBoundingClientRect(); return {h: innerHeight, v: Math.round(visualViewport.height), bottom: Math.round(r.bottom), val: e.value};'); shot('9-keyboard')
    ime = 'mInputShown=true' in sh('dumpsys input_method'); check('자판이 입력 칸을 가리지 않음', k['val'] == 'hello' and k['bottom'] <= k['v'] and (not ime or k['h'] < g['h'] - 100), '%s 자판 %s' % (json.dumps(k), ime)); key('KEYCODE_BACK'); time.sleep(1); P.js('T.still = false; document.activeElement.blur(); return 1;')
def page_size():
    """크기 · 어두운 화면 · 글자 크기 · 방향이 바뀌어도 다시 열리지 않는다"""
    me = P.cur; ses = []
    for c, u in (('cmd uimode night yes', 'cmd uimode night no'), ('settings put system font_scale 1.3', 'settings put system font_scale 1.0'), ('wm size 1600x2400', 'wm size reset'), ('wm density 300', 'wm density reset'), ('settings put system accelerometer_rotation 0; settings put system user_rotation 1', 'settings put system user_rotation 0')):
        sh(c); time.sleep(2.5); a = P.js('return [T.id, innerWidth, innerHeight];'); sh(u); time.sleep(2); ses.append([c.split(' ')[-1], a[1], a[2], a[0] == me])
    check('화면 크기 · 어두운 화면 · 글자 크기 · 방향이 바뀌어도 다시 열리지 않음', all(x[3] for x in ses) and P.cur == me, json.dumps(ses)); s = state(); check('그동안 녹음도 이어짐', s['on'] and s['cut'] == '' and len(s['marks']) == 1, 'total=%d' % s['total'])
def page_back():
    """기록이 있으면 앞 화면, 없으면 앱을 끄지 않고 뒤로"""
    P.js('location.hash = "#/a"; return 1;'); P.js('location.hash = "#/b"; return 1;'); time.sleep(0.5); key('KEYCODE_BACK'); time.sleep(1); h1 = P.js('return location.hash;'); key('KEYCODE_BACK'); time.sleep(1); h2 = P.js('return location.hash;'); key('KEYCODE_BACK'); time.sleep(2); t = top(); front(); time.sleep(2); me = P.cur; a = P.js('return T.id;'); check('뒤로 단추', h1 == '#/a' and h2 == '' and PKG not in t and a == me, '%s → %s → %s, 다시 열어도 같은 화면 %s' % (h1, h2 or '(처음)', t, a == me))
def page_out():
    """밖으로 나가는 길"""
    me = P.cur
    def leave(js, name, want):
        sh('logcat -c')
        if js: P.js('setTimeout(function () { %s }, 50); return 1;' % js)
        else: P.js('T.still = true; return 1;'); tap(rid='blank'); P.js('T.still = false; return 1;')
        time.sleep(4); t = top(); st = sh('logcat -d -s ActivityTaskManager:I | grep "START u0"').splitlines(); hit = [l for l in st if want in l]
        check(name, hit and RIVAL not in t and P.js('return T.id;') == me, '%s %s' % (t, hit[-1][-160:] if hit else st[-2:])); front(); time.sleep(1.5)
    leave('document.getElementById("out").click();', '바깥 링크는 브라우저로', 'dat=https://example.com/')
    leave('', '새 창 링크도 브라우저로(손가락으로 누름)', 'dat=https://example.com/')
    leave('location.href = "tel:01000000000";', '전화 링크', 'act=android.intent.action.DIAL')
    leave('location.href = "sms:01000000000";', '문자 링크', 'act=android.intent.action.SENDTO')
    leave('location.href = "intent://example.com/z#Intent;scheme=https;action=android.intent.action.VIEW;component=%s/.RivalActivity;end";' % RIVAL, 'intent 링크: 앱의 부품을 바로 부르지 못함', 'dat=https://example.com/')
    leave('location.href = "intent://x#Intent;scheme=nosuch;package=no.such.app;S.browser_fallback_url=https%3A%2F%2Fexample.com%2Ffb;end";', 'intent 링크: 앱이 없으면 적어 둔 주소로', 'dat=https://example.com/')
    leave('location.href = "https://wellnessmode.github.io/other/";', '같은 집의 다른 앱은 밖으로', 'dat=https://wellnessmode.github.io/')
    P.js('location.href = "kakaotalk://launch"; return 1;'); time.sleep(3); check('없는 앱을 부르면 그대로 있음', P.js('return T.id;') == me, top())
    r = call('open', {'url': 'https://example.com/x'}); time.sleep(3); check('open', 'ok' in r and PKG not in top(), top()); front(); time.sleep(1.5); r = call('open', {'url': 'file:///sdcard/x'}); check('open 은 이상한 주소를 열지 않음', r.get('err') == 'err', json.dumps(r, ensure_ascii=False))
def page_dialog():
    """묻는 창"""
    def dlg(js, press, typed=None):
        res = []; P.js('T.still = true; return 1;'); th = threading.Thread(target=lambda: res.append(P.js(js, 60))); th.start(); time.sleep(1.5)
        if typed:
            n = [x['bounds'] for x in ui() if x.get('class', '').endswith('EditText')]; q = list(map(int, re.findall(r'\d+', n[-1]))) if n else [0] * 4
            sh('input tap %d %d' % ((q[0] + q[2]) // 2, (q[1] + q[3]) // 2)); time.sleep(2); sh('input text ' + typed); time.sleep(1)
        a = tap(press, wait=20); th.join(30); P.js('T.still = false; return 1;'); return res[0] if res else None
    for js, press, typed, want in (('alert("안내 글"); return "a";', '확인', None, 'a'), ('return confirm("지울까요?");', '취소', None, False), ('return confirm("지울까요?");', '확인', None, True), ('return prompt("이름", "");', '확인', 'abc', 'abc')):
        r = dlg(js, press, typed); check('묻는 창 %s → %s' % (js.split('(')[0].split()[-1], press), r == want, repr(r))
def pick(js, first, then=None, wait=20):
    """창을 여는 일을 시키고, 창에서 first 를 누른 뒤 then 을 한다"""
    res = []; P.js('T.still = true; return 1;'); th = threading.Thread(target=lambda: res.append(P.js(js, 180))); th.start(); time.sleep(1); ok1 = tap(first, wait=wait); time.sleep(2); ok2 = then() if then else None; th.join(100); P.js('T.still = false; return 1;'); return res[0] if res else None, ok1, ok2
def put(): return tap(rid='android:id/button1', wait=20) or tap(like='SAVE', wait=3) or tap(like='Save', wait=3)
def page_save():
    """폰에 저장, 보내기, 공유"""
    body = base64.b64encode('{"시험":1}'.encode()).decode(); save = 'return await T.call("save", {name: "시험 백업.json", type: "application/json", b64: "%s"});' % body
    r = pick(save, '폰에 저장', lambda: (shot('10-save'), put())[1]); f = sh('find /sdcard/Download /sdcard/Documents -name "*.json" 2>/dev/null'); check('save: 폰에 저장', r[0] and 'ok' in r[0] and '시험 백업' in f and sh("cat '%s'" % f.splitlines()[0]) == '{"시험":1}', '%s %s' % (json.dumps(r[0]), f))
    r = pick(save, '보내기', lambda: (shot('11-share'), key('KEYCODE_BACK'), time.sleep(1), front())[1]); check('save: 보내기를 그만두면 cancel', r[0] and r[0].get('err') == 'cancel', json.dumps(r[0], ensure_ascii=False))
    res = []; th = threading.Thread(target=lambda: res.append(call('share', {'title': '제목', 'text': '글', 'url': 'https://example.com/'}, 90))); th.start(); time.sleep(4); key('KEYCODE_BACK'); time.sleep(1); front(); th.join(60); check('share 를 그만두면 cancel', res and res[0].get('err') == 'cancel', json.dumps(res, ensure_ascii=False))
    r = pick('T.dl = null; document.getElementById("dl").click(); return 1;', '폰에 저장', lambda: tap(rid='android:id/button1', wait=20)); time.sleep(2); f = sh('ls /sdcard/Download'); check('웹 화면의 내려받기 링크도 저장으로', '시험.txt' in f, f.replace('\n', ' '))
    # 공유 창의 '복사'도 보낸 것이다. 창이 그것을 알려 주는 길은 판마다 다르다(12~14 는 창의 끝난 값, 15부터는 앱을 고른 것과 같은 길)
    res = []; th = threading.Thread(target=lambda: res.append(call('share', {'title': '제목', 'text': '글', 'url': 'https://example.com/copy'}, 90))); th.start(); time.sleep(3)
    b = until(lambda: next((x for x in ui() if x.get('text') == 'Copy' or x.get('content-desc', '').startswith('Copy')), None), 15); shot('11-share-text')
    if b: press(b); th.join(30); check('share 에서 복사하면 보낸 것으로 답함', res and 'ok' in res[0], '%s · %s' % (json.dumps(res, ensure_ascii=False), b.get('resource-id'))); time.sleep(1); front()
    else: fact('share 에서 복사', '이 판의 공유 창에서 복사 단추를 찾지 못함 %s' % [x.get('text') or x.get('content-desc') for x in ui() if x.get('text') or x.get('content-desc')][:30]); key('KEYCODE_BACK'); time.sleep(1); front(); th.join(60)
SAVE = """
T.save = async function (name, u, part, stop) { var o = 0, n, end, r, ok = true; do { n = Math.min(part, u.length - o); end = o + n >= u.length; r = await T.call('save', { name: name, type: 'application/json', off: o, b64: n ? await T.b64of(u.subarray(o, o + n)) : '', end: end }); if (r.err) return r; o += n; if (!end) ok = ok && r.ok.size === o; } while (!end && !(stop && o >= stop)); return { r: r, ok: ok, sent: o }; };
T.sha = async function (u) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', u))).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''); };
"""
def page_save_big():
    """백업은 갈수록 커진다. 60MB 를 토막으로 나누어 넘기고 한 바이트도 다르지 않은지, 통째로 넘겨도 앱이 꺼지지 않는지"""
    P.js(KEEP + SAVE + 'return 1;'); me = pid(PKG); n = 60000001; t = time.time(); sh('rm -f /sdcard/Download/*')
    r = pick('var u = T.mk(%d, 5); T.hash = await T.sha(u); return await T.save("큰 백업.json", u, 786432);' % n, '폰에 저장', put, 90); h = P.js('return T.hash;'); f = sh("ls -l '/sdcard/Download/큰 백업.json'; sha256sum '/sdcard/Download/큰 백업.json'")
    check('60MB 를 토막으로 넘겨 폰에 저장: 한 바이트도 다르지 않음', r[0] and r[0].get('r') == {'ok': {'how': 'file'}} and r[0]['ok'] and h in f and ' %d ' % n in f and pid(PKG) == me, '%s · %.0f초 · 앱이 쓰는 메모리 %s' % (r[0], time.time() - t, ' '.join(sh("dumpsys meminfo %s | grep -E 'TOTAL PSS|TOTAL:'" % PKG).split())[:60]))
    r = pick('return await T.save("작은 것.json", new TextEncoder().encode("둘째"), 786432);', '폰에 저장', put); f = sh("cat '/sdcard/Download/작은 것.json'"); check('이어서 작은 것을 하나 더(한 토막)', r[0] and r[0].get('r') == {'ok': {'how': 'file'}} and f == '둘째', '%s %s' % (r[0], f))
    c = lambda **k: call('save', dict({'name': 'x.json', 'type': 'application/json', 'b64': 'QUJD'}, **k)); d = '/data/data/%s/cache/save' % PKG; a = [c(off=7, end=False), c(off=0, end=False), c(off=3, end=False), c(off=3, end=False), c(off=0, end=False)]; b = sh('ls ' + d)
    check('자리가 맞지 않으면 err, 0 부터 다시 오면 새 파일', [x.get('err') or x['ok']['size'] for x in a] == ['err', 3, 6, 'err', 3] and len(b.split()) == 1, '%s · 쓰다 만 것 %s' % (a, b)); open_app('localhost'); check('화면이 새로 열리면 쓰다 만 것을 치움', sh('ls ' + d) == '', sh('ls ' + d))
    P.js(KEEP + SAVE + 'return 1;'); res = []; P.js('T.still = true; return 1;'); th = threading.Thread(target=lambda: res.append(P.js('return await T.call("save", {name: "통째.json", type: "application/json", b64: await T.b64of(T.mk(%d, 6))});' % n, 90))); th.start(); a = until(lambda: res or find(ui(), '폰에 저장'), 60, 1)
    if not res and a: key('KEYCODE_BACK')
    th.join(60); check('한 말에 60MB 를 담아도 앱이 꺼지지 않고 답함', res and res[0].get('err') in ('err', 'cancel') and pid(PKG) == me, '%s, 프로세스 %s → %s' % (res, me, pid(PKG))); P.js('T.still = false; return 1;')
def page_save_killed():
    """저장할 자리를 고르는 사이에 폰이 메모리를 비우느라 앱을 끔"""
    for gone in (False, True):
        name = '꺼짐%d.json' % gone; P.js(KEEP + SAVE + 'T.still = true; return 1;'); old = P.cur; n = phone_ms()
        def ask():
            try: P.js('return await T.save("%s", new TextEncoder().encode("꺼졌다 켜져도"), 786432);' % name, 60)
            except Exception: pass
        threading.Thread(target=ask, daemon=True).start(); time.sleep(1); a = tap('폰에 저장', wait=20); time.sleep(2); t = top(); sh('kill -9 ' + pid(PKG)); time.sleep(1.5)
        if gone: sh('rm -rf /data/data/%s/cache/share' % PKG)
        b = put(); p = P.fresh(old, 40); time.sleep(2); f = sh("ls /sdcard/Download; cat '/sdcard/Download/%s'" % name); l = [x.split(': ', 1)[-1] for t0, x in logged('save late') if t0 > n]
        if gone: check('건넬 파일이 사라졌으면 빈 문서를 남기지 않고 저장하지 못했다고 함', a and b and p and name not in f.splitlines()[0:1] + sh('ls /sdcard/Download').split('\n') and l == ['save late ok=false'], '%s %s · %s' % (t, l, sh('ls /sdcard/Download').replace('\n', ' ')))
        else: check('고르는 사이에 앱이 꺼져도 저장을 마침', a and b and p and f.endswith('꺼졌다 켜져도') and l == ['save late ok=true'], '%s %s · %s' % (t, l, f.replace('\n', ' ')))
KEEP = """
T.mk = function (n, k) { var u = new Uint8Array(n), s = 7 * k; for (var i = 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; u[i] = s >> 16; } return u; };
T.b64of = function (u) { return new Promise(function (ok) { var f = new FileReader(); f.onload = function () { ok(String(f.result).replace(/^[^,]*,/, '')); }; f.readAsDataURL(new Blob([u])); }); };
T.keep = async function (name, u, part, stop) { for (var o = 0, n, end, r, t = performance.now(); !end && !(stop && o >= stop); o += n) { n = Math.min(part, u.length - o); end = o + n >= u.length; r = await NGNative.call('keep', { name: name, off: o, b64: n ? await T.b64of(u.subarray(o, o + n)) : '', end: end }); } return { size: r.size, ms: Math.round(performance.now() - t) }; };
T.kept = async function (name, part, want) { var o = 0, x, b, bad = 0, t = performance.now(); do { x = await NGNative.call('kept', { name: name, off: o, len: part }); b = T.b64(x.b64); for (var i = 0; i < b.length; i++) if (b[i] !== want[o + i]) bad++; o += b.length; } while (b.length && o < x.size); return { size: x.size, got: o, bad: bad, at: x.at, ms: Math.round(performance.now() - t) }; };
"""
def page_keep():
    """웹 앱이 맡기는 자료의 사본: 주고받기, 쓰다가 앱이 꺼짐, 지우기"""
    free = int(sh('df -k /data | tail -1').split()[3]) * 1024; i = ok('info'); check('남은 저장 공간(info.free)', abs(i.get('free', 0) - free) < 200e6, '%s, 폰이 말하는 것 %d' % (i.get('free'), free))
    P.js(KEEP + 'return 1;'); r = call('kept', {'name': 't-big', 'off': 0, 'len': 100}); check('둔 사본이 없으면 gone', r.get('err') == 'gone', r)
    n = 3 * 1048576 + 5; w = P.js('return await T.keep("t-big", T.mk(%d, 1), 1048576);' % n, 60); k = P.js('return await T.kept("t-big", 1048576, T.mk(%d, 1));' % n, 60)
    check('사본 3MB 를 1MB 씩 넣고 그대로 받음', w['size'] == n == k['size'] == k['got'] and k['bad'] == 0 and abs(k['at'] - phone_ms()) < 60000, '넣는 데 %dms, 받는 데 %dms, 다른 바이트 %d' % (w['ms'], k['ms'], k['bad']))
    r = call('keep', {'name': 't-big', 'off': 5, 'b64': 'AAAA', 'end': True}); r2 = call('keep', {'name': '../t', 'off': 0, 'b64': 'AAAA', 'end': True}); check('자리나 이름이 틀리면 err', r.get('err') == r2.get('err') == 'err', [r, r2])
    w = P.js('return await T.keep("t-big", T.mk(%d, 2), 786432, 1500000);' % n, 60); d = '/data/data/%s/files/keep' % PKG; a = sh('ls -l ' + d); old = P.cur; sh('kill -9 ' + pid(PKG)); time.sleep(2); b = sh('ls ' + d).split(); open_app('localhost'); P.js(KEEP + 'return 1;')
    k = P.js('return await T.kept("t-big", 786432, T.mk(%d, 1));' % n, 60); check('새 사본을 쓰다가 앱이 꺼져도 앞의 사본이 그대로 남음', w['size'] == 1572864 and len(b) == 2 and k['size'] == k['got'] == n and k['bad'] == 0, '쓰다 만 것 %d바이트, 꺼진 뒤 파일 %s, 다시 연 뒤 다른 바이트 %d' % (w['size'], b, k['bad']))
    w = P.js('return await T.keep("t-big", T.mk(%d, 3), 786432);' % (n + 9), 60); k = P.js('return await T.kept("t-big", 786432, T.mk(%d, 3));' % (n + 9), 60); b = sh('ls ' + d).split(); check('다시 쓰면 바뀌고 쓰다 만 것은 치움', k['size'] == n + 9 and k['bad'] == 0 and b == ['t-big'], b)
    r = ok('keep', {'name': 't-big', 'off': 0, 'b64': '', 'end': True}); r2 = call('kept', {'name': 't-big', 'off': 0, 'len': 100}); check('빈 것으로 끝내면 지움', r == {'size': 0} and r2.get('err') == 'gone' and not sh('ls ' + d), [r, r2])
def page_pick():
    """파일 고르기(백업 불러오기)"""
    sh("echo %s | base64 -d > '/sdcard/Download/시험 백업.json'; content call --uri content://media/ --method scan_volume --arg external_primary" % base64.b64encode('{"시험":1}'.encode()).decode())
    x = list(map(int, re.findall(r'\d+', sh('wm size').splitlines()[-1]))); bar = x[1] - P.js('return innerHeight * devicePixelRatio;'); sz = x
    P.js('var e = document.createElement("input"); e.type = "file"; e.accept = "application/json,.json"; e.id = "f"; e.style.cssText = "position:fixed;left:0;top:0;width:100%;height:90px;z-index:9;opacity:.9"; document.body.appendChild(e); e.onchange = async function () { T.file = [e.files[0].name, await e.files[0].text()]; }; return 1;'); sh('input tap %d %d' % (sz[0] // 2, bar // 2 + 60)); time.sleep(3); a = seek('시험 백업'); v = until(lambda: P.js('return T.file || null;'), 15); shot('12-picked'); check('파일 고르기(백업 불러오기)', v and v[1] == '{"시험":1}', json.dumps(v, ensure_ascii=False)); P.js('document.getElementById("f").remove(); return 1;')
def page_cam():
    """안전한 곳으로 치는 localhost 에서: 카메라 · 서비스 워커 · 저장소"""
    res = []; th = threading.Thread(target=lambda: res.append(P.js('T.still = true; try { var s = await navigator.mediaDevices.getUserMedia({video: true}); var t = s.getVideoTracks()[0], o = [t.readyState, t.getSettings().width > 0]; t.stop(); return o; } catch (e) { return String(e); }', 90))); th.start(); a = tap(rid='permission_allow_foreground_only_button', wait=25); th.join(60); check('웹 화면의 카메라', res and res[0] == ['live', True], '%s %s' % (a and a['text'], res))
    r = P.js('T.still = false; if (!navigator.serviceWorker) return "없음"; var x = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; for (var i = 0; i < 40 && !navigator.serviceWorker.controller; i++) await T.sleep(250); localStorage.setItem("k", "1"); return [location.origin, isSecureContext, !!x.active];', 60); check('서비스 워커와 저장소', isinstance(r, list) and r[2], json.dumps(r))
    fact('웹뷰에 있는 것', P.js('return JSON.stringify({locks: !!navigator.locks, wakeLock: !!navigator.wakeLock, share: !!navigator.share, persist: !!(navigator.storage && navigator.storage.persist), push: "PushManager" in window, notif: "Notification" in window, mr: "MediaRecorder" in window, idb: !!window.indexedDB, sab: "AudioWorkletNode" in window});'))
def page_api():
    """웹 화면이 다른 주소의 저장 서버를 부른다. 웹뷰는 모든 요청에 X-Requested-With(앱 이름)를 붙이는데, 서버의 허락 목록에 없는 그 머리말 때문에 막히지 않아야 한다"""
    r = P.js('var b = new Blob([new Uint8Array(300000)], {type: "audio/mp4"}); try { var x = await fetch("http://10.0.2.2:%d/api?app=pt", {method: "POST", headers: {"Content-Type": b.type, "X-PT-Token": "t", "X-API-Key": "k", "X-STT-Prompt": "p"}, body: b, credentials: "omit", cache: "no-store"}); return [location.origin, x.status, await x.json()]; } catch (e) { return [location.origin, String(e)]; }' % PORT, 60)
    check('다른 주소의 저장 서버를 부름', r[1] == 200 and r[2] == {'size': 300000, 'type': 'audio/mp4'} and API_SEEN[0][0] == '물음', '%s · 서버가 허락하는 머리말 %s · 서버가 본 것 %s' % (r, CORS['Access-Control-Allow-Headers'], API_SEEN))
def page_rebuilt():
    """아래 막대의 모양이나 폰의 테마를 바꾸면 시스템이 화면을 없앴다가 새로 만든다(프로세스는 그대로). 보던 곳으로 열리고, 녹음은 이어지고, 녹음기는 앱이 화면에 있다는 것을 바로 안다"""
    P.js('location.hash = "#/here"; return 1;'); time.sleep(0.5); p = pid(PKG); was = sh('settings get secure navigation_mode'); look = lambda x: sh('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.' + x)
    n = len(rec()['marks'])
    for x in (('gestural', 'threebutton') if was == '0' else ('threebutton', 'gestural')):
        old = P.cur; say('아래 막대', x, look(x))
        if not P.fresh(old, 15): fact('화면이 새로 만들어짐', '이 에뮬레이터에서는 일어나지 않음'); return
        time.sleep(1); r = start('first'); h = P.js('return location.hash;'); s = rec()
        check('폰의 꾸밈이 바뀌어 화면이 새로 만들어져도 보던 곳으로 열리고 녹음이 이어짐', pid(PKG) == p and h == '#/here' and 'ok' in r and s['on'] and s['cut'] == '' and s['rid'] == 'first' and len(s['marks']) == n, '%s, 다시 켜기 %s, total=%d, 표시 %d개' % (h, 'ok' if 'ok' in r else r, s['total'], len(s['marks'])))
def page_play():
    """Play 서비스는 스스로 업데이트하며 꺼졌다 켜진다. 워치를 알아보느라 그쪽을 부르는 두 프로세스(화면 · 녹음기)가 그때 함께 꺼지면 안 된다"""
    if not rec()['on']: start('first'); time.sleep(3)
    front(); time.sleep(1); ok('info'); time.sleep(3); old = P.cur; p, r = pid(PKG), pid(PKG + ':rec'); a = phone_ms(); s = rec(); n = len(s['marks']); w = []
    for _ in range(3): g = ' '.join(l.split()[0] for l in sh('ps -A -o PID,NAME').splitlines() if 'com.google.android.gms' in l or 'com.google.process' in l); w.append(len(g.split())); ok('info'); sh('kill -9 ' + g); time.sleep(5)
    sh('am force-stop com.google.android.gms'); time.sleep(4); x = rec(); t = phone_ms() - a
    check('Play 서비스가 꺼졌다 켜져도 화면과 녹음은 그대로', w[0] > 0 and pid(PKG) == p and pid(PKG + ':rec') == r and P.cur == old and x['on'] and x['cut'] == '' and len(x['marks']) == n and abs((x['total'] - s['total']) / 16 - t) < 1500, '끈 프로세스 %s, 화면 %s → %s, 녹음기 %s → %s, %.1f초 동안 %.1f초 저장 %s' % (w, p, pid(PKG), r, pid(PKG + ':rec'), t / 1000, (x['total'] - s['total']) / 16000, [y for y in deaths(a)]))
def page_settings():
    """화면 켜 두기와 폰 설정 열기"""
    r = ok('awake', {'on': True}); time.sleep(1); w = 'KEEP_SCREEN_ON' in sh('dumpsys window windows | grep -A12 MainActivity'); ok('awake', {'on': False}); check('awake', w, '')
    ok('settings', {'what': 'bat'}); time.sleep(3); t1 = top(); shot('13-settings'); front(); time.sleep(1.5); ok('settings', {'what': 'notif'}); time.sleep(3); t2 = top(); front(); time.sleep(1.5); check('settings', 'settings' in t1 and 'settings' in t2, '%s · %s' % (t1, t2))
def page_bat():
    """폰 설정에서 배터리 '제한됨'으로 둔 앱. 제한된 채로 화면에서 사라지면 요즘 폰은 녹음 서비스를 앞면에서 내린다. 제한을 풀고 앱을 열었으면, 그다음에 나가도 끊기지 않아야 한다"""
    def kept():
        """녹음 서비스를 폰이 어떻게 적어 두었나: 앞면에 있는가, 뒤에서도 마이크를 쓰게 되어 있는가"""
        o = sh('dumpsys activity services %s' % PKG); i = o.find('.RecService'); o = o[max(0, i):]; j = o.find('* ServiceRecord{'); return ' / '.join(' '.join(l.split())[:230] for l in (o[:j] if j > 0 else o).splitlines() if re.search(r'isForeground|WhileInUse|Wiu|startForegroundCount|AllowStartForeground=', l, re.I))
    def heard(sec):
        """저장된 파일의 끝 sec 초에 든 가장 큰 소리. 이어졌다고 하면서 빈 소리만 적고 있지 않은지 본다"""
        b = adb('exec-out', 'cat $(ls %s/first/*.pcm | tail -2) | tail -c %d' % (REC, sec * 32000), raw=True); x = array.array('h', b[:len(b) // 2 * 2]); return max(max(x), -min(x)) if x else 0
    front(); fed = sound_on(rec); sh('logcat -c -b main -b system; cmd appops set %s RUN_ANY_IN_BACKGROUND ignore' % PKG); time.sleep(1); b1 = ok('info')['bat']; home(); n, t = grows('first', 12); s = rec(); fact("배터리 '제한됨'일 때", 'info.bat=%s, 뒤로 간 %.0f초 동안 %.1f초 저장(끝 5초의 가장 큰 소리 %d), on=%s cut=%s' % (b1, t, n, heard(5), s['on'], s['cut'])); say('제한된 채 뒤로 감:', kept())
    sh('cmd appops set %s RUN_ANY_IN_BACKGROUND allow' % PKG); a = phone_ms(); front(); time.sleep(0.4); say('막 열림:', kept()); s = until(lambda: (lambda x: x if x['cut'] == '' else None)(rec()), 20); b2 = ok('info')['bat']; check('info.bat', b1 == 'limited' and b2 == 'ok', [b1, b2]); c = [(round((t - a) / 1000, 1), re.search(r"cut='(\w*)'", l)[1]) for t, l in logged('state on=true rid=first') if t > a]; check('앱을 열면 녹음이 이어짐', s and s['on'], '연 뒤의 끊김과 이어짐(초, 까닭) %s' % c); time.sleep(4); say('열고 조금 뒤:', kept(), '· 끝 2초의 가장 큰 소리', heard(2))
    home(); time.sleep(15); say('다시 뒤로 감:', kept()); n, t = grows('first', 10); x = rec(); f = re.search(r'ServiceRecord\{[^\n]*RecService.*?isForeground=(\w+)', sh('dumpsys activity services %s' % PKG), re.S); f = f and f[1]; h = heard(5)
    if fed and h < 300: SOUND.pop().kill(); time.sleep(1); sound_go(); time.sleep(9); say('소리를 다시 넣어 봄: %d → %d' % (h, heard(4))); h = heard(4)      # 가상 폰이 넣어 준 소리를 놓치는 일이 있다. 앱이 막힌 것이면 다시 넣어도 비어 있다
    if not check("배터리 제한을 풀고 앱을 연 뒤에는 나가도 이어짐", s and x['on'] and x['cut'] == '' and abs(n - t) < 1.5 and f == 'true' and (h >= 300 or not fed), '나가고 15초 뒤 %.1f초 동안 %.1f초 저장(끝 5초의 가장 큰 소리 %d), cut=%s, 앞면 서비스 %s' % (t, n, h, x['cut'], f)):
        print(sh("logcat -d -v epoch -b main -b system | grep -E 'ngpt|AudioPolicyService|AppOps|SensorPrivacy|RecService' | grep -v wrist | cut -c1-260 | tail -n 70")); who()
    sound_off()
def page_mics():
    """마이크 목록"""
    front(); time.sleep(1); ok('stop', {'rid': 'first'}); m = ok('mics'); check('마이크 목록', any(x['id'] == 'phone' and x['label'] == '폰 내장 마이크' and not x['ext'] for x in m), json.dumps(m, ensure_ascii=False)); ok('drop', {'rid': 'first'})
def page_info():
    """info 는 워치를 알아보는 일을 기다리지 않는다. 웹 화면은 녹음을 켜기 바로 전에도 이것을 기다리기 때문이다. Play 서비스를 얼려 답이 늦는 폰을 흉내 낸다"""
    sh('am force-stop %s; rm -f /data/data/%s/no_backup/wrist-last' % (PKG, PKG)); g = ' '.join(l.split()[0] for l in sh('ps -A -o PID,NAME').splitlines() if 'com.google.android.gms' in l); sh('kill -STOP ' + g); t = phone_ms()
    look = 'var l = []; for (var i = 0; i < 5; i++) { var a = performance.now(), x = (await T.call("info")).ok; l.push([Math.round(performance.now() - a), "watch" in x ? JSON.stringify(x.watch) : "모름"]); } return l;'
    try: open_app('localhost'); r = P.js(look); n = len(events(t))
    finally: sh('kill -CONT ' + g)
    check('워치를 아직 모르면 기다리지 않고 답함', max(x[0] for x in r) < 1500 and [x[1] for x in r] == ['모름'] * 5, '%s ms · 얼린 것 %s' % (r, g)); w = until(lambda: (lambda x: x if 'watch' in x else None)(ok('info')), 30, 2); time.sleep(1); e = events(t)[n:]; check('나중에 알게 되면 소식(state)을 보내고 info 에 넣음', w and w['watch'] is None and [x['ev'] for x in e] == ['state'], 'watch=%s, 소식 %s' % (json.dumps(w and w.get('watch', '모름')), [x['ev'] for x in e]))
    sh('am force-stop ' + PKG); open_app('localhost'); r = P.js(look); check('앱을 껐다 켜도 마지막으로 알던 답을 바로 말함', max(x[0] for x in r) < 1500 and r[0][1] == 'null', r)
def page_once():
    """'이번만 허용'으로 켠 녹음도 끝까지 가는가. 녹음 중에 폰 설정에서 허용을 거두면(폰이 앱을 통째로 끈다) 알리는가, 소리는 남는가"""
    m = 'android.permission.RECORD_AUDIO'; granted = lambda: 'granted=true' in sh('dumpsys package %s | grep "%s: granted"' % (PKG, m)); flags = lambda c: sh('pm %s-permission-flags %s %s user-set user-fixed' % (c, PKG, m))
    def begin(button):
        n = phone_ms(); res = []; js = 'return await T.start(%s);' % json.dumps({'rid': 'once', 'startAt': n, 'endAt': n + 3000000, 'until': n + 3600000, 'mic': ''})
        th = threading.Thread(target=lambda: res.append(P.js(js, 90))); th.start(); a = tap(rid=button, wait=30); th.join(60); return a, (res and res[0] or {}).get('ok', {})
    sh('am force-stop %s; pm revoke %s %s' % (PKG, PKG, m)); flags('set'); open_app(); r = ok('ask', {'what': 'mic'}); i = ok('info')['mic']; check('폰 설정에서 마이크를 꺼 두었으면 창이 뜨지 않고 no', r['state'] == 'no' and i == 'no', '%s, info.mic=%s' % (r, i))
    flags('clear'); sh('pm grant %s %s' % (PKG, m)); i = ok('info')['mic']; sh('am force-stop %s; pm revoke %s %s' % (PKG, PKG, m)); flags('clear'); open_app(); j = ok('info')['mic']; check('허용했다가 거두어진 것은 다시 물을 수 있음', i == 'ok' and j == 'ask', '%s → %s' % (i, j))
    a, s = begin('permission_allow_one_time_button'); check("'이번만 허용'으로 켜짐", a and s.get('on'), a and a['text']); time.sleep(2); home(); key('KEYCODE_SLEEP'); t, n = disk('once'); time.sleep(90); t2, n2 = disk('once'); s = rec()
    check("'이번만 허용'이어도 화면이 꺼진 동안 이어짐", s['on'] and s['cut'] == '' and granted() and abs((n2 - n) / 16 - (t2 - t)) < 1500, '%.1f초 동안 %.1f초 저장' % ((t2 - t) / 1000, (n2 - n) / 16000))
    key('KEYCODE_WAKEUP'); time.sleep(1); sh('wm dismiss-keyguard'); home(); t = phone_ms(); sh('pm revoke %s %s' % (PKG, m)); time.sleep(1); _, n = disk('once'); was = alerts(); al = until(lambda: [x for x in alerts() if x['title'] == '녹음이 멈췄습니다'] and alerts(), 130); t2 = phone_ms(); s = rec(); at = s['marks'][-1]; lost = (t - at['t'] - (n - at['o']) / 16) / 1000
    check('녹음 중에 마이크 허용을 거두면 알림', al and [x['title'] for x in al] == ['녹음이 멈췄습니다'], '%.0f초 뒤 %s, 그전에 있던 알림 %s' % ((t2 - t) / 1000, [(x['id'], x['title'], x['text']) for x in al or []], [(x['id'], x['title']) for x in was]))
    check('그때까지의 소리가 남음', not s['on'] and s['rid'] == 'once' and s['end'] == 'err' and s['total'] == n and lost < 1.5, 'end=%s total=%d 파일=%d, 거둔 때보다 %.2f초 앞까지' % (s['end'], s['total'], n, lost))
    open_app(); a, s = begin('permission_allow_foreground_only_button'); check('다시 허용하면 같은 녹음에 이어 붙음', a and s.get('on') and s['total'] >= n and [x['k'] for x in s['marks']] == ['start', 'start'], json.dumps(s, ensure_ascii=False)[:260]); ok('stop', {'rid': 'once'}); ok('drop', {'rid': 'once'})
def page_asleep():
    """새 웹뷰는 보이지 않는 웹 화면을 1분 뒤 통째로 재운다(크로미움 소스 page_scheduler_impl.cc. 이 에뮬레이터의 웹뷰 113·133판은 5분).
    여기서는 웹뷰 설정으로 1분을 흉내 내어, 재워진 동안과 깨어난 뒤에 무슨 일이 있는지 본다"""
    sh("echo '_ --enable-features=stop-in-background:DelayForBackgroundTabFreezingMills/60000' > /data/local/tmp/webview-command-line; chmod 644 /data/local/tmp/webview-command-line; am force-stop %s" % PKG); open_app()
    r = start('asleep'); check('재워질 화면에서 켜짐', 'ok' in r, r.get('err', '')); time.sleep(2); a, na = disk('asleep'); P.js('T.still = true; T.quiet = Date.now() + 85000; return 1;'); home(); h = phone_ms(); time.sleep(75)
    c = phone_ms(); RIV('cam'); time.sleep(8); RIV('off'); c2 = phone_ms(); home(); time.sleep(20); b, nb = disk('asleep'); f = phone_ms(); front(); s = state(); t = phone_ms(); r = P.js('return {life: T.life, ev: T.ev, beat: T.beat(%d, %d)};' % (h, f)); g = lambda x: round((x - h) / 1000, 1)
    fact('재워진 동안 웹 화면의 시계', json.dumps(r['beat'])); fact('재워지고 깨어난 때(홈으로 나간 때부터 초)', '%s · 다른 앱이 마이크를 쓴 때 %s~%s · 앱을 다시 연 때 %s' % (json.dumps([[k, g(v)] for k, v in r['life']]), g(c), g(c2), g(f)))
    ev = [e for e in r['ev'] if e['ev'] == 'state' and e['t'] > h]; fact('그동안의 소식이 웹 화면에 닿은 때', json.dumps([[g(e['t']), e['cut'], e['total']] for e in ev])); fact('다시 열고 웹 화면이 답하기까지', '%.1f초' % ((t - f) / 1000))
    gap = s['marks'][-1]['t'] - (s['marks'][-2]['t'] + (s['marks'][-1]['o'] - s['marks'][-2]['o']) / 16) if len(s['marks']) > 1 else 0
    check('웹 화면이 재워져도 녹음은 이어짐', s['on'] and s['cut'] == '' and [m['k'] for m in s['marks']] == ['start', 'back'] and abs((nb - na) / 16 + gap - (b - a)) < 1500, '%.0f초 동안 %.1f초 저장, 그 사이 다른 앱에 뺏긴 시간 %.1f초' % ((b - a) / 1000, (nb - na) / 16000, gap / 1000))
    check('웹 화면이 정말 재워졌다가 깨어남', [k for k, v in r['life']].count('freeze') == 1 and [k for k, v in r['life']].count('resume') == 1, json.dumps([k for k, v in r['life']]))
    ok('stop', {'rid': 'asleep'}); ok('drop', {'rid': 'asleep'}); sh('rm -f /data/local/tmp/webview-command-line; am force-stop %s' % PKG)

def devtools(js, wait=30):
    """시험용 화면이 아닌 곳에 묻는 길(시험판은 USB 디버깅이 켜진 폰에서만 이 길을 연다)"""
    adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid(PKG))
    u = [x for x in json.loads(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=10).read()) if x.get('type') == 'page'][0]['webSocketDebuggerUrl']
    s = socket.create_connection(('127.0.0.1', 9333), wait); f = s.makefile('rb')
    s.sendall(('GET %s HTTP/1.1\r\nHost: 127.0.0.1:9333\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n' % (urllib.parse.urlparse(u).path, base64.b64encode(os.urandom(16)).decode())).encode())
    while f.readline().strip(): pass
    b = json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': js, 'awaitPromise': True, 'returnByValue': True}}).encode(); m = os.urandom(4)
    s.sendall(b'\x81' + (bytes([128 | len(b)]) if len(b) < 126 else bytes([254]) + struct.pack('>H', len(b))) + m + bytes(c ^ m[i % 4] for i, c in enumerate(b)))
    while True:
        h = f.read(2); n = h[1] & 127; n = struct.unpack('>H', f.read(2))[0] if n == 126 else struct.unpack('>Q', f.read(8))[0] if n == 127 else n; d = json.loads(f.read(n) or b'{}')
        if d.get('id') == 1: s.close(); return d['result']['result'].get('value')

def page_live():
    """아이콘을 눌러 켠 것과 같다: 진짜 주소가 열리고 다리가 들어가는가. 누가 쓰는 화면인지 알 수 있는 글과 그림은 남기지 않는다"""
    sh('am force-stop %s; rm -f /data/data/%s/shared_prefs/trial.xml' % (PKG, PKG))       # 가상 폰의 시험판은 시험 주소를 기억한다(Variant.last). 처음 깐 것처럼 지우고 연다
    sh('am start -W -n %s -a android.intent.action.MAIN -c android.intent.category.LAUNCHER' % ACT); js = '(async function () { if (!window.NGNative || document.readyState !== "complete") return null; var i = await NGNative.call("info"), s = await NGNative.call("state"); return {at: location.origin + location.pathname, v: NGNative.v, os: NGNative.os, ver: i.ver, mic: i.mic, on: s.on, secure: isSecureContext, sw: !!navigator.serviceWorker, app: !!document.querySelector("#app, main, body > div"), len: document.body.innerText.length > 20}; })()'
    def look():
        try: return devtools(js)
        except Exception as e: say('아직', repr(e)[:100])
    r = until(look, 60, 2); check('진짜 주소가 열리고 다리가 들어감', r and r['at'] == 'https://wellnessmode.github.io/Golf_PT_collabo/pt/' and r['os'] == 'android' and r['len'] and not find(ui(), '다시 시도'), json.dumps(r, ensure_ascii=False))

# ---------------------------------------------------------------- 돌리기

def page_noweb():
    """웹뷰가 꺼져 있거나 바뀌는 중이면 안내가 나오고, 고친 뒤 앱으로 돌아오면 저절로 열린다"""
    m = re.search(r'Current WebView package[^(]*\(name, version\): \(([\w.]+),', sh('dumpsys webviewupdate')); w = m and m[1]
    if not w: fact('웹뷰가 없을 때', '웹뷰의 이름을 알 수 없음'); return
    sh('am force-stop ' + PKG); say(w, sh('pm disable ' + w)); time.sleep(3); sh("am start -W -n %s -d 'http://localhost:%d/selftest.html?run=1'" % (ACT, PORT)); time.sleep(4); u = [n['text'] for n in ui() if n.get('text')]; shot('14-noweb'); old = P.cur
    say(sh('pm enable ' + w)); until(lambda: 'Current WebView package (name, version): (%s' % w in sh('dumpsys webviewupdate'), 30, 1); time.sleep(2)
    if 'Android System WebView 를 업데이트하세요' not in u: fact('웹뷰가 없을 때', '이 에뮬레이터에서는 웹뷰를 끌 수 없음 %s' % u[:3]); return
    home(); front(); p = P.fresh(old, 30); time.sleep(1); check('웹뷰가 돌아온 뒤 앱으로 오면 저절로 열림', p and not find(ui(), 'Android System WebView 를 업데이트하세요'), u[:2])

def main():
    global OUT
    a = sys.argv[1:]; what = a[0] if a else 'keep'; minutes = float(a[a.index('--min') + 1]) if '--min' in a else 5.4; OUT = a[a.index('--out') + 1] if '--out' in a else 'out'
    if '--only' in a: ONLY[:] = a[a.index('--only') + 1].split(',')
    os.makedirs(OUT, exist_ok=True); prepare(grant=what != 'page')
    try: {'keep': lambda: keep(minutes), 'cut': cut, 'page': page, 'old': old}[what]()
    except Exception as e:
        import traceback; traceback.print_exc(); check('끝까지 돎', False, repr(e))
        stuck()
    print('\n==== 앱 기록 ====\n' + sh('logcat -d -s ngpt:* rival:* AndroidRuntime:E 2>/dev/null | grep -v beginning | cut -c1-200 | tail -70'))
    crash = sh('logcat -d -b crash'); mine = 'Process: ' + PKG in crash or '>>> ' + PKG in crash; hang = sh('logcat -d -s ActivityManager:E | grep "ANR in kr.nationalgym" | head -5')
    print('\n==== 프로세스가 꺼진 기록(시험이 끈 것도 들어 있다) ====\n' + '\n'.join(['%d %s' % x for x in deaths()] + exits()))
    check('앱이 스스로 죽거나 멎은 적이 없음', not mine and not hang, (crash[:6000] if mine else '') + hang)
    bad = [r for r in results if r[0] is False]
    print('\n==== %s · API %d · 통과 %d · 실패 %d ====' % (what, API, sum(1 for r in results if r[0]), len(bad)))
    for o, n, d in results: print({True: '통과', False: '실패', None: '잰 값'}[o], '|', n, '|', d)
    return 1 if bad else 0

if __name__ == '__main__': sys.exit(main())
