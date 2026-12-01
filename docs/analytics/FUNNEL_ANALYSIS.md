# 퍼널 분석

GA4 유입경로 탐색에서 다음 순서를 사용한다.

```text
order_started → product_selected → add_to_cart → order_review_viewed → payment_started → order_completed
```

세그먼트는 `ui_version`, `session_input_mode`, `environment`, `is_test_order`로 나눈다. 카테고리·온도·혜택은 선택 단계라 필수 퍼널에 넣지 않는다. GA4 기본 퍼널은 장치 사용자 중심이므로 공용 키오스크의 정확한 주문 퍼널은 BigQuery에서 `kiosk_order_id`별 `event_sequence` 오름차순으로 재구성한다.

이탈은 마지막 정상 단계 뒤 `order_cancelled`, `session_timed_out`, `payment_failed`, `payment_status_unknown`을 함께 확인한다. 결제 결과 불명은 취소로 합치지 않는다.
