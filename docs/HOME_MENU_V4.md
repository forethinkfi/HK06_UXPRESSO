# 홈 · 빠른 메뉴 개선 v4.0

> 비공식 프로토타입 문서입니다. 메가MGC커피의 공식 자료가 아닙니다. 대상: `/v6/index.html` · 2026-12-01

> **2026-12-01 최종안 반영:** 아래 표의 "고정된 8개 버튼"과 "이전·다음·일시정지"는 [최종 보정](#최종-보정)으로 대체되었습니다.

## 전후

| 영역 | 이전 | 이후 |
|---|---|---|
| 홈 원형 | 회전하는 8개 버튼 | 위치가 고정된 8개 버튼(11시부터 커피·디카페인·음료·티·푸드·상품·추천·신메뉴) |
| 중앙 | 3.2초마다 바뀌는 상품 | 프로모션 3종, 10초 전환, 이전·다음·일시정지, `메뉴 보기` |
| 빠른 진입 | 없음 | 대표 커피 바로가기(아메리카노·카페라떼·바닐라라떼) |
| 하단 | 고지문 | 이용 방법, 접근성 설정(자동 전환 멈춤, 움직임 줄이기), 고지문 |
| 상품 카테고리 이미지 | 커피 | MGC 텀블러 |
| 기본 메뉴 | 커피 | 추천메뉴 `전체`: 대표 커피 → 새롭게 만나는 메뉴 → 콜라보 → 추천 메뉴 |

## 설정과 코드

- `public/v6/app.js`의 `QUICK`, `PROMO`, `CAT_IMG`, `CAT_RING`. 상품 정보는 `menu-data.json`을 id로 참조합니다.
- 함수: `drawPromo`, `startHome`, `step`, `card`, `overview`, `a11yDialog`.
- 전환 중지: 직접 정지, 화면을 누르는 중, 대화상자, 비활성 탭, 키보드 포커스. OS의 움직임 줄이기 설정이면 정지 상태로 시작합니다.
- 상품에 `soldOut: true`를 넣으면 목록은 `품절`, 프로모션은 제외됩니다. 현재 데이터에는 이 값이 없습니다.

## 요청과 다르게 처리한 것

| 요청 | 처리 | 이유 |
|---|---|---|
| 언어 선택 유지·작동 | `언어 · 준비 중` 비활성 유지 | v6에 언어 기능이 없음 |
| 홈 진입 때 주문 유형 선택 | 기존대로 주문 확인에서 선택 | 기존 흐름 유지, 상품까지 단계가 늘지 않게 |
| 추천 하위 분류 인기·할인·세트 | 기존 전체·커피·음료·푸드 유지 | 근거 데이터 없음 |
| 자동 노출 구분 | 홈 방문당 프로모션마다 `view_promotion` 1회 | 아무도 없을 때 수치가 부풀지 않게 |
| `home_viewed`, `voice_started`, `home_category_selected` | 기존 `start_screen_viewed`, `voice_order_started`, `category_selected`(+`entry_source`) 사용 | 같은 의미의 중복 방지 |
| `view_item` 등 GA4 상거래 이름 | 기존 이벤트 이름 유지 | 기존 데이터 호환 |
| 품절 | 표시만 지원 | 재고 데이터·API 없음 |

`discovery_time_ms`, `navigation_count` 매개변수는 넣지 않았습니다. 탐색 시간은 `elapsed_time_ms`와 `event_sequence`로 계산합니다.
`entry_source`는 주문의 첫 경로를 이후 이벤트에 붙입니다. 한 주문에서 두 번째 상품의 장바구니 담기에도 첫 경로가 남고, 상품 선택 이벤트에는 그때의 경로가 기록됩니다.
품절 확인은 데이터를 임시로 바꿔 시험한 뒤 되돌렸습니다.

## 남은 확인

실기기 크기·도달 범위, 실제 판매·재고 데이터, 실제 Gemini·마이크, GTM 게시와 GA4 수신, 사용성 테스트(아이스 아메리카노, 따뜻한 카페라떼, 디카페인, 신메뉴, 콜라보, 음성, 옵션 수정). 원형 배치가 격자보다 쉽다는 근거는 아직 없습니다.

## 최종 보정

| 영역 | 변경 |
|---|---|
| 원형 카테고리 | 90초에 한 바퀴 시계 방향 회전(`ORBIT_SECONDS`). 글자·그림은 바로 선 상태 유지. 누름·키보드 포커스·대화상자·비활성 탭에서 정지하고, 조작한 뒤에는 홈에 다시 들어올 때까지 멈춤 |
| 터치 안전 | 24px 넘게 끌면 선택하지 않음. 수량 버튼은 250ms 안의 연타 무시 |
| 프로모션 | 8초, 300ms 페이드. 이전·다음·일시정지 버튼 삭제 |
| 접근성 설정 | 화면 움직임 줄이기, 카테고리 회전 정지, 프로모션 자동 전환 정지. 주문 세션 동안 유지 |
| 상품 상세 | 선택 요약 + 주문금액 + `장바구니 담기`. 모든 옵션 2줄, 컵 그림 삭제. 필수(온도)는 노랑, 선택 옵션은 연노랑 |
| 결제 | 진행 4단계, 시연 제한 안내, 주문금액·할인금액·결제할 금액 |
| 이미지 | 불러오지 못하면 숨기고 글자로 대신 |

**이미지 오류:** 상품·로고 255개를 로컬에서 모두 불러왔습니다. 보고된 로딩 오류는 재현하지 못해 원인을 확정하지 않았고 대체 표시만 넣었습니다.

**분석 이벤트 대응** (기존 이름 유지): `home_view`=`start_screen_viewed`, `home_category_selected`=`category_selected`, `promotion_impression`=`view_promotion`, `promotion_selected`=`select_promotion`, `quick_order_selected`=`quick_menu_selected`, `product_view`=`product_detail_viewed`, `mock_payment_completed`=`payment_succeeded`, `motion_setting_changed`=`accessibility_enabled`(+`motion_enabled`). `entry_source`는 `home_category`·`home_promotion`·`home_quick_menu`·`menu_quick_menu`·`category`·`voice`를 그대로 씁니다(요청의 `orbit_category`·`promotion`·`quick_order`·`menu_list`에 해당). `promotion_changed`·`paused`·`resumed`는 버튼이 없어져 더 발생하지 않습니다.

**미확인:** 실기기에서 회전 중 누르기, 90초 속도, 연노랑 선택 상태의 구분(색 대비가 낮아 테두리·굵기에 의존).
