#!/usr/bin/env python3
"""올리는 작업의 글(tools/keys.sh · upload.sh · seal.sh · archive.sh)을 흉내 낸 애플 도구로 돌려 본다. 애플 계정도 맥도 필요 없다.
쓰는 법: python3 native/ios/tests/release.py"""
import os, plistlib, re, shutil, subprocess, sys, tempfile
IOS = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ROOT = os.path.dirname(os.path.dirname(IOS)); T = tempfile.mkdtemp(); BIN = os.path.join(T, 'bin'); os.makedirs(BIN); wrong = 0

def tool(name, text):
    p = os.path.join(BIN, name); open(p, 'w', encoding='utf-8').write('#!/usr/bin/env python3\nimport json, os, plistlib, sys\na = sys.argv[1:]\n' + text); os.chmod(p, 0o755)
def run(script, *args, **env):
    p = subprocess.run(['bash', os.path.join(IOS, 'tools', script), *args], capture_output=True, text=True, env={**os.environ, 'PATH': BIN + ':' + os.environ['PATH'], **env}); return p.returncode, p.stdout + p.stderr
def check(name, ok, seen=''):
    global wrong; wrong += not ok; print(('맞음 ' if ok else '틀림 ') + name + ('' if ok else '\n' + str(seen)[-1500:]))

# ---- 비밀값의 꼴 ----
key = subprocess.run(['openssl', 'genpkey', '-algorithm', 'EC', '-pkeyopt', 'ec_paramgen_curve:P-256'], capture_output=True, text=True).stdout.strip()       # 시험할 때마다 새로 만드는 가짜 열쇠
good = {'ASC_KEY_ID': 'ABCDE12345', 'ASC_ISSUER_ID': '01234567-89ab-cdef-0123-456789abcdef', 'ASC_KEY_P8': key, 'APPLE_TEAM_ID': 'ZYXWV98765'}
c, t = run('keys.sh', **good); check('맞는 네 값', c == 0 and '::error' not in t, t)
for name, change, says in (('빠진 값', {'ASC_KEY_P8': ''}, ['없습니다: ASC_KEY_P8']), ('서로 바꿔 넣음', {'ASC_KEY_ID': good['ASC_ISSUER_ID'], 'ASC_ISSUER_ID': good['ASC_KEY_ID']}, ['ASC_KEY_ID', 'ASC_ISSUER_ID']),
                           ('팀 이름', {'APPLE_TEAM_ID': 'Hong Gildong'}, ['APPLE_TEAM_ID']), ('잘린 열쇠', {'ASC_KEY_P8': key.splitlines()[0]}, ['ASC_KEY_P8']), ('뒤에 빈칸', {'ASC_KEY_ID': 'ABCDE12345 '}, ['ASC_KEY_ID', '빈칸'])):
    c, t = run('keys.sh', **{**good, **change}); check(name, c == 1 and all(s in t for s in says) and not any(v and v in t for v in {**good, **change}.values()), t)

