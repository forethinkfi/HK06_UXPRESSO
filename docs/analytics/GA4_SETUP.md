# GA4 설정

연결 대상은 `메가커피 ux 개선` 웹 스트림(`G-4WW020Z079`)이다. 비교에 필요한 이벤트 범위 측정기준 `ui_version`, `environment`, `is_test_order`, `exit_reason`과 초 단위 측정항목 `duration_seconds`를 등록했다. 주문 소요 시간은 `order_completed`로 필터링한다. 시간 연장 클릭 수는 `session_extended`의 이벤트 수로 본다.

## 맞춤 측정기준

이벤트 범위로 `ui_version`, `order_stage`, `input_method`, `session_input_mode`, `category_id`, `product_id`, `temperature`, `order_type`, `payment_method`, `benefit_type`, `error_type`, `exit_reason`, `environment`를 등록한다. 고유값이 많은 `kiosk_order_id`, `event_id`는 맞춤 측정기준으로 등록하지 않는다.

## 맞춤 측정항목

| 매개변수 | 단위 | 권장 집계 |
|---|---|---|
| duration_seconds | 초 | 평균·중앙값 |
| elapsed_time_ms | 밀리초 | 평균·중앙값 |
| response_time_ms | 밀리초 | 평균·95백분위 |
| cart_item_count | 개 | 평균·합계 |
| order_amount | 원 | 평균·합계(운영 주문만) |
| discount_amount | 원 | 평균·합계 |
| extension_count | 회 | 평균·합계 |

`order_completed`만 기본 핵심 이벤트로 지정하고 `add_to_cart`는 선택 사항이다. 현재 결제는 모두 모의이므로 `ANALYTICS_IS_TEST_ORDER=true`를 유지하고 `purchase` 이벤트를 만들지 않는다.

DebugView에서 `order_started`부터 `order_completed`까지 확인하되 dataLayer push와 GA4 수신을 구분한다. 정확한 주문 단위 순서는 BigQuery Export에서 `kiosk_order_id`, `event_sequence`로 계산한다.
