# AS-IS / TO-BE 비교 지표

동일한 주문 과제를 두 버전에서 수행한 결과를 비교한다. 관찰표는 참여자·과제·버전별 한 행으로 기록하고, 계측된 주문은 익명 `kiosk_order_id`로 연결한다. 순서 효과를 줄이기 위해 `task_order`를 기록한다. 아래 비교표는 데이터가 들어오기 전까지 빈값으로 유지한다.

| 지표 | 계산 기준 | 데이터 원천 | AS-IS | TO-BE |
|---|---|---|---|---|
| 독립 주문 완료율 | 정확하게 완료했고 사람의 도움을 받지 않은 과제 ÷ 시작 과제 | 관찰표 `task_success`, `order_accuracy`, `human_help_received` | — | — |
| 메뉴 탐색 성공률 | 과제의 대상 상품을 찾은 과제 ÷ 메뉴 탐색이 필요한 시작 과제 | 관찰표 `menu_found`, 필요 시 `product_selected`·`add_to_cart` 대조 | — | — |
| 옵션 선택 정확도 | 과제의 모든 필수 옵션을 올바르게 선택한 과제 ÷ 옵션이 필요한 시작 과제 | 관찰표 `options_required`, `option_accuracy` | — | — |
| 오류 복구 성공률 | 복구에 성공한 오류 건수 ÷ 복구 가능한 오류 건수 | 관찰표 `recovered_error_count`, `recoverable_error_count` | — | — |
| 주문 이탈률 | 완료 전 직접 종료·시간 초과로 끝난 주문 ÷ 시작 주문 | `order_started`, `order_cancelled`, `session_timed_out`, `order_completed` 또는 관찰표 `exit_status` | — | — |
| 주문 소요 시간 | 주문 시작부터 완료까지 걸린 시간의 중앙값(초) | `order_completed.duration_seconds` 또는 관찰표 `duration_seconds` | — | — |
| 직원 호출 횟수 | 직원에게 명시적으로 도움을 요청한 건수의 합계. 주문 100건당 횟수도 함께 표시 | 관찰표 `staff_call_count` | — | — |
| 시간 연장 클릭 횟수 | 시간 연장 버튼 클릭 수. 주문당 평균과 1회 이상 클릭한 주문 비율도 표시 | `session_extended` 이벤트 건수 또는 관찰표 `time_extension_click_count` | — | — |

## 집계 규칙

- 비율은 분자와 분모를 함께 표시한다. 분모가 0이거나 기능이 없거나 관찰할 수 없는 경우는 빈값으로 두고, 실제로 관찰하여 0회인 경우에만 0을 기록한다.
- 주문 이벤트는 `ui_version`, `environment`, `is_test_order`로 분리한다. `event_id`로 중복 제거한 뒤 `kiosk_order_id`로 묶고, 최종 상태는 `event_sequence` 순서로 판단한다.
- 이탈 집계에 `page_reload`, 결제 결과 불명, 종료 신호가 없는 주문을 섞지 않는다. 이 세 종류는 미확정 건으로 따로 보고한다. 경고 화면에서 직접 종료한 경우는 취소로 기록한다.
- 시간 연장 클릭은 이벤트 건수로 집계한다. `extension_count`는 주문 내 누적 순번이므로 합산하지 않는다. 경고에서 계속 주문하기는 `session_resumed`로 별도 집계한다.
- v6 홈의 `직원 호출`은 안내만 여는 버튼이고 호출 시스템은 없다. 현장 호출은 관찰표에 기록한다. 자동 수집된 도움말 사용이나 음성 입력으로 직원 호출 여부를 추정하지 않는다. 이전 프로토타입의 도움 버튼은 시연용이므로 AS-IS 실측으로 간주하지 않는다.
- 관찰표의 사실 여부는 `true` / `false`로 기록하고 알 수 없는 값은 비워 둔다. `exit_status`는 `completed`, `cancelled`, `timed_out`, `unknown`을 사용한다. 관찰 메모는 GA4로 전송하지 않는다.

## v3.0 추가 관찰 지표

첫 카테고리 선택 정확도, 상품 탐색 시간, 주문 수정 성공률, 주문 자신감, 주문 상태 인지 정확도, 신메뉴·콜라보·할인 발견율, 결제 수단 선택 정확도는 관찰표로 기록한다. 키오스크의 도움말·음성 사용은 사람의 도움으로 세지 않는다. 측정값은 아직 없다.
