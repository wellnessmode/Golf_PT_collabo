#!/usr/bin/env python3
"""시뮬레이터 시험을 돕는 맥 쪽 서버. 시험 화면을 내주고, 시험(XCUITest)이 시키는 일을 화면과 맥에서 한다.
쓰는 법: python3 native/ios/tests/server.py <시뮬레이터 UDID> <결과 폴더> [포트]

화면:  GET /t/…            이 폴더의 파일      GET /next · POST /done   화면이 할 일과 답     POST /tick  화면이 살아 있다는 소식
시험:  POST /run?wait=초   화면에서 돌릴 글    GET /disk?rid=           밖에서 본 녹음 파일의 길이
       GET /wave?rid=      정해진 소리(500Hz)가 한 샘플도 빠지지 않았는지    GET /ticks  화면이 멎은 때    GET /probe  앱의 기록
       POST /do?w=…        맥에서 할 일(시뮬레이터 다루기)                   POST /say   작업 기록에 한 줄"""
import array, base64, glob, json, math, operator, os, plistlib, queue, re, select, shutil, socket, subprocess, sys, threading, time, unicodedata, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
UDID, OUT = sys.argv[1], sys.argv[2]
PORT = int(sys.argv[3]) if len(sys.argv) > 3 else 8088
APP = 'kr.nationalgym.pt'
os.makedirs(OUT, exist_ok=True)
jobs, results, seq, lock, ticks = queue.Queue(), {}, [0], threading.Lock(), []
home, extra = [None], {}
COS, SIN = [math.cos(2 * math.pi * k / 32) for k in range(320)], [math.sin(2 * math.pi * k / 32) for k in range(320)]

def say(*a):
    s = '%s NG %s' % (time.strftime('%H:%M:%S'), ' '.join(str(x) for x in a))
    print(s, flush=True)
    with open(os.path.join(OUT, 'say.log'), 'a', encoding='utf-8') as f: f.write(s + '\n')

def sim(*a, timeout=60):
    p = subprocess.run(['xcrun', 'simctl', *a], capture_output=True, text=True, timeout=timeout)
    return p.returncode, (p.stdout + p.stderr).strip()

def data():
    if not home[0] or not os.path.isdir(home[0]):
        c, o = sim('get_app_container', UDID, APP, 'data')
        if c: raise RuntimeError(o)
        home[0] = o.splitlines()[-1]
    return home[0]

def rec(rid): return os.path.join(data(), 'Library/Application Support/rec', os.path.basename(rid))

def disk(rid):
    """소리 파일의 크기만 보고 센 길이(앱에 묻지 않는다)"""
    d, total, files, log = rec(rid), 0, 0, []
    for f in glob.glob(d + '/*.pcm'):
        o, n = int(os.path.basename(f)[:-4]), os.path.getsize(f) // 2
        total = max(total, o + n); files += 1
    try: log = [json.loads(x) for x in open(d + '/log', encoding='utf-8') if x.strip()]
    except (OSError, ValueError): pass
    new = max([os.path.getmtime(f) for f in glob.glob(d + '/*.pcm')] or [0])
    # 마이크가 건네지 않은 소리(ms): 앱이 받은 조각마다 붙어 온 시각을 이어 보고 적은 것. 시험하는 맥이 멎으면 시뮬레이터의 소리 장치도 건너뛴다.
    try: skip = sum(int(x) for x in re.findall(r'소리가 -?\d+ms 빠짐, 모두 (-?\d+)ms', open(os.path.join(data(), 'Documents/probe.log'), encoding='utf-8').read()))
    except OSError: skip = 0
    return {'skip': skip, 'total': total, 'files': files, 'marks': [x for x in log if 'k' in x], 'now': int(time.time() * 1000), 'age': round(time.time() - new, 2) if new else None, 'there': os.path.isdir(d)}

