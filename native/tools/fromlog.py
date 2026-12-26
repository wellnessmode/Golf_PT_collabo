#!/usr/bin/env python3
"""logfile.sh 가 작업 기록에 찍은 파일을 다시 꺼낸다.
쓰는 법: python3 native/tools/fromlog.py <기록 파일> <나갈 폴더>"""
import base64, os, re, sys

STAMP = re.compile(r'^\ufeff?\d{4}-\d\d-\d\dT[\d:.]+Z ?')

def main(log, out):
    os.makedirs(out, exist_ok=True)
    name, size, buf, bad = None, 0, [], 0
    for raw in open(log, encoding='utf-8', errors='replace'):
        line = STAMP.sub('', raw).strip()
        if line.startswith('NGFILE-BEGIN '):
            p = line.split(' ')
            if len(p) < 3 or not p[-1].isdigit(): continue          # 명령을 그대로 보여 준 줄
            name, size, buf = ' '.join(p[1:-1]), int(p[-1]), []
        elif line.startswith('NGFILE-END ') and name:
            safe = re.sub(r'[^A-Za-z0-9._-]', '_', os.path.basename(name)) or 'file'
            data = base64.b64decode(''.join(buf))
            ok = len(data) == size; bad += not ok
            open(os.path.join(out, safe), 'wb').write(data)
            print(('%s %d' if ok else '%s %d (크기가 다름: 적힌 값 ' + str(size) + ')') % (safe, len(data)))
            name = None
        elif name:
            buf.append(re.sub(r'[^A-Za-z0-9+/=]', '', line))
    return 1 if bad else 0

if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    sys.exit(main(sys.argv[1], sys.argv[2]))
