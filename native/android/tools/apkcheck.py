#!/usr/bin/env python3
"""만든 앱 파일을 뜯어 보고, 스토어에 올릴 것에 시험용 길이나 열린 문이 없는지 본다.
쓰는 법: python3 apkcheck.py <정식판.apk> <시험판.apk> [<워치 정식판.apk> <워치 시험판.apk>]"""
import os, re, subprocess, sys, zipfile

bt = os.path.join(os.environ['ANDROID_HOME'], 'build-tools'); AAPT = os.path.join(bt, sorted(d for d in os.listdir(bt) if re.fullmatch(r'36\.\d+\.\d+', d))[-1], 'aapt2')
bad = 0
def check(n, ok, d=''):
    global bad; bad += not ok; print('[통과]' if ok else '[실패]', n, '·', d)

def tree(apk):
    """매니페스트를 [(깊이, 이름, {속성})] 로"""
    out = []
    for l in subprocess.run([AAPT, 'dump', 'xmltree', '--file', 'AndroidManifest.xml', apk], stdout=subprocess.PIPE, check=True).stdout.decode().splitlines():
        m = re.match(r'( *)E: ([\w-]+)', l)
        if m: out.append((len(m[1]), m[2], {})); continue
        m = re.match(r' *A: (?:\S*:)?(\w+)(?:\(0x\w+\))?=(?:"([^"]*)"|(\S+))', l)
        if m and out: out[-1][2][m[1]] = m[2] if m[2] is not None else m[3]
    return out

NEED = {'INTERNET', 'ACCESS_NETWORK_STATE', 'RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MICROPHONE', 'WAKE_LOCK', 'RECEIVE_BOOT_COMPLETED', 'POST_NOTIFICATIONS', 'POST_PROMOTED_NOTIFICATIONS', 'VIBRATE', 'CAMERA'}
def look(apk, pkg, name):
    t = tree(apk); one = lambda n: [x[2] for x in t if x[1] == n]
    m, a = one('manifest')[0], one('application')[0]
    print('--', name, os.path.getsize(apk), '바이트', m.get('package'), m.get('versionName'), m.get('versionCode'))
    check(name + ': 이름', m['package'] == pkg, m['package'])
    parts = [(k, x) for k in ('activity', 'activity-alias', 'service', 'receiver', 'provider') for x in one(k)]
    op = [x['name'] for k, x in parts if x.get('exported') == 'true']; check(name + ': 밖에 열린 것은 첫 화면뿐', op == ['kr.nationalgym.pt.MainActivity'], '열린 것 %s / 모두 %s' % (op, [x['name'].split('.')[-1] for _, x in parts]))
    p = {x['name'].replace('android.permission.', '') for x in one('uses-permission')}; own = {x for x in p if x.startswith(pkg)}; check(name + ': 허용 목록', p - own == NEED, '더 있는 것 %s, 없는 것 %s' % (sorted(p - own - NEED), sorted(NEED - p)))
    check(name + ': 백업하지 않음', a.get('allowBackup') == 'false' and 'dataExtractionRules' in a and 'fullBackupContent' in a)
    check(name + ': 디버거가 붙지 않음', a.get('debuggable') != 'true')
    s = [x for x in one('service') if x['name'].endswith('RecService')][0]; check(name + ': 녹음 서비스', int(s['foregroundServiceType'], 16) == 0x80 and s.get('stopWithTask') == 'false' and s.get('process') == ':rec', str(s))
    u = one('uses-sdk')[0]; check(name + ': 판', u['minSdkVersion'] == '29' and u['targetSdkVersion'] == '36', str(u))

def has(apk, *words):
    z = zipfile.ZipFile(apk); hit = {}
    for n in z.namelist():
        b = z.read(n)
        for w in words:
            if w.encode() in b or w.encode('utf-16-le') in b: hit.setdefault(w, []).append(n)
    return hit

