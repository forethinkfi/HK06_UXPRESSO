# GTM 설정

개인 포크의 연결 대상은 GTM `GTM-NXKKXPMM`과 GA4 측정 ID `G-4WW020Z079`다. 게시된 GTM 버전 2에는 기본 Google 태그와 주문·세션, 메뉴, 장바구니, 결제, 음성 이벤트용 태그가 있다. 각 맞춤 이벤트는 한 그룹에만 속하며, 47개 데이터 영역 변수를 해당 그룹에서 필요한 만큼 매핑한다. Tag Assistant로 로컬 모의 주문과 시간 연장, 별도 주문 취소를 확인했다.

### 기존 Render 서비스

대상 서비스 ID는 `srv-dc72e76k1f9s738bdtc0`이다. Settings에서 저장소를 `tmddn718-dev/HK06_UXPRESSO`, 브랜치를 `feat/kiosk-ga4-gtm`으로 설정한다. GitHub에 브랜치를 게시한 후 선택할 수 있다.

| 항목 | 설정 |
|---|---|
| Runtime | Node |
| Root Directory | 저장소 루트 |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm start` |

Environment에 아래 변수를 추가한다. Render가 주입하는 `PORT`를 사용하고 기존 `GEMINI_API_KEY` 등 서비스 변수를 유지한다.

```env
GTM_ID=GTM-NXKKXPMM
ANALYTICS_ENABLED=true
ANALYTICS_ENV=prototype
KIOSK_UI_VERSION=to_be
ANALYTICS_IS_TEST_ORDER=true
ANALYTICS_DEBUG=false
```

배포가 Live 상태가 되면 서비스 주소의 `/v6/index.html`과 `/analytics-config.js`를 확인한다. 태그 수신은 GA4 DebugView에서 모의 주문으로 확인한다.

새 컨테이너를 구성할 때는 아래 단계를 참고한다.

1. `Google Tag - GA4` 태그를 만들고 실제 GA4 측정 ID(`G-...`)를 입력한다.
2. 트리거는 `Initialization - All Pages`로 지정한다.
3. Data Layer Variable을 Data Layer Version 2로 만든다: `event_id`, `kiosk_order_id`, `ui_version`, `order_stage`, `input_method`, `session_input_mode`, `category_id`, `product_id`, `temperature`, `payment_method`, `environment`, `error_type`, `duration_seconds`, `order_amount`, `is_test_order`.
4. `GA4 Event - UXPRESSO` 태그를 만들고 Event Name에 `{{Event}}`를 사용한다. 위 DLV를 같은 이름의 Event Parameters에 매핑한다.
> 아래 정규식에는 v3.0·v4.0 이벤트를 더했다. 게시된 컨테이너(버전 2)에는 아직 없으므로 직접 갱신해야 한다.

5. Custom Event 트리거에 아래 정규식을 사용하고 정규식 일치를 켠다.

```text
^(order_started|order_type_selected|menu_screen_viewed|category_selected|subcategory_selected|product_selected|product_detail_viewed|temperature_selected|option_selected|option_changed|quantity_changed|customization_completed|add_to_cart|cart_item_removed|cart_quantity_changed|cart_clear_requested|cart_clear_cancelled|cart_cleared|order_review_viewed|continue_shopping_selected|order_reviewed|payment_screen_viewed|payment_instruction_viewed|disposable_selected|disposable_skipped|stamp_result|order_submission_failed|benefit_selected|benefit_applied|stamp_selected|payment_method_selected|payment_started|payment_succeeded|payment_failed|payment_status_unknown|order_completed|voice_order_started|voice_input_submitted|voice_recognition_succeeded|voice_recognition_failed|voice_intent_matched|voice_intent_unmatched|voice_ui_navigated|voice_retry_requested|input_method_switched|voice_order_ended|session_warning_viewed|session_extended|session_resumed|session_timed_out|order_cancelled|help_opened|required_option_missing|cart_item_edited|voice_result_confirmed|view_promotion|select_promotion|promotion_paused|promotion_resumed|promotion_changed|quick_menu_viewed|quick_menu_selected|all_menu_selected|accessibility_opened|accessibility_enabled|product_list_viewed|product_page_changed|receipt_option_select|return_home)$
```

6. Preview에서 각 이벤트의 현재 메시지 값만 매핑되는지 확인한다. 구현은 다음 push 전에 모든 이벤트 필드를 `undefined`로 초기화해 이전 이벤트 값의 잔존을 막는다.
7. 프로토타입 컨테이너에서는 광고 기능과 향상된 측정을 기본 해제하고, 동의 절차가 확정된 환경에서만 활성화한다.

기존 컨테이너에 가져올 때에는 병합 미리보기의 변경 항목을 확인한다. 게시 전 Preview에서 기본 Google 태그와 주문 이벤트 태그가 한 번씩 실행되는지 확인한다.