# ---- 올리기 ----
tool('xcodebuild', '''
if a[0] == 'archive':
    out = a[a.index('-archivePath') + 1]; v = dict(x.split('=', 1) for x in a if '=' in x and 'generic' not in x)
    ids = {'': ('kr.nationalgym.pt', 'PTLog'), 'PlugIns/PTLive.appex': ('kr.nationalgym.pt.live', 'PTLive'), 'Watch/PTWatch.app': ('kr.nationalgym.pt.watchkitapp', 'PTWatch')}
    if os.environ.get('FACE'): ids['Watch/PTWatch.app/PlugIns/PTFace.appex'] = ('kr.nationalgym.pt.watchkitapp.face', 'PTFace')
    for sub, (i, exe) in ids.items():
        d = os.path.join(out, 'Products/Applications/PTLog.app', sub); os.makedirs(d, exist_ok=True); open(os.path.join(d, exe), 'w').write('x')
        plistlib.dump({'CFBundleIdentifier': i, 'CFBundleShortVersionString': '1.0.0', 'CFBundleVersion': v['CURRENT_PROJECT_VERSION'], 'DTPlatformVersion': os.environ.get('SDK', '26.5'), 'WKAppBoundDomains': []}, open(os.path.join(d, 'Info.plist'), 'wb'))
    print('** ARCHIVE SUCCEEDED **')
else:
    if oct(os.stat(a[a.index('-authenticationKeyPath') + 1]).st_mode & 0o777) != '0o600': sys.exit('열쇠 파일을 남이 읽을 수 있음')
    t = os.environ.get('SAYS'); print(t or 'Uploaded PTLog\\n** EXPORT SUCCEEDED **'); sys.exit(70 if t else 0)
''')
def upload(says='', more=''):
    w = tempfile.mkdtemp(dir=T); os.makedirs(w + '/PTLog.xcdistributionlogs')
    if more: open(w + '/PTLog.xcdistributionlogs/IDEDistributionProvisioning.log', 'w').write(more)
    c, t = run('upload.sh', '/nowhere/PTLog.xcarchive', '12.1', **good, RUNNER_TEMP=w, TMPDIR=w, SAYS=says, NG_NOW='1798761600'); return c, t, not os.path.exists(w + '/key.p8')      # 2027-01-01 00:00 UTC
c, t, gone = upload(); check('올린 뒤 두 날짜를 말함', c == 0 and gone and '::notice' in t and '4월 1일쯤부터 열리지' in t and '3월 2일까지' in t and '수업이 모두 끝난 뒤' in t, t)
c, t, gone = upload('something went wrong without the usual word'); check('까닭의 꼴이 낯설어도 보임', c == 1 and gone and 'something went wrong' in t and '네 값을 맞는 칸에' in t and 'developer.apple.com/account' in t, t)
c, t, _ = upload('error: exportArchive No signing certificate\n** EXPORT FAILED **', '{\n "status" : "403",\n "code" : "FORBIDDEN_ERROR",\n "detail" : "This request is forbidden",\n "secret" : "zzz"\n}'); check('따로 적힌 애플의 답도 보임', c == 1 and 'FORBIDDEN_ERROR' in t and 'request is forbidden' in t and 'zzz' not in t, t)
c, t, _ = upload('error: Team "Hong Gildong" does not have permission\nerror: Your team "Hong Gildong" has none\nerror: Apple Distribution: Hong Gildong (ABCDE12345) is bad', '"detail" : "Team \\"Hong\\" and Apple Distribution: Hong Gildong (ABCDE12345)"'); check('이름을 가림', c == 1 and 'Gildong' not in t and 'does not have permission' in t, t)

# ---- 만들고 권한 붙이기 ----
tool('codesign', '''
t = a[-1]; note = os.environ['NOTE']
if '--verify' in a: sys.exit(int(os.environ.get('BROKEN', 0)))
if '-d' in a: p = os.path.join(t, '.rights'); sys.stdout.write(open(p).read() if os.path.exists(p) else ''); sys.exit()
e = a[a.index('--entitlements') + 1] if '--entitlements' in a else ''; open(note, 'a').write(os.path.basename(t) + ' ' + os.path.basename(e) + '\\n')
if e and not os.environ.get('LOST'): open(os.path.join(t, '.rights'), 'w').write(open(e).read())
''')
tool('plutil', '''
if a[0] == '-extract': v = plistlib.load(open(a[-1], 'rb'))[a[1]]; print(json.dumps(v) if a[2] == 'json' else v)
if a[0] == '-insert': d = plistlib.load(open(a[-1], 'rb')); d[a[1]] = int(a[3]); plistlib.dump(d, open(a[-1], 'wb'))
'''); tool('lipo', 'print("arm64")\n'); tool('xcodegen', '')
tool('date', "import time\nprint(os.environ.get('DAY', '20261226') if a == ['+%Y%m%d'] else int(time.time()))\n")
copy = os.path.join(T, 'native/ios'); shutil.copytree(IOS, copy, ignore=shutil.ignore_patterns('out', 'build*', '.build', '*.xcodeproj', 'PTLog.xcarchive')); real, IOS = IOS, copy
def archive(**env):
    note = os.path.join(T, 'note'); open(note, 'w').close(); out = os.path.join(T, 'x/PTLog.xcarchive')
    c, t = run('archive.sh', out, '7.1', NOTE=note, **env); return c, t, open(note).read().split('\n')[:-1], os.path.join(out, 'Products/Applications/PTLog.app/Info.plist')
