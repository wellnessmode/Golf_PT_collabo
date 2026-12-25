#!/usr/bin/env python3
"""만든 앱 파일을 뜯어 보고, 스토어에 올릴 것에 시험용 길이나 열린 문이 없는지 본다.
쓰는 법: python3 apkcheck.py <정식판.apk> <시험판.apk>"""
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

NEED = {'INTERNET', 'ACCESS_NETWORK_STATE', 'RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MICROPHONE', 'WAKE_LOCK', 'POST_NOTIFICATIONS', 'POST_PROMOTED_NOTIFICATIONS', 'VIBRATE', 'CAMERA'}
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

rel, tri = sys.argv[1:3]
look(rel, 'kr.nationalgym.pt', '정식판'); look(tri, 'kr.nationalgym.pt.trial', '시험판')
W = ('10.0.2.2', '시험용 소리', '시험판'); h = has(rel, *W); check('정식판에 시험용 길이 없음', not h, str(h)); h = has(tri, *W); check('(견줌) 시험판에는 있음', len(h) == 3, str(h))
b = zipfile.ZipFile(rel).read('assets/bridge.js'); s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'shared', 'bridge.js'), 'rb').read(); check('다리는 native/shared/bridge.js 그대로', b == s, '%d 바이트' % len(b))
sys.exit(1 if bad else 0)
