# 최종 UX/UI 보정

> 비공식 프로토타입 문서입니다. 대상: `/v6/index.html` · 2026-12-01

## 전후

| 영역 | 이전 | 이후 |
|---|---|---|
| 홈 제목 | 부제 간격 8px | 제목 위 32, 부제 위 24, 문구 `원하는 메뉴를 눌러 주세요.` |
| 원형 | 900px, 원 190, 90초 | 880px, 원 184, 반경 340, 120초 |
| 움직임 제어 | 접근성 설정 안 | 원형 옆 `움직임 끄기` 버튼(설정에도 유지) |
| 중앙 | 210px 이미지 | 200×144, 밑줄 `메뉴 보기`, 200ms 전환 |
| 홈 모션 | 튀는 등장·둥실·흔들림 | 제거(튀는 효과 금지). 누름 물결과 완료 색종이는 유지 |
| 대표 커피 | 흰 상자 안의 카드 | 노랑 위 흰 카드 3개(176px) |
| 음성 버튼 | 152px | 144px |
| 주문 완료 | 한 줄 요약, `영수증 발행` | 아이콘·번호·안내·주문 내역·결제금액, `영수증 받기 / 받지 않기`, 검정 `처음으로` |

## 배지

상품당 하나: `marketingBadge` → 콜라보 → NEW → BEST. NEW(노랑), BEST(검정), 콜라보(흰색+테두리).
**BEST는 표시되는 상품이 없습니다.** 판매 데이터가 없고 저장소 지침상 임의로 정하지 않습니다. `app.js`의 `BEST_IDS`에 팀이 정한 상품 id를 넣으면 표시됩니다.

## 토큰

`--yellow-soft #FFF7D1`(이전 #FFEB87). 연한 선택 상태는 검정 테두리와 굵기로 구분합니다.

## 분석

추가: `receipt_option_select`, `return_home`, `badge_type`. 기존 이름 대응: `home_view`=`start_screen_viewed`, `home_category_select`=`category_selected`, `featured_product_impression`=`view_promotion`, `featured_product_select`=`select_promotion`, `quick_access_select`=`quick_menu_selected`, `voice_order_start`=`voice_order_started`, `motion_toggle`=`accessibility_enabled`, `product_detail_view`=`product_detail_viewed`, `order_complete`=`order_completed`. GTM 컨테이너에는 아직 반영하지 않았습니다.

## 적용하지 않았거나 확인이 필요한 것

- 영수증 프린터가 없어 출력 요청·실패 처리는 없습니다.
- 주문 접수 확인 API가 없어 모의 결제 승인을 접수로 봅니다.
- 주문번호는 시연용 순번입니다.
- `주문번호가 호출되면` 문구가 실제 매장 수령 방식과 맞는지 확인이 필요합니다.
- 보조 버튼 96px 규격은 영수증 버튼에만 적용했습니다. 다른 보조 버튼은 80·88px를 유지합니다.
- 화면 크기별 검증은 1080×1920만 했습니다. 실기기·실제 음성·사용성 테스트는 하지 않았습니다.
