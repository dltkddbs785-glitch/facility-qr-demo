# 설비 QR 점검 데모 (facility-qr-demo)

설비에 붙인 QR코드를 폰으로 스캔하면 해당 설비의 점검 양식이 열리고, 입력한 점검 결과가
브라우저(`localStorage`)에 저장되며 전체 현황 대시보드에 바로 반영되는 모바일 퍼스트 프로토타입입니다.

- 배포 주소: https://dltkddbs785-glitch.github.io/facility-qr-demo/
- 대시보드: https://dltkddbs785-glitch.github.io/facility-qr-demo/?mode=dashboard
- 설비 QR 예: https://dltkddbs785-glitch.github.io/facility-qr-demo/?id=TR-01

## 화면 / URL

| URL | 내용 |
| --- | --- |
| `?id=TR-01` | 변압기 1호기 점검 화면 (외관·누유, 권선/외함 온도 ℃, 이상음·진동, 접지·단자 과열) |
| `?id=PUMP-01` | 주 소방펌프 점검 화면 (토출 압력 MPa, 패킹/배관 누수, AUTO 위치, 이상음·진동) |
| `?id=AHU-01` | 공조기 1호기 점검 화면 (급·배기 풍량·댐퍼, 필터, 벨트, 배수 드레인) |
| `?mode=dashboard` (또는 `/`) | 전체 설비 현황 대시보드 |

상단 탭으로 대시보드 ↔ 설비 화면을 오갈 수 있습니다.

## 기능 요약

- 설비 점검 화면
  - 상단에 **최근 점검 현황**(최근 점검일시, 점검자, 판정 결과, 비고, 오늘 점검 완료/미점검)을 즉시 표시
  - 항목별 큰 터치 버튼 `정상` / `이상`, 수치 항목은 숫자 입력칸(기준 범위 이탈 시 자동 `이상` 판정)
  - 점검자 이름, 특이사항(비고), `점검 완료 제출` 버튼(화면 하단 고정)
  - 제출 즉시 상단 현황과 대시보드에 반영, 점검 일시는 제출 시각 자동 기록
- 대시보드
  - 오늘 점검 완료 / 미점검 / 이상 발생 설비 수 요약 카드
  - 설비별 상태 카드(정상·이상·미점검 뱃지, 최근 점검일시, 점검자) — 탭하면 해당 설비 점검 화면
  - 최근 점검 이력 목록
  - CSV 다운로드(엑셀 호환 UTF-8 BOM, `설비점검일지_YYYYMMDD.csv`), 데모 데이터 초기화
- 초기 데모 데이터 2건(오늘 TR-01 정상 완료 / 어제 PUMP-01 이상 판정)으로
  오늘 기준 완료·미점검·이상이 구분되어 보입니다. 날짜는 최초 실행 시점 기준 자동 생성됩니다.
- `?id=` 에 없는 코드가 오면 "등록되지 않은 설비" 안내와 함께 설비 목록을 보여줍니다.

## 폴더 구조

```
facility-qr-demo/
├── index.html            화면 껍데기
├── css/style.css         모바일 퍼스트 스타일
├── js/config.js          설정 (API_URL 한 줄로 서버 전환)
├── js/equipments.js      설비 3종·점검 항목 정의, 초기 샘플 데이터 생성
├── js/storage.js         저장소 어댑터 (LocalStorageStore / AppsScriptStore)
├── js/app.js             라우팅·렌더링·제출·CSV
├── apps-script/Code.gs   (선택) Google Apps Script 서버 저장 템플릿
├── qr/                   설비별 라벨형 QR PNG 4종
└── scripts/make_qr.py    QR 라벨 이미지 생성 스크립트
```

## 서버 저장으로 전환 (Google Apps Script)

1. 구글 스프레드시트 새로 만들기 → 확장 프로그램 → Apps Script
2. `apps-script/Code.gs` 내용을 붙여넣고 저장
3. 배포 → 새 배포 → 웹 앱 / 실행: 나 / 액세스 권한: 모든 사용자
4. 배포 URL(`.../exec`)을 `js/config.js` 의 `API_URL` 에 입력 후 다시 배포
   (예: `API_URL: 'https://script.google.com/macros/s/AKfycb.../exec'`)

그러면 상단 칩이 `서버 저장`으로 바뀌고 같은 화면 그대로 시트에 기록이 누적됩니다.
인터페이스는 `js/storage.js` 의 `list() / add(record) / reset()` 세 메서드뿐이라 다른 백엔드로도 교체할 수 있습니다.

## QR 라벨 이미지 (qr/)

| 파일 | 대상 | URL |
| --- | --- | --- |
| `qr/qr_TR-01.png` | 변압기 1호기 (TR-01) | `.../?id=TR-01` |
| `qr/qr_PUMP-01.png` | 주 소방펌프 (PUMP-01) | `.../?id=PUMP-01` |
| `qr/qr_AHU-01.png` | 공조기 1호기 (AHU-01) | `.../?id=AHU-01` |
| `qr/qr_dashboard.png` | 전체 설비 현황 대시보드 | `.../?mode=dashboard` |

재생성: `python3 scripts/make_qr.py` (필요 패키지: `segno`, `Pillow`, 한글 폰트 Pretendard/Noto Sans KR)

## 한계

- 데모 모드는 기기(브라우저)별 저장이라 다른 폰·PC와 기록이 공유되지 않습니다.
- 사진 첨부, 로그인/권한, 설비 추가 관리 기능은 프로토타입 범위 밖입니다.
