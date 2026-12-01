globalThis.__UXPRESSO_ANALYTICS__ = { enabled: true, environment: 'prototype', uiVersion: 'to_be', isTestOrder: true, debug: true };
globalThis.dataLayer = [];
const A = await import('../public/v6/analytics.js');
let pass = 0, fail = 0;
const check = (name, condition) => { condition ? pass++ : fail++; console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}`); };

A.resetOrderSession();
const first = A.startOrderSession({ inputMethod: 'touch' });
check('주문 시작 시 익명 ID 생성', typeof first.kiosk_order_id === 'string' && first.kiosk_order_id.length > 8);
check('order_started 한 번 기록', globalThis.dataLayer.filter((x) => x.event === 'order_started').length === 1);
A.startOrderSession({ inputMethod: 'touch' });
check('같은 주문은 세션과 시작 이벤트 재사용', A.getOrderSession().kiosk_order_id === first.kiosk_order_id && globalThis.dataLayer.filter((x) => x.event === 'order_started').length === 1);
A.setOrderStage('menu', 'browsing');
A.trackEvent('category_selected', { category_id: '2', category_name: '커피', phone_number: '01012345678', unexpected: 'drop' }, { inputMethod: 'touch' });
const category = globalThis.dataLayer.findLast((x) => x.event === 'category_selected');
check('이벤트 allowlist가 민감·미허용 필드 제거', category.category_id === '2' && !('phone_number' in category) && !('unexpected' in category));
A.trackEvent('add_to_cart', { currency: 'KRW', value: 2000, items: [{ item_id: 'd100', item_name: '아메리카노', price: 2000, quantity: 1, secret: 'drop' }] }, { inputMethod: 'voice' });
const added = globalThis.dataLayer.findLast((x) => x.event === 'add_to_cart');
check('터치·음성 혼합 입력 구분', added.input_method === 'voice' && added.session_input_mode === 'mixed');
const properties = { payment_method: 'card', payment_status: 'approved', order_amount: 2000, final_amount: 2000, currency: 'KRW', duration_seconds: 20 };
check('주문 완료 최초 1회 기록', A.completeOrderSession(properties) === true);
check('주문 완료 중복 차단', A.completeOrderSession(properties) === false && globalThis.dataLayer.filter((x) => x.event === 'order_completed').length === 1);
A.resetOrderSession();
const second = A.startOrderSession({ inputMethod: 'voice' });
check('다음 고객은 새 주문 ID 사용', second.kiosk_order_id !== first.kiosk_order_id);
A.setOrderStage('menu', 'browsing');
A.trackEvent('session_warning_viewed', { remaining_time_seconds: 60 });
check('시스템 경고는 음성 단독 주문을 혼합 입력으로 바꾸지 않음', A.getOrderSession().session_input_mode === 'voice_only');
for (let i = 0; i < 2; i += 1) {
  A.trackEvent('session_extended', { extension_count: A.incrementExtension() }, { inputMethod: 'touch' });
}
check('연속 두 번 시간 연장하면 두 클릭을 각각 기록', globalThis.dataLayer.filter((x) => x.event === 'session_extended').map((x) => x.extension_count).join(',') === '1,2');

console.log(`Analytics tests: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
