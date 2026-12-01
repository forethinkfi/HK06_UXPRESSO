# 이벤트 추적 계획

모든 주문 이벤트에는 `event_id`, `kiosk_order_id`, `ui_version`, `order_stage`, `input_method`, `environment`, `is_test_order`, `elapsed_time_ms`, `event_sequence`, `session_input_mode`가 자동 포함된다. 이벤트별 추가 필드는 코드 allowlist를 통과한 값만 전송한다.

| 영역 | 실제 발생 조건 | 주요 이벤트 |
|---|---|---|
| 시작 | 추천 메뉴·카테고리·음성 CTA로 주문 시작 | `order_started`, `category_selected`, `voice_order_started` |
| 탐색 | 메뉴 화면 진입, 카테고리/하위 분류 변경, 상품 상세 진입 | `menu_screen_viewed`, `subcategory_selected`, `product_selected`, `product_detail_viewed` |
| 옵션 | 온도·옵션·수량 상태가 변경되고 담기 성공 | `temperature_selected`, `option_selected`, `option_changed`, `quantity_changed`, `customization_completed`, `add_to_cart` |
| 음성 | Live 입력·인식·도구 적용 결과 | `voice_input_submitted`, `voice_recognition_succeeded/failed`, `voice_intent_matched/unmatched`, `voice_ui_navigated` |
| 장바구니 | 실제 수량 변경·삭제·전체 삭제/취소 | `cart_quantity_changed`, `cart_item_removed`, `cart_clear_*` |
| 확인 | 주문서 진입, 메뉴 더 담기, 매장/포장 확정 | `order_review_viewed`, `continue_shopping_selected`, `order_type_selected`, `order_reviewed` |
| 결제 | 화면 진입, 적립, 수단 선택, API 결과 | `payment_screen_viewed`, `benefit_*`, `payment_started`, `payment_succeeded/failed/status_unknown`, `order_completed` |
| 종료 | 경고, 연장, 재개, 취소, 시간 초과 | `session_warning_viewed`, `session_extended`, `session_resumed`, `order_cancelled`, `session_timed_out` |

현재 UI에 없는 언어 변경·접근성 모드, 쿠폰 할인은 이벤트 정의만 보존하고 발생시키지 않는다. 실제 기능을 추가할 때 성공한 상태 변경 지점에서 연결한다.

## v3.0 개선 이후 (2026-12-01)

- 새로 발생: `help_opened`, `required_option_missing`, `cart_item_edited`, `voice_result_confirmed`. **GTM 컨테이너의 트리거에 아직 없어 GA4로 전달되지 않는다.** 컨테이너에 추가해 게시해야 한다.
- `order_type_selected`는 선택을 바꿀 때마다 발생한다. 확정은 `order_reviewed`(`할인·결제하기`)로 본다.
- `payment_status_unknown` 뒤에는 같은 주문에 `order_cancelled`가 더 기록되지 않는다.

## v4.0 홈·빠른 메뉴 (2026-12-01)

- 추가: `view_promotion`, `select_promotion`, `promotion_paused`, `promotion_resumed`, `promotion_changed`, `quick_menu_viewed`, `quick_menu_selected`, `accessibility_opened`. 접근성 토글은 `accessibility_enabled`.
- 공통 `entry_source`: `home_promotion`, `home_quick_menu`, `all_menu`, `menu_quick_menu`, `category`, `voice`. (`home_category`는 홈 카테고리 버튼을 없애면서 더 보내지 않음)
- `all_menu_selected`: 홈의 `전체 메뉴 보기` 누름. 광고 영역의 `creative_slot`은 `home_hero`.
- 노출 기준: 홈은 1초 유지, 메뉴의 대표 커피는 50% 이상 1초 유지.
- GTM 컨테이너에는 아직 반영하지 않았다. 트리거와 `entry_source`, `menu_section`, `promotion_*` 변수를 추가해 게시해야 한다.

## 메뉴 탐색 개편 (2026-12-01)

추가: `product_list_viewed`, `product_page_changed`. 매개변수와 대응은 [../MENU_NAVIGATION_V3.md](../MENU_NAVIGATION_V3.md).
