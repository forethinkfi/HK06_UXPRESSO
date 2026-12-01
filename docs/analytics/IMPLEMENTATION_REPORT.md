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
