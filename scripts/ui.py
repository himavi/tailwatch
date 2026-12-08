#!/usr/bin/env python3
"""Tiny adb UI driver for emulator tests (inside the tw-emu container).
  ui.py texts                 list visible text / content-desc
  ui.py tap "<text>" [n]      tap the n-th element whose text or content-desc contains <text>
  ui.py shot <file.png>       screenshot to /apk/<file.png>
"""
import re, subprocess, sys, time, xml.etree.ElementTree as ET

def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True).stdout

def nodes():
    for _ in range(3):
        sh('adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1')
        raw = sh('adb shell cat /sdcard/ui.xml')
        if '<hierarchy' in raw:
            break
        time.sleep(1)
    root = ET.fromstring(raw[raw.index('<hierarchy'):])
    for n in root.iter('node'):
        label = (n.get('text') or '') or (n.get('content-desc') or '')
        b = re.findall(r'\d+', n.get('bounds') or '')
        if label and len(b) == 4:
            x1, y1, x2, y2 = map(int, b)
            yield label, ((x1 + x2) // 2, (y1 + y2) // 2), n.get('package')

cmd = sys.argv[1]
if cmd == 'texts':
    for label, c, pkg in nodes():
        print(f'{pkg} {c} {label!r}')
elif cmd == 'tap':
    want, idx = sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 0
    hits = [(l, c) for l, c, _ in nodes() if want.lower() in l.lower()]
    if len(hits) <= idx:
        print('NOT FOUND', want); sys.exit(1)
    l, (x, y) = hits[idx]
    sh(f'adb shell input tap {x} {y}')
    print('tapped', repr(l), x, y)
elif cmd == 'shot':
    sh(f'adb exec-out screencap -p > /apk/{sys.argv[2]}')
    print('saved', sys.argv[2])
