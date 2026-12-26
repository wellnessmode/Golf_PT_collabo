#!/usr/bin/env python3
"""만들기 전에 보는 것: 시험판과 출시판의 Info.plist 는 시험용 주소만 달라야 한다. 시험 도구는 출시판에 들어가지 않아야 한다."""
import glob, os, plistlib, re, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load = lambda p: plistlib.load(open(os.path.join(here, p), 'rb'))
rel, dbg, bad = load('App/Info.plist'), load('App/Info-Debug.plist'), []
if dbg.pop('NSAppTransportSecurity', None) != {'NSAllowsLocalNetworking': True}: bad.append('시험판의 NSAppTransportSecurity 가 다름')
if dbg.get('WKAppBoundDomains') != rel.get('WKAppBoundDomains', []) + ['localhost']: bad.append('WKAppBoundDomains 는 localhost 만 달라야 함')
dbg['WKAppBoundDomains'] = rel['WKAppBoundDomains']
if dbg != rel: bad.append('Info.plist 두 개가 다름: ' + ', '.join(k for k in set(rel) | set(dbg) if rel.get(k) != dbg.get(k)))
if rel['WKAppBoundDomains'] != ['wellnessmode.github.io', 'pt.nationalgym.kr'] or rel['UIBackgroundModes'] != ['audio', 'fetch']: bad.append('출시판의 주소나 배경 모드가 약속과 다름')
if '"%s"' % rel['BGTaskSchedulerPermittedIdentifiers'][0] not in open(os.path.join(here, 'App/AppDelegate.swift'), encoding='utf-8').read(): bad.append('깨우기의 이름이 Info.plist 와 다름(그러면 앱이 켜지자마자 꺼진다)')
for f in ('App/Probe.swift', 'Watch/Probe.swift'):
    src = open(os.path.join(here, f), encoding='utf-8').read().strip()
    if not (src.startswith('#if DEBUG') and src.endswith('#endif')): bad.append(f + ' 는 통째로 #if DEBUG 안에 있어야 함')
wat = load('Watch/Info.plist')
if wat.get('WKCompanionAppBundleIdentifier') != 'kr.nationalgym.pt' or wat.get('WKSupportsLiveActivityLaunchAttributeTypes') != []: bad.append('워치 앱의 짝이나 카드로 여는 설정이 약속과 다름')
# 애플이 까닭을 적으라고 하는 기능을 쓰면 그 묶음의 PrivacyInfo.xcprivacy 에 적혀 있어야 한다. 없으면 올린 뒤에야 ITMS-91053 으로 거절된다
api = {'UserDefaults': r'\bUserDefaults\b|@AppStorage|@SceneStorage', 'SystemBootTime': r'systemUptime|mach_absolute_time', 'DiskSpace': r'volumeAvailableCapacity|\bstatfs\(|systemFreeSize',
       'FileTimestamp': r'creationDate|modificationDate|contentModificationDateKey|\b[fl]?stat\(|attributesOfItem'}
for b, dirs in {'App': ('App', 'Shared', 'Core/Sources'), 'Live': ('Live', 'Shared'), 'Watch': ('Watch', 'Core/Sources')}.items():
    src = ''.join(open(f, encoding='utf-8').read() for d in dirs for e in ('swift', 'c', 'h', 'm') for f in glob.glob(os.path.join(here, d, '**', '*.' + e), recursive=True))
    src = re.sub(r'(?ms)^\s*#if DEBUG\b.*?^\s*#(?:endif|else)\b', '', src)          # 출시판에 들어가지 않는 것
    p = os.path.join(here, b, 'PrivacyInfo.xcprivacy'); have = {a['NSPrivacyAccessedAPIType'][len('NSPrivacyAccessedAPICategory'):] for a in load(p)['NSPrivacyAccessedAPITypes']} if os.path.exists(p) else set()
    lack = {k for k, r in api.items() if re.search(r, src)} - have
    if lack: bad.append(f'{b}/PrivacyInfo.xcprivacy 에 까닭이 없음: ' + ', '.join(sorted(lack)))
print('\n'.join(bad) or 'Info.plist 확인됨'); sys.exit(1 if bad else 0)
