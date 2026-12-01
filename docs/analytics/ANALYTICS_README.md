# UXPRESSO Analytics

현행 v6 키오스크의 실제 상태 변경을 `public/v6/analytics.js` → `window.dataLayer` → GTM → GA4 순서로 전달한다. DOM 전체 클릭 감지는 사용하지 않는다. GA4 스크립트는 코드에 직접 설치하지 않으며 GTM의 Google 태그에서만 설정한다.

## 실행

`.env.example`을 복사한 뒤 아래 값을 설정하고 `node --env-file=.env server.js`로 실행한다.

```env
GTM_ID=GTM-실제컨테이너ID
ANALYTICS_ENABLED=true
ANALYTICS_ENV=prototype
KIOSK_UI_VERSION=to_be
ANALYTICS_IS_TEST_ORDER=true
ANALYTICS_DEBUG=true
```

ID가 없거나 `ANALYTICS_ENABLED=false`이면 GTM을 로드하지 않고 주문 기능은 그대로 동작한다. `/analytics-config.js`는 서버가 런타임 설정만 내려주며 비밀값을 포함하지 않는다.

## 주문 세션

`sessionStorage`에 익명 `kiosk_order_id`, 시작 시각, 단계, 입력 모드, 순번, 종료 상태를 보관한다. 완료·취소·시간 초과·결제 결과 불명 후 초기화하며 다음 고객은 새 ID를 받는다. `order_completed`는 주문 ID당 한 번만 전송한다.

개발 중 `ANALYTICS_DEBUG=true`이면 콘솔과 `window.UXPRESSOAnalytics.getDebugEvents()`에서 dataLayer 전달 로그를 확인할 수 있다. `exportDebugEvents('json')` 또는 `exportDebugEvents('csv')`는 내보낼 문자열을 반환한다. 이는 GA4 수신 성공을 의미하지 않는다. 고객 UI에는 패널이 표시되지 않는다.

원본 음성/전사, 휴대폰 번호, 카드·인증 정보, 쿠폰 원문은 보내지 않는다. 디버그 로그는 메모리에만 있고 새로고침하면 사라진다.
