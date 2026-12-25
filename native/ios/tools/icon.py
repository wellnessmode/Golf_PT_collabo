#!/usr/bin/env python3
"""홈 화면 아이콘을 만든다. 지금 쓰는 pt/icons/apple-touch-icon.png 와 같은 모양을 1024 크기로 다시 그린다.
쓰는 법: python3 native/ios/tools/icon.py   (Pillow 필요. 모양을 바꿀 때만 다시 돌린다)"""
import json, os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N, S = 1024, 4
BACK, ORANGE, WHITE = (10, 10, 11), (255, 107, 0), (244, 244, 241)
# icon-512 의 자리(0~1): 왼쪽, 위, 오른쪽, 아래, 색
BOX = [(.1953, .3555, .2480, .5332, ORANGE), (.2598, .3086, .3320, .5801, ORANGE), (.3398, .4160, .6602, .4727, ORANGE),
       (.6680, .3086, .7402, .5801, ORANGE), (.7520, .3555, .8047, .5332, ORANGE), (.2598, .6758, .7402, .7168, WHITE), (.2598, .7637, .5645, .8047, WHITE)]

def draw():
    im = Image.new('RGB', (N * S, N * S), BACK); d = ImageDraw.Draw(im)
    f = lambda v: (.5 + (v - .5) * .925) * N * S
    for l, t, r, b, c in BOX:
        w = min(r - l, b - t) * .925 * N * S
        rad = w / 2 if c == WHITE or r - l < .06 else w * (.38 if r - l < .1 else .32)
        d.rounded_rectangle((f(l), f(t), f(r), f(b)), rad, fill=c)
    return im.resize((N, N), Image.LANCZOS)

im = draw()
for where, plat in (('App', 'ios'), ('Watch', 'watchos')):
    base = os.path.join(HERE, where, 'Assets.xcassets'); icon = os.path.join(base, 'AppIcon.appiconset'); os.makedirs(icon, exist_ok=True)
    im.save(os.path.join(icon, 'icon.png'), optimize=True)
    info = {'author': 'xcode', 'version': 1}
    json.dump({'images': [{'filename': 'icon.png', 'idiom': 'universal', 'platform': plat, 'size': '1024x1024'}], 'info': info}, open(os.path.join(icon, 'Contents.json'), 'w'), indent=2)
    json.dump({'info': info}, open(os.path.join(base, 'Contents.json'), 'w'), indent=2)
