# Analytics 구현 보고서

## 분석 결과

Node.js 20 정적 서버와 바닐라 ES module SPA이며 현행 화면은 `public/v6/app.js`의 단일 상태 `S`가 메뉴·장바구니·결제를 관리한다. 음성은 `live-adapter.js`가 같은 상태 함수를 호출한다. 별도 프론트 빌드 도구나 기존 Analytics 코드는 없었다.

## 구현

- 서버 런타임 `/analytics-config.js`와 환경변수 기반 opt-in 설정
- 공식 GTM 로더의 script/noscript를 한 번만 삽입하고 GA4 직접 설치는 생략
- 이벤트 allowlist, 민감 필드 차단, 공통 매개변수, stale field 초기화
- 익명 주문 ID, 단계·순번·경과 시간·입력 모드·종료 상태 관리
- 터치와 Gemini Live가 동일 이벤트 규격 사용
- 결제 승인 뒤 `order_completed` 1회 기록, 실패/결과 불명 분리
- 메모리 기반 개발 디버그 로그와 자동 테스트

## 변경 파일

신규: `public/v6/analytics.js`, `scripts/analytics-test.mjs`, `docs/analytics/*`. 수정: `server.js`, `public/v6/index.html`, `public/v6/app.js`, `public/v6/live-adapter.js`, `.env.example`, `package.json`.

GTM은 `index.html`이 먼저 `/analytics-config.js`를 읽고 `analytics.js`가 유효한 `GTM_ID`일 때 전역 1회 설치한다. 설정값이 없거나 로드 실패해도 주문 함수와 분리되어 있다.

## 제외·직접 작업

현재 UI에 없는 언어 변경, 접근성 모드, 도움말, 쿠폰 할인은 임의 구현하지 않았다. 실제 GTM/GA4 계정 연결·컨테이너 게시·맞춤 측정기준 생성은 계정 권한과 실제 ID가 필요하다. AS-IS 화면에는 아직 동일 계측을 적용하지 않았다. BigQuery·Looker Studio는 P2로 남겼다.

실제 GTM Preview, GA4 DebugView, 실제 마이크·네트워크 환경은 계정과 브라우저 권한이 있는 배포 환경에서 추가 검증해야 한다.

검증 결과: `npm run build` 성공, Analytics 테스트 8개 성공, 기존 Fake Gemini Live 테스트 85개 성공. 실제 Gemini 응답 품질과 실제 GA4 수신은 자동 테스트 범위가 아니다.

---

# v3.0 UX/UI 개선 구현 보고 (2026-12-01)

1. **기존 분석:** v6는 `app.js`의 단일 상태 `S`와 `menu-data.json`(192개), `/api/pay` 모의 결제, Gemini Live 어댑터로 동작한다. 8개 카테고리, 하위 분류, 장바구니 계산, 세션 정책은 이미 있어 유지했다.
2. **발견한 문제·3. 수정 화면·5. 전후 비교:** [AS_IS_TO_BE.md](../AS_IS_TO_BE.md). 추가로 결과 불명 화면의 재결제 버튼, 결과 불명 상태가 화면 이동으로 덮여 취소가 중복 집계되던 문제, 음성만 쓰면 미사용으로 판정되던 문제를 고쳤다.
4. **변경 파일:** `public/v6/app.js`, `style.css`, `live-adapter.js`, `analytics.js`, `menu-data.json`(옵션 설명 문구 2종), `lib/live-kiosk.js`(담기 전 확인 지시), `scripts/analytics-test.mjs`, `docs/`.
6. **디자인 시스템:** [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md)
7. **기존 기능:** 상품·가격·옵션 정책·결제 수단·로고·API 계약·이벤트 이름 유지. 이전 화면(`/index.html`)은 수정하지 않았다.
8. **가격 검증:** 화면에서 아이스 3,000원 + 샷 2개 = 4,000원, 샷 1개로 수정 = 3,500원, 음성 확인 아메리카노 ICE + 샷 1개 × 2 = 5,000원을 확인했다. 계산 함수 `unit()`은 바꾸지 않았다.
9~10. **검증 결과:** [QA_CHECKLIST.md](QA_CHECKLIST.md)

## 11. 미구현과 이유

| 항목 | 이유 |
|---|---|
| 화면 확대·글자 크기·접근성 설정, 언어 변경 | 기존 기능이 없음 |
| 음성 안내 끄기·다시 듣기 | 기존 화면 기능이 없음 |
| 음성으로 현재 화면의 온도·샷·수량만 변경 | AI 도구에 해당 동작이 없음 |
| 오래된 음성 응답이 터치 조작을 덮지 않게 하는 처리 | 담기는 확인으로 막았지만 화면 이동·수량 변경은 그대로 |
| 결제 결과 자동 재조회, 주문 접수 실패 화면 | 조회·접수 API가 없음 |
| 인기·할인·세트 하위 분류 | 데이터에 근거가 없음 |
| `components/` 폴더 분리 | 빌드 없는 현재 구조 유지 |

## 12. 확인이 필요한 정책

현대 M포인트 분류와 지원 여부, 현금 지원 여부, 할인 중복 적용과 스탬프 순서, 카드 결제 강조 여부, 세션 시간, 수량 상한(9), 음성 담기의 확인 방식.

## 13. 실제 키오스크에서 확인할 것

글자 가독성, 터치 영역, 상단 음성·도움말 버튼의 도달 높이, 조명에서 노랑 선택 상태 구분, 스크롤 조작, 마이크 소음 환경, 음성 확인 카드가 상단 정보를 가리는 영향.