c, t, n, p = archive(); check('묶음 만들기', c == 0 and '묶음 확인됨' in t and n == ['PTLive.appex ', 'PTWatch.app ', 'PTLog.app PTLog.entitlements'] or c == 0 and sorted(n) == sorted(['PTLive.appex ', 'PTWatch.app ', 'PTLog.app PTLog.entitlements']) and n[-1].startswith('PTLog.app'), t + str(n))
check('만든 때가 들어감', plistlib.load(open(p, 'rb')).get('NGBuilt', 0) > 1_700_000_000); check('묶음마다 만든 도구를 보임', t.count('만든 도구 26.5') == 3, t)
c, t, n, _ = archive(BROKEN='1'); check('봉한 것이 맞지 않으면 멈춤', c != 0 and '묶음 확인됨' not in t, t)
c, t, n, _ = archive(LOST='1'); check('권한이 빠지면 멈춤', c != 0 and '권한이 파일과 다릅니다' in t, t)
c, t, n, _ = archive(DAY='20270301'); check('2027년 3월부터 옛 도구면 멈춤', c != 0 and '도구가 오래되었습니다' in t, t)
c, t, n, _ = archive(DAY='20270301', SDK='27.2'); check('새 도구면 지나감', c == 0, t)
r = os.path.join(copy, 'Watch/PTWatch.entitlements'); shutil.copy(os.path.join(copy, 'App/PTLog.entitlements'), r)
c, t, n, _ = archive(); check('project.yml 에 적지 않은 권한 목록이 있으면 멈춤', c != 0 and '권한 목록의 수' in t, t)
y = open(os.path.join(copy, 'project.yml'), encoding='utf-8').read(); open(os.path.join(copy, 'project.yml'), 'w', encoding='utf-8').write(y.replace('        INFOPLIST_FILE: Watch/Info.plist\n', '        INFOPLIST_FILE: Watch/Info.plist\n        CODE_SIGN_ENTITLEMENTS: Watch/PTWatch.entitlements\n'))
c, t, n, _ = archive(FACE='1'); check('워치 앱의 권한과 그 안의 것까지 봉함', c == 0 and 'PTWatch.app PTWatch.entitlements' in n and n.index('PTFace.appex ') < n.index('PTWatch.app PTWatch.entitlements'), t + str(n))
os.remove(os.path.join(copy, 'Watch/PrivacyInfo.xcprivacy')); p = subprocess.run([sys.executable, os.path.join(copy, 'tools/check.py')], capture_output=True, text=True); check('까닭을 적지 않은 기능이 있으면 멈춤', p.returncode == 1 and 'Watch/PrivacyInfo' in p.stdout, p.stdout + p.stderr)

# ---- 올리는 작업과 안내의 글 ----
flow, guide = (open(os.path.join(ROOT, f), encoding='utf-8').read() for f in ('.github/workflows/native-ios-release.yml', 'native/ios/올리기.md'))
check('올리지 않았으면 그렇다고 말함', re.search(r"if: inputs\.what != 'TestFlight 에 올리기'\n\s+run: echo \"::warning title=애플에는 올리지 않았습니다", flow) is not None)
check('안내에 새 약관을 보는 곳', 'https://developer.apple.com/account' in guide.split('## 7.')[1])
check('안내에 고장의 세 모습과 문의하는 곳', all(x in guide for x in ('초대 메일이 오지', '존재하지 않는다', '만료로 바뀌면', 'https://developer.apple.com/contact', '사흘', '지우지 마세요')))
shutil.rmtree(T); print(f'{wrong}가지 틀림'); sys.exit(1 if wrong else 0)