def wave(rid):
    """500Hz 물결은 32샘플마다 똑같이 되풀이된다. 조금이라도 빠지거나 겹치면 그 자리에서 물결이 어긋난다."""
    s = array.array('h')
    for f in sorted(glob.glob(rec(rid) + '/*.pcm')):
        b = open(f, 'rb').read(); s.frombytes(b[:len(b) // 2 * 2])
    n, bad, first, prev, seen, known = len(s), 0, None, None, 0, 0
    # 0.1초마다 물결의 위상을 재어 앞의 것과 견준다
    for i in range(0, n - 320, 1600):
        w = s[i:i + 320]
        re, im = sum(map(operator.mul, w, COS)), sum(map(operator.mul, w, SIN)); seen += 1
        if math.hypot(re, im) / 160 / 32768 < 0.01: prev = None; continue
        ph = math.atan2(im, re); known += 1
        if prev is not None and abs((ph - prev + math.pi) % (2 * math.pi) - math.pi) > 0.05: bad += 1; first = i if first is None else first
        prev = ph
    return {'samples': n, 'checked': seen, 'known': known, 'breaks': bad, 'firstAt': first, 'peak': max(max(s), -min(s)) if n else 0}

def quiet(since):
    """화면의 소식(1초마다)이 2.5초 넘게 끊긴 구간"""
    t = [x for x in ticks if x[0] >= since]; out = []
    for a, b in zip(t, t[1:]):
        if b[0] - a[0] > 2.5: out.append([round(a[0] - since, 1), round(b[0] - since, 1), a[2]])
    return {'n': len(t), 'gaps': out, 'last': round(time.time() - t[-1][0], 1) if t else None, 'span': round(time.time() - since, 1)}

def used():
    """프로세스마다 지금까지 쓴 처리 시간(초), 이름, 차지한 기억(MB)"""
    d = {}
    for x in subprocess.run(['ps', '-Ao', 'pid=,rss=,time=,comm='], capture_output=True, text=True).stdout.splitlines():
        pid, m, t, name = (x.split(None, 3) + [''])[:4]; v = 0.0
        for y in t.replace('-', ':').split(':'): v = v * 60 + float(y)
        d[pid] = (v, os.path.basename(name), int(m) // 1024)
    return d

def watch():
    """맥이 얼마나 바쁜가: 30초마다 처리 시간을 많이 쓴 것과 남은 기억, 맥 자체가 멎은 때(load.log)"""
    def note(s):
        with open(os.path.join(OUT, 'load.log'), 'a', encoding='utf-8') as f: f.write(time.strftime('%H:%M:%S ') + s + '\n')
    def beat():
        while True:
            t = time.time(); time.sleep(0.5)
            if time.time() - t > 2: note('맥이 %.1f초 멎음' % (time.time() - t))
    threading.Thread(target=beat, daemon=True).start()
    a, t = used(), time.time()
    while True:
        time.sleep(30)
        try:
            b, u, by = used(), time.time(), {}
            for k, (v, n, m) in b.items(): by[n] = by.get(n, 0) + max(0, v - a.get(k, (0, n))[0])
            top = sorted(by.items(), key=lambda x: -x[1])[:7]
            swap = subprocess.run(['sysctl', '-n', 'vm.swapusage', 'vm.loadavg'], capture_output=True, text=True).stdout.split()
            free = subprocess.run(['memory_pressure', '-Q'], capture_output=True, text=True).stdout.strip().split()[-1:]
            big = ' '.join('%s %d' % (n[:20], m) for v, n, m in sorted(b.values(), key=lambda x: -x[2])[:3])
            note('쓴 처리기 %d%% (%s) 짐 %s 스왑 %s 남은 기억 %s 큰 것(MB) %s' % (100 * sum(by.values()) / (u - t), ' '.join('%s %d' % (n[:24], 100 * v / (u - t)) for n, v in top), swap[-4] if len(swap) > 4 else '', swap[5] if len(swap) > 5 else '', ''.join(free), big))
            a, t = b, u
        except Exception as e: note('재지 못함 %s' % e)

def asked(secs, what, wait):
    """시스템(RunningBoard)의 기록에서 what 에 맞는 줄"""
    p = subprocess.run(['xcrun', 'simctl', 'spawn', UDID, 'log', 'show', '--last', '%ds' % secs, '--info', '--style', 'compact', '--predicate', 'process == "runningboardd" AND (%s)' % what],
                       capture_output=True, text=True, timeout=wait)
    return [x for x in p.stdout.splitlines() if re.match(r'\d{4}-\d\d-\d\d \d\d:\d\d:\d\d', x)], p.stderr.strip()[:200] if p.returncode else ''

def web():
    """지금 화면(웹)을 그리는 프로세스의 번호. 앱이 적는다(WebScreen, 시험판만). iOS 26 의 기록에는 그 프로세스가 어느 앱의 것인지 함께 적히지만 27 에는 적히지 않아 번호로 찾는다."""
    try: return (re.findall(r'^\d+ 웹 프로세스 (\d+)$', open(os.path.join(data(), 'Documents/probe.log'), encoding='utf-8').read(), re.M) or [''])[-1]
    except OSError: return ''
def named(lines, pid):
    """시스템이 그 번호의 프로세스를 부르는 이름. 상태를 적은 줄에는 번호 없이 이 이름만 있다."""
    r = re.compile(r'\[((?:[^\[\]]|\[[^\[\]]*\])+):%s\]' % pid)
    return {m[1] for m in map(r.search, lines) if m} if pid else set()
MINE = 'eventMessage CONTAINS "kr.nationalgym.pt((null))"'
STATE = re.compile(r'Calculated state for (.*?): ([\w-]+) \(role: (\w+)\)')

def board(name, secs):
    """시스템이 앱과 화면(웹) 프로세스를 어떻게 두었는지: 상태가 바뀐 때와, 앱을 깨어 있게 한 까닭. 모두 board-<번호>.log 에 넣고 줄여서 돌려준다."""
    pid = web()
    try: lines, bad = asked(secs, '(' + MINE + ' AND (eventMessage CONTAINS "Calculated state for" OR eventMessage CONTAINS "uspend" OR eventMessage CONTAINS "Acquiring assertion")) OR eventMessage CONTAINS ":%s]" OR (eventMessage CONTAINS "Calculated state for" AND eventMessage CONTAINS "WebContent")' % (pid or 'x'), 180 + secs / 10)
    except subprocess.TimeoutExpired: return '제때 읽지 못함'
    line, why, ours = {}, {}, named(lines, pid)
    for x in lines:
        t, z = x[11:19], STATE.search(x); mine = 'kr.nationalgym.pt((null))' in x
        k = re.search(r'WebKit\.(WebContent|Networking|GPU)', x)
        who = '화면(웹)' if z and z[1] in ours else {'WebContent': '화면(웹)', 'Networking': '통신', 'GPU': '그리기'}[k[1]] if k and mine else '' if k or not mine else '앱'
        if z and who:
            v = line.setdefault(who, []); y = z[2].replace('running-', '') + '/' + z[3]
            if not v or v[-1][1] != y: v.append((t, y))
        z = re.search(r'Acquiring assertion targeting \[app<.*?RBSAssertionDescriptor\| "([^"]*)', x)
        if z and not k: y = re.sub(r'\d+', '#', z[1])[:60]; why[y] = why.get(y, 0) + 1
    out = ['%s 최근 %d초 %d줄, 화면(웹) %s번' % (name, secs, len(lines), pid or '?')] + ['%s: %s' % (k, ' → '.join('%s %s' % y for y in v)) for k, v in line.items()] + ['앱을 깨어 있게 한 것: ' + ', '.join('%s %d번' % y for y in sorted(why.items(), key=lambda y: -y[1]))]
    with open(os.path.join(OUT, 'board-%d.log' % len(glob.glob(os.path.join(OUT, 'board-*.log')))), 'w', encoding='utf-8') as f: f.write('\n'.join(out) + '\n')
    return '\n   '.join(x[:900] for x in out) + (' 오류 ' + bad if bad else '')

def slept(secs):
    """지난 secs 초 가운데 시스템이 화면(웹) 프로세스를 재우기로 한 동안(초). 시뮬레이터는 실제로 재우지는 않지만 정한 것은 기록에 남는다."""
    now = time.time(); pid = web(); v = []
    for more in (60, 1500):                 # 그동안 한 번도 바뀌지 않았으면 더 앞을 보아 어떤 상태였는지 안다
        try: lines, bad = asked(secs + more, 'eventMessage CONTAINS ":%s]" OR eventMessage CONTAINS "WebContent"' % (pid or 'x'), 90 + secs / 10)
        except subprocess.TimeoutExpired: return '-1 제때 읽지 못함'
        ours = named(lines, pid)
        for x in lines:
            z = STATE.search(x)
            if z and (z[1] in ours or not ours and 'kr.nationalgym.pt((null))' in x and 'WebContent' in z[1]):
                v.append((time.mktime(time.strptime(x[:19], '%Y-%m-%d %H:%M:%S')) + float('0' + (re.match(r'\.\d+', x[19:]) or ['.0'])[0]), 'uspend' in z[2]))
        if v: break
    if not v:                               # 적는 꼴이 또 달라졌으면 고칠 수 있게 줄을 그대로 남긴다
        seen = {}
        for x in lines: seen.setdefault(re.sub(r'\b[0-9A-F]{8}-[0-9A-F-]{27}\b|0x[0-9a-fA-F]+|\d+', '#', x[24:])[:90], x[11:460])
        say('화면(웹) 프로세스 %s번의 상태를 찾지 못함. 이름 %s, 줄 %d개\n   ' % (pid or '?', sorted(ours)[:2], len(lines)) + '\n   '.join(list(seen.values())[:14])); return '-1 기록이 없음'
    a, off = now - secs, 0.0
    for (t, s), (u, _) in zip(v, v[1:] + [(now, 0)]):
        if s: off += max(0, min(u, now) - max(t, a))
    return '%.1f 바뀐 횟수 %d' % (off, sum(1 for t, s in v if t > a))

def who(secs):
    """앱을 켜고 끈 것이 누구인지: 시스템의 기록에서 그 줄만(누가 앱을 다시 켰는지 알 수 없을 때 본다)"""
    app = 'eventMessage CONTAINS "app<%s("' % APP
    try:
        p = subprocess.run(['xcrun', 'simctl', 'spawn', UDID, 'log', 'show', '--last', '%ds' % secs, '--info', '--style', 'compact', '--predicate',
                            '(process == "runningboardd" AND %s AND (eventMessage CONTAINS "launch request" OR eventMessage CONTAINS "erminat" OR eventMessage CONTAINS "xited")) OR '
                            '(process == "SpringBoard" AND %s AND (eventMessage CONTAINS "ootstrap" OR eventMessage CONTAINS "erminat" OR eventMessage CONTAINS "xited"))' % (app, app)],
                           capture_output=True, text=True, timeout=180)
    except subprocess.TimeoutExpired: return '180초 안에 읽지 못함'
    out = []
    for x in p.stdout.splitlines():
        m = re.match(r'\d{4}-\d\d-\d\d (\d\d:\d\d:\d\d\.\d)\S* +\S+ +(\w+)\S* *(.*)', x)
        if m: out.append('%s %s %s' % (m[1], m[2], re.sub(r'\b[0-9A-F]{8}-[0-9A-F-]{27}\b|0x[0-9a-fA-F]+', '#', m[3])[:420]))
    return '%d줄\n   ' % len(out) + '\n   '.join(out[-24:])

def alerts(name, secs):
    """알림 하나가 맡겨진 때부터 사라질 때까지 시스템이 적은 것(무엇을 기다리는지 본다). 모두 alerts.log 에 넣는다."""
    what = ' OR '.join(['subsystem CONTAINS[c] "%s"' % x for x in ('notif', 'banner', 'donotdisturb')] + ['eventMessage CONTAINS[c] "%s"' % x for x in ('banner', 'notification')] + ['(eventMessage CONTAINS "kr.nationalgym.pt" AND process != "runningboardd")'])
    try: p = subprocess.run(['xcrun', 'simctl', 'spawn', UDID, 'log', 'show', '--last', '%ds' % secs, '--info', '--debug', '--style', 'compact', '--predicate', what], capture_output=True, text=True, timeout=110)
    except subprocess.TimeoutExpired: return '110초 안에 읽지 못함'
    out = [re.sub(r'\b([0-9A-F]{4})[0-9A-F]{4}-[0-9A-F-]{27}\b', r'\1', x[11:])[:700] for x in p.stdout.splitlines() if re.match(r'\d{4}-\d\d-\d\d \d\d:', x)]
    with open(os.path.join(OUT, 'alerts.log'), 'a', encoding='utf-8') as f: f.write('=== %s\n' % name + '\n'.join(out) + '\n')
    return '%d줄' % len(out)

def files():
    """앱이 폰에 둔 것: 녹음과 사본의 크기, 그리고 iCloud 백업에서 빠지는 표시가 붙은 폴더(회원 자료가 백업으로 나가는지 본다)"""
    lib = os.path.join(data(), 'Library'); out = []
    for d in ('rec', 'keep'):
        a = [(os.path.relpath(f, lib + '/Application Support'), os.path.getsize(f)) for f in sorted(glob.glob(lib + '/Application Support/' + d + '/**', recursive=True)) if os.path.isfile(f)]
        out.append('%s %d개 %d바이트 %s' % (d, len(a), sum(n for f, n in a), a[-4:]))
    for top in ('Application Support/rec', 'Application Support/keep', 'WebKit', 'Caches/WebKit'):
        for r, ds, fs in os.walk(os.path.join(lib, top)):
            if r[len(lib):].count('/') > 6: ds[:] = []
            x = subprocess.run(['xattr', r], capture_output=True, text=True).stdout.split(); rel = re.sub(r'[\w-]{30,}', '#', os.path.relpath(r, lib))
            if any('ackup' in y for y in x): out.append('백업에서 빠짐: %s (%s)' % (rel, ' '.join(y for y in x if 'ackup' in y))); ds[:] = []
            elif os.path.basename(r) in ('WebKit', 'WebsiteData', 'Default', 'IndexedDB', 'LocalStorage', 'rec', 'keep', 'ServiceWorkers', 'CacheStorage'): out.append('표시 없음: ' + rel)
    return '\n   '.join(sorted(set(out), key=out.index))

def adler(b):
    """시험 화면(page.html)의 T.sum 과 같은 셈"""
    a, s = 1, 0
    for x in b: a = (a + x) % 65521; s = (s + a) % 65521
    return s * 65536 + a

def do(w, q, body):
    if w == 'launch':                    # 사람이 누른 것처럼 켜기. fresh 가 없으면 켜 둔 것을 앞으로 부른다
        return sim('launch', *(['--terminate-running-process'] if q.get('fresh') else []), UDID, q.get('app', APP), *q.get('args', '').split())[1]
    if w == 'who': return who(int(q.get('secs', 60)))
    if w == 'terminate': return sim('terminate', UDID, q.get('app', APP))[1] or 'ok'
    if w == 'kill':                      # 시스템이 앱을 갑자기 없앤 것처럼(뒷정리할 틈이 없다)
        c, o = sim('spawn', UDID, 'launchctl', 'list')
        for line in o.splitlines():
            if 'UIKitApplication:' + APP + '[' in line and line.split()[0].isdigit():
                pid = int(line.split()[0]); os.kill(pid, 9); return 'killed %d %d' % (int(time.time() * 1000), pid)
        return 'not found'
    if w == 'shot':
        f = os.path.join(OUT, os.path.basename(q['n']) + '.png')
        try: c, o = sim('io', UDID, 'screenshot', f, timeout=20)
        except subprocess.TimeoutExpired: return '20초 안에 찍지 못함'
        return 'ok' if c == 0 else o
    if w == 'crash': return json.dumps(sorted(os.path.basename(x) for x in glob.glob(os.path.expanduser('~/Library/Logs/DiagnosticReports/PTL*'))))
    if w == 'fresh':                     # 앱을 지웠다 다시 넣는다(허용을 하나도 하지 않은 처음 상태)
        try: shutil.copy(os.path.join(data(), 'Documents/cards.png'), OUT)
        except OSError: pass
        sim('uninstall', UDID, APP); home[0] = None
        c, o = sim('install', UDID, open(os.path.join(OUT, 'app'), encoding='utf-8').read().strip(), timeout=150)
        sim('privacy', UDID, 'reset', 'all', APP); return 'ok' if c == 0 else o
    if w == 'grant': return sim('privacy', UDID, 'grant', q['what'], APP)[1] or 'ok'
    if w == 'cpu':                       # 앱이 지금까지 쓴 처리 시간(초)
        return '%.2f' % sum(v for v, n, m in used().values() if n == 'PTLog')
    if w == 'files': return files()
    if w == 'alerts': return alerts(q.get('n', ''), int(q.get('secs', 20)))
    if w == 'out':                       # 앱이 저장하거나 보내려고 만들어 둔 파일: 이름, 크기, 내용의 합
        nfc = lambda s: unicodedata.normalize('NFC', s)
        a = [(os.path.basename(f), f) for f in glob.glob(data() + '/tmp/out/*/*') if nfc(f).endswith(q.get('n', ''))]
        return ' / '.join('%s %d %d%s' % (nfc(n), os.path.getsize(f), adler(open(f, 'rb').read()), '' if n == nfc(n) else ' 자모로 풀림') for n, f in a) or '없음'
    if w == 'old':                       # 나흘 전에 끝난 녹음 하나를 폰에 둔다
        d = rec(q['rid']); os.makedirs(d, exist_ok=True)
        with open(d + '/000000000000.pcm', 'wb') as f: f.write(bytes(64000))
        with open(d + '/log', 'w', encoding='utf-8') as f: f.write('{"k":"start","o":0,"t":%d}\n' % ((time.time() - 4 * 86400) * 1000))
        return 'ok'
    if w == 'now': return str(int(time.time() * 1000))
    if w == 'locked':                    # 1 = 잠김 / 화면 꺼짐
        o = sim('spawn', UDID, 'notifyutil', '-g', 'com.apple.springboard.lockstate', '-g', 'com.apple.springboard.hasBlankedScreen')[1]
        return ' '.join(x.split('springboard.')[-1] for x in o.splitlines())
    if w == 'slept': return slept(int(q.get('secs', 60)))
    if w == 'place':                     # 폰의 "파일" 앱(나의 iPhone)에 파일을 하나 둔다
        out = []
        for g in glob.glob(os.path.expanduser('~/Library/Developer/CoreSimulator/Devices/%s/data/Containers/Shared/AppGroup/*' % UDID)):
            try: name = plistlib.load(open(g + '/.com.apple.mobile_container_manager.metadata.plist', 'rb')).get('MCMMetadataIdentifier', '')
            except (OSError, ValueError): continue
            if name == 'group.com.apple.FileProvider.LocalStorage':
                os.makedirs(g + '/File Provider Storage', exist_ok=True)
                with open(g + '/File Provider Storage/' + os.path.basename(q['f']), 'wb') as f: f.write(body)
                out.append('ok')
        return ' '.join(out) or '둘 자리를 찾지 못함'
    if w == 'board': return board(q.get('n', ''), int(q.get('secs', 60)))
    if w == 'listen':
        p = int(q['p']); extra[p] = ThreadingHTTPServer(('127.0.0.1', p), H); threading.Thread(target=extra[p].serve_forever, daemon=True).start(); return 'ok'
    if w == 'unlisten': s = extra.pop(int(q['p'])); s.shutdown(); s.server_close(); return 'ok'
    if w == 'play':                      # 맥의 소리 장치로 소리를 낸다(가상 장치가 있으면 시뮬레이터의 마이크로 들어간다)
        subprocess.Popen(['afplay', os.path.join(OUT, os.path.basename(q['f']))]); return 'ok'
    return '?'

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def out(self, body, kind='application/json', code=200):
        b = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body, ensure_ascii=False)).encode()
        self.send_response(code); self.send_header('Content-Type', kind + ('; charset=utf-8' if 'text' in kind or 'json' in kind or 'javascript' in kind else ''))
        self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store'); self.end_headers()
        self.wfile.write(b)
    def gone(self):
        """상대가 연결을 끊었나"""
        try: return bool(select.select([self.connection], [], [], 0)[0]) and self.connection.recv(1, socket.MSG_PEEK) == b''
        except OSError: return True
    def both(self, body):
        u = urllib.parse.urlparse(self.path); q = dict(urllib.parse.parse_qsl(u.query)); p = u.path
        if p.startswith('/t/'):
            f = os.path.join(HERE, os.path.basename(p)); f = f if os.path.exists(f) else os.path.join(OUT, os.path.basename(p))
            if not os.path.isfile(f): return self.out({'err': 'none'}, code=404)
            if p.endswith('page.html'): say('화면을 내줌')
            kind = {'html': 'text/html', 'js': 'text/javascript', 'wav': 'audio/wav', 'mp4': 'video/mp4', 'm4a': 'audio/mp4'}.get(f.rsplit('.', 1)[-1], 'application/octet-stream')
            return self.file(f, kind)
        if p == '/next':
            # 앱이 꺼지거나 화면이 새로 떠도 앞 화면이 기다리던 자리가 한동안 남는다. 그 자리가 일을 가져가 버리지 않게 한다.
            until = time.time() + 20
            while time.time() < until and not self.gone():
                try: n, js = jobs.get(timeout=0.2)
                except queue.Empty: continue
                if n not in results: continue                     # 기다리다 그만둔 일
                if self.gone(): jobs.put((n, js)); break
                return self.out({'n': n, 'js': js})
            return self.out({})
        if p == '/done':
            j = json.loads(body); e = results.get(j['n'])
            if e: e[1] = j; e[0].set()
            return self.out({})
        if p == '/tick': ticks.append((time.time(), *body.decode().split(' ')[:2])); return self.out({})
        if p == '/run':
            with lock: seq[0] += 1; n = seq[0]
            e = [threading.Event(), None]; results[n] = e
            jobs.put((n, body.decode()))
            ok = e[0].wait(float(q.get('wait', 20))); results.pop(n, None)
            return self.out(e[1] if ok else {'err': 'timeout', 'msg': '화면이 답하지 않음'})
        if p == '/disk': return self.out(disk(q['rid']))
        if p == '/wave': return self.out(wave(q['rid']))
        if p == '/ticks': return self.out(quiet(float(q.get('since', 0)) / 1000))
        if p == '/probe':
            try: return self.out(open(os.path.join(data(), 'Documents/probe.log'), encoding='utf-8').read(), 'text/plain')
            except OSError: return self.out('', 'text/plain')
        if p == '/do': return self.out({'r': do(q.pop('w'), q, body)})
        if p == '/shot':
            with open(os.path.join(OUT, os.path.basename(q['n']) + '.png'), 'wb') as f: f.write(base64.b64decode(body))
            return self.out({})
        if p == '/say': say(body.decode()); return self.out({})
        return self.out({'err': 'none'}, code=404)
    def file(self, f, kind):
        size, r = os.path.getsize(f), self.headers.get('Range')      # 사파리 계열은 소리·영상을 조각으로 달라고 한다
        a, b = 0, size - 1
        if r and r.startswith('bytes='):
            x, y = (r[6:].split(',')[0].split('-') + [''])[:2]
            a = int(x) if x else max(0, size - int(y)); b = min(size - 1, int(y)) if x and y else size - 1
        with open(f, 'rb') as h: h.seek(a); d = h.read(b - a + 1)
        self.send_response(206 if r else 200); self.send_header('Content-Type', kind + ('; charset=utf-8' if 'text' in kind else '')); self.send_header('Accept-Ranges', 'bytes')
        if r: self.send_header('Content-Range', 'bytes %d-%d/%d' % (a, b, size))
        self.send_header('Content-Length', str(len(d))); self.end_headers(); self.wfile.write(d)
    def safe(self, body):
        try: self.both(body)
        except (BrokenPipeError, ConnectionResetError): pass
        except Exception as e:
            say('server', type(e).__name__, e)
            try: self.out({'err': 'server', 'msg': str(e)}, code=500)
            except OSError: pass
    def do_GET(self): self.safe(b'')
    def do_POST(self): self.safe(self.rfile.read(int(self.headers.get('Content-Length') or 0)))

if __name__ == '__main__':
    ThreadingHTTPServer.daemon_threads = True
    say('server', PORT, UDID)
    threading.Thread(target=watch, daemon=True).start()
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