def cert(apk):
    o = subprocess.run([AAPT.replace('aapt2', 'apksigner'), 'verify', '--print-certs', apk], stdout=subprocess.PIPE).stdout.decode(); return (re.search(r'SHA-256 digest: (\w+)', o) or [0, ''])[1]
WNEED = {'POST_NOTIFICATIONS', 'VIBRATE', 'WAKE_LOCK'}
def watch(apk, pkg, name, phone, more=()):
    t = tree(apk); one = lambda n: [x[2] for x in t if x[1] == n]
    m, a = one('manifest')[0], one('application')[0]; f = {k: v for _, k, v in tree(phone) if k in ('manifest', 'uses-sdk')}
    print('--', name, os.path.getsize(apk), '바이트', m.get('package'), m.get('versionName'), m.get('versionCode'))
    check(name + ': 폰 앱과 이름 · 서명 · 판이 같고 번호는 다름', m['package'] == pkg == f['manifest']['package'] and m['versionName'] == f['manifest']['versionName'] and int(m['versionCode']) == 1000000 + int(f['manifest']['versionCode']) and cert(apk) == cert(phone) != '', '%s %s' % (m['versionCode'], cert(apk)[:16]))
    parts = [(k, x) for k in ('activity', 'activity-alias', 'service', 'receiver', 'provider') for x in one(k)]; op = {x['name'].split('.')[-1] for k, x in parts if x.get('exported') == 'true'}
    check(name + ': 밖에 열린 것', op == {'WatchActivity', 'Ear', *more}, '열린 것 %s / 모두 %s' % (sorted(op), [x['name'].split('.')[-1] for _, x in parts]))
    p = {x['name'].replace('android.permission.', '') for x in one('uses-permission')}; own = {x for x in p if x.startswith(pkg)}; check(name + ': 허용 목록', p - own == WNEED, '더 있는 것 %s, 없는 것 %s' % (sorted(p - own - WNEED), sorted(WNEED - p)))
    check(name + ': 백업하지 않음 · 디버거가 붙지 않음', a.get('allowBackup') == 'false' and 'dataExtractionRules' in a and 'fullBackupContent' in a and a.get('debuggable') != 'true')
    u = one('uses-sdk')[0]; ft = [x for x in one('uses-feature') if x.get('name') == 'android.hardware.type.watch']; check(name + ': 워치 앱(Wear OS 3부터)', u['minSdkVersion'] == '30' and u['targetSdkVersion'] == '36' and ft and ft[0].get('required') != 'false', '%s %s' % (u, ft))
    r = subprocess.run([AAPT, 'dump', 'resources', apk], stdout=subprocess.PIPE).stdout.decode(); i = r.find('array/android_wear_capabilities'); check(name + ': 폰이 찾는 이름표', i > 0 and 'ngpt_watch' in r[i:i + 300], ' '.join(r[i:i + 160].split()) if i > 0 else '없음: ' + ' '.join(re.findall(r'resource 0x\w+ (\S+)', r)))

rel, tri = sys.argv[1:3]
look(rel, 'kr.nationalgym.pt', '정식판'); look(tri, 'kr.nationalgym.pt.trial', '시험판')
W = ('10.0.2.2', '시험용 소리', '시험판'); h = has(rel, *W); check('정식판에 시험용 길이 없음', not h, str(h)); h = has(tri, *W); check('(견줌) 시험판에는 있음', len(h) == 3, str(h))
b = zipfile.ZipFile(rel).read('assets/bridge.js'); s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'shared', 'bridge.js'), 'rb').read(); check('다리는 native/shared/bridge.js 그대로', b == s, '%d 바이트' % len(b))
if len(sys.argv) > 4:
    wr, wt = sys.argv[3:5]; watch(wr, 'kr.nationalgym.pt', '워치 정식판', rel); watch(wt, 'kr.nationalgym.pt.trial', '워치 시험판', tri, ['Feed'])
    check('워치 정식판에 시험용 입구가 없음', not has(wr, 'feed word', 'wear.Feed') and has(wt, 'wear.Feed'), str(has(wr, 'wear.Feed')))
sys.exit(1 if bad else 0)
