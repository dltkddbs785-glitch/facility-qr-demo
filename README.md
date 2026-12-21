# 설비 점검 (facility-qr-demo)

설비에 붙인 QR코드를 폰으로 스캔하면 해당 설비의 점검 양식이 열리고, 저장한 점검 결과가
설비 목록·전체 점검 이력에 바로 반영되는 프로토타입입니다. KORTEK(https://kortek.netlify.app/)
스타일의 청록 헤더 + 흰색 카드 테이블 UI로 구성했습니다.

- 배포 주소: https://dltkddbs785-glitch.github.io/facility-qr-demo/
- 설비 목록: https://dltkddbs785-glitch.github.io/facility-qr-demo/?mode=dashboard
- 점검 이력: https://dltkddbs785-glitch.github.io/facility-qr-demo/?mode=history
- QR코드: https://dltkddbs785-glitch.github.io/facility-qr-demo/?mode=qr
- 설비 QR 예: https://dltkddbs785-glitch.github.io/facility-qr-demo/?id=TR-01

## 화면 / URL

| URL | 내용 |
| --- | --- |
| `?mode=dashboard` (또는 `/`) | 설비 목록 — 분야 필터(전체·기계·전기·소방·시설), 설비 테이블, 점검하기 |
| `?id=TR-01` | 변압기 1호기 점검 화면 (전기 · 변압기 · 지하 1층 전기실 · 2018년 설치) |
| `?id=PUMP-01` | 주 소방펌프 점검 화면 (소방 · 소방펌프 · 지하 2층 펌프실 · 2016년 설치) |
| `?id=AHU-01` | 공조기 1호기 점검 화면 (기계 · 공조기 · 옥상 기계실 · 2009년 설치) |
| `?id=FAN-01` | 배기팬 1호기 점검 화면 (기계 · 배기팬 · 옥상 기계실 · 2014년 설치) |
| `?id=SW-01` | 수배전반 1호기 점검 화면 (전기 · 수배전반 · 지하 1층 전기실 · 2019년 설치) |
| `?mode=history` | 전체 점검 이력 — 분야·설비·기간 필터, 엑셀(CSV) 다운로드 |
| `?mode=qr` | 설비별 QR코드 카드 (설비 5종 + 전체 설비 목록) |

기존 QR 3종(`?id=TR-01`, `?id=PUMP-01`, `?id=AHU-01`, `?mode=dashboard`)과 100% 호환되며 QR 이미지는 그대로 사용합니다.
이번에 추가한 설비(FAN-01, SW-01)의 QR 라벨은 `qr/qr_FAN-01.png`, `qr/qr_SW-01.png` 로 생성해 두었습니다.

## 기능 요약

- **설비 목록 (`?mode=dashboard`)**
  - 상단 분야 필터 탭 `전체 / 기계 / 전기 / 소방 / 시설` (건수 표시, 선택 탭 청록 밑줄)
  - 우측 보조 버튼 `QR코드`, `CSV 내보내기`, `데모 초기화`
  - 분야별 섹션 헤더 + 테이블: `설비코드 | 설비명 | 설비 종류 | 설치 위치 | 설치년도 | 최근 점검 | 결과 | 점검하기`
  - 결과 컬러: 정상 초록(`#16a34a`) · 교체 빨강(`#dc2626`) · 보수 파랑(`#2563eb`) · 주의 주황(`#d97706`)
  - 모바일에서는 각 행이 컴팩트 카드로 바뀝니다.
- **설비 점검 화면 (`?id=<설비코드>`)**
  - 설비명 제목 + 한 줄 메타(`TR-01 / 변압기 / 지하 1층 전기실 / 2018년 설치`)
  - `점검일자`(오늘 기본값) | `점검자`, `점검 결과` 4분할 버튼(정상·교체·보수·주의)
  - `구분` 드롭다운(선택 안 함·소음·누수·누유·온도이상·작동불량·노후화·기타)
  - 선택 입력인 `수치 체크`(설비별 온도/압력 기준, 기준 이탈 시 즉시 경고 표시)
  - `내용`, `특이사항`, `사진`(최대 3장, 640px JPEG 썸네일로 미리보기·삭제)
  - `점검 결과 저장`(청록) / `목록으로`(테두리)
  - 아래 카드에 `이 설비의 점검 이력`(최근 순): `점검일자 | 점검자 | 구분 | 내용 | 특이사항 | 결과`
- **전체 점검 이력 (`?mode=history`)**
  - 분야 필터 + 설비 드롭다운 + 시작일/종료일 + `엑셀(CSV) 다운로드` + 전체 이력 테이블
- **QR코드 (`?mode=qr`)**
  - 설비별 QR 이미지·점검 링크·링크 복사 버튼을 카드로 바로 확인
- **데모 데이터**
  - 최초 실행 시 샘플 기록 6건 자동 생성(정상·교체·보수·주의 4가지 결과 모두 표시), 날짜는 실행 시점 기준
  - `데모 초기화`로 샘플 상태로 되돌리기
  - 없는 `?id=` 코드는 "등록되지 않은 설비" 안내 화면 표시

## 폴더 구조

```
facility-qr-demo/
├── index.html            화면 껍데기 (청록 헤더 + 탭)
├── css/style.css         KORTEK 스타일 + 모바일 반응형
├── js/config.js          설정 (API_URL 한 줄로 서버 전환)
├── js/equipments.js      설비 5종·수치 기준 정의, 초기 샘플 데이터
├── js/storage.js         저장소 어댑터 (LocalStorageStore / AppsScriptStore)
├── js/app.js             라우팅·렌더링·저장·CSV·사진·모달
├── apps-script/Code.gs   (선택) Google Apps Script 서버 저장 템플릿
├── qr/                   설비별 라벨형 QR PNG (설비 5종 + 대시보드)
└── scripts/make_qr.py    QR 라벨 이미지 생성 스크립트
```

## 서버 저장으로 전환 (Google Apps Script)

1. 구글 스프레드시트 새로 만들기 → 확장 프로그램 → Apps Script
2. `apps-script/Code.gs` 내용을 붙여넣고 저장
3. 배포 → 새 배포 → 웹 앱 / 실행: 나 / 액세스 권한: 모든 사용자
4. 배포 URL(`.../exec`)을 `js/config.js` 의 `API_URL` 에 입력 후 다시 배포

> 참고: `apps-script/Code.gs` 는 이전 프로토타입 기준 스크립트입니다. 이번 개편에서 기록 필드(`inspectedDate`, `gubun`, `content`, `result` 4단계 등)가 바뀌었으므로,
> 서버 모드로 전환할 때는 `Code.gs` 의 열 매핑을 새 필드에 맞게 조정해야 합니다. (기본 데모 모드는 수정 없이 바로 동작)

## QR 라벨 이미지 (qr/)

| 파일 | 대상 | URL |
| --- | --- | --- |
| `qr/qr_TR-01.png` | 변압기 1호기 (TR-01) | `.../?id=TR-01` |
| `qr/qr_PUMP-01.png` | 주 소방펌프 (PUMP-01) | `.../?id=PUMP-01` |
| `qr/qr_AHU-01.png` | 공조기 1호기 (AHU-01) | `.../?id=AHU-01` |
| `qr/qr_FAN-01.png` | 배기팬 1호기 (FAN-01) | `.../?id=FAN-01` |
| `qr/qr_SW-01.png` | 수배전반 1호기 (SW-01) | `.../?id=SW-01` |
| `qr/qr_dashboard.png` | 전체 설비 목록 | `.../?mode=dashboard` |

재생성: `python3 scripts/make_qr.py` (필요 패키지: `segno`, `Pillow`, 한글 폰트 Pretendard/Noto Sans KR)

## 한계

- 데모 모드는 기기(브라우저)별 저장이라 다른 폰·PC와 기록이 공유되지 않습니다.
- 사진은 확인용 썸네일로만 저장되어 용량이 크지 않지만, localStorage 한도(약 5MB)에 가까워지면 사진을 줄여야 합니다.
- 로그인/권한, 설비 추가·수정 관리 기능은 프로토타입 범위 밖입니다.
