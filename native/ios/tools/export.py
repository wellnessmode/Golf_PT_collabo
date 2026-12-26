#!/usr/bin/env python3
"""올릴 때 쓰는 설정(xcodebuild -exportOptionsPlist). 뜻은 xcodebuild -help 의 끝부분에 있다.
쓰는 법: python3 native/ios/tools/export.py <팀 ID> upload|export <나올 파일>"""
import plistlib, sys
team, to, out = sys.argv[1:4]
plistlib.dump({
    'method': 'app-store-connect', 'destination': to,       # upload = 애플에 바로 올린다
    'signingStyle': 'automatic', 'teamID': team,            # 애플이 보관하는 인증서로 서명한다
    'manageAppVersionAndBuildNumber': False,                # 판 번호는 작업 번호로 우리가 정한다
    'uploadSymbols': True,
}, open(out, 'wb'))
