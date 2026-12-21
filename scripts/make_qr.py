#!/usr/bin/env python3
"""설비별 라벨형 QR코드 PNG 4종 생성 → work/facility-qr-demo/qr/

필요 패키지: segno, Pillow  (한글 폰트: work/fonts/Pretendard-*.otf)
실행: python3 scripts/make_qr.py
"""
import io
import os

import segno
from PIL import Image, ImageDraw, ImageFont

BASE_URL = 'https://dltkddbs785-glitch.github.io/facility-qr-demo/'

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.normpath(os.path.join(HERE, '..', 'qr'))
FONT_DIR = os.path.normpath(os.path.join(HERE, '..', '..', 'fonts'))

W, H = 600, 820
INK = '#0f172a'
SUB_BLUE = '#93c5fd'
INK_2 = '#475569'
INK_3 = '#94a3b8'
BORDER = '#cbd5e1'

TARGETS = [
    {
        'file': 'qr_TR-01.png',
        'url': BASE_URL + '?id=TR-01',
        'title': '변압기 1호기',
        'sub': 'TR-01 · 지하 1층 전기실',
        'action': '스캔하여 점검 입력',
    },
    {
        'file': 'qr_PUMP-01.png',
        'url': BASE_URL + '?id=PUMP-01',
        'title': '주 소방펌프',
        'sub': 'PUMP-01 · 지하 2층 펌프실',
        'action': '스캔하여 점검 입력',
    },
    {
        'file': 'qr_AHU-01.png',
        'url': BASE_URL + '?id=AHU-01',
        'title': '공조기 1호기',
        'sub': 'AHU-01 · 옥상 기계실',
        'action': '스캔하여 점검 입력',
    },
    {
        'file': 'qr_FAN-01.png',
        'url': BASE_URL + '?id=FAN-01',
        'title': '배기팬 1호기',
        'sub': 'FAN-01 · 옥상 기계실',
        'action': '스캔하여 점검 입력',
    },
    {
        'file': 'qr_SW-01.png',
        'url': BASE_URL + '?id=SW-01',
        'title': '수배전반 1호기',
        'sub': 'SW-01 · 지하 1층 전기실',
        'action': '스캔하여 점검 입력',
    },
    {
        'file': 'qr_dashboard.png',
        'url': BASE_URL + '?mode=dashboard',
        'title': '전체 설비 현황',
        'sub': '설비 점검 관리 · 대시보드',
        'action': '스캔하여 전체 현황 보기',
    },
]


def font(name, size):
    """Pretendard 우선, 없으면 Noto Sans CJK KR 로 대체"""
    for candidate in (
        os.path.join(FONT_DIR, 'Pretendard-' + name + '.otf'),
        os.path.join(FONT_DIR, 'Pretendard-' + name + '.ttf'),
        '/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf',
    ):
        if os.path.exists(candidate):
            return ImageFont.truetype(candidate, size)
    raise FileNotFoundError('한글 폰트를 찾을 수 없습니다: ' + name)


def qr_image(url, scale=10, border=4):
    qr = segno.make(url, error='m')
    buf = io.BytesIO()
    qr.save(buf, kind='png', scale=scale, border=border, dark=INK, light='#ffffff')
    buf.seek(0)
    return Image.open(buf).convert('RGB')


def build_label(t, path):
    img = Image.new('RGB', (W, H), '#ffffff')
    d = ImageDraw.Draw(img)

    # 바깥 테두리
    d.rounded_rectangle([10, 10, W - 10, H - 10], radius=36, outline=BORDER, width=3)

    # 상단 헤더 밴드
    d.rounded_rectangle([26, 26, W - 26, 176], radius=26, fill=INK)
    d.text((W / 2, 80), t['title'], font=font('Bold', 46), fill='#ffffff', anchor='mm')
    d.text((W / 2, 134), t['sub'], font=font('SemiBold', 25), fill=SUB_BLUE, anchor='mm')

    # QR (QR 슬롯 200~640 사이 가운데, 흰 여백은 segno border=4 로 확보)
    qr = qr_image(t['url'])
    qx = (W - qr.width) // 2
    qy = 200 + (440 - qr.height) // 2
    img.paste(qr, (qx, qy))

    # 하단 안내 문구
    d.text((W / 2, 690), t['action'], font=font('Bold', 32), fill=INK, anchor='mm')
    d.text((W / 2, 734), '카메라로 QR코드를 비춰 주세요', font=font('Medium', 21), fill=INK_2, anchor='mm')
    d.text((W / 2, 782), t['url'].replace('https://', ''), font=font('Medium', 17), fill=INK_3, anchor='mm')

    img.save(path, 'PNG', optimize=True)
    return qr.size


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for t in TARGETS:
        path = os.path.join(OUT_DIR, t['file'])
        size = build_label(t, path)
        print(f"생성: {path}  (QR {size[0]}x{size[1]}px, 라벨 {W}x{H})  URL={t['url']}")


if __name__ == '__main__':
    main()
