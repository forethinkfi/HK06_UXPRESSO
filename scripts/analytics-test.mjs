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

A.resetOrderSession();
A.startOrderSession();
A.endOrderSession('payment_status_unknown');
A.setOrderStage('payment', 'awaiting_payment');
check('결과 불명 상태는 화면 이동으로 덮어쓰지 않음', A.getOrderSession().order_status === 'payment_status_unknown');

A.resetOrderSession();
A.startOrderSession();
A.setEntrySource('home_quick_menu'); A.setEntrySource('category');
A.trackEvent('add_to_cart', { product_id: 'd100' });
check('첫 진입 경로가 이후 이벤트에 유지', globalThis.dataLayer.findLast((x) => x.event === 'add_to_cart').entry_source === 'home_quick_menu');

// 음성 담기는 확인 카드 뒤 고객이 한 번 더 말해야 실행
const { createLive } = await import('../public/v6/live-adapter.js');
const st = { items: [], voice: null, screen: 'menu' }, replies = [];
let engine;
globalThis.window = { UXLive: { start: (h) => { engine = h; }, stop() {}, reply: (id, r) => replies.push(r), isReady: () => true } };
createLive({ S: () => st, P: { a: { id: 'a', name: '아메리카노', temps: ['ICE'], options: [] } }, count: () => st.items.length, total: () => 0, unit: () => 2000, optLabels: () => [], track() {}, alive() {},
  V: (o) => { st.voice = { ...st.voice, ...o }; }, add: (x) => st.items.push({ pid: x.pid, temp: x.temp, opts: x.opts, qty: x.qty, unit: 2000 }) }).start();
const order = () => engine.onAction({ id: 1, name: 'add_to_cart', args: { menuId: 'a', qty: 1 } });
engine.onInput('아메리카노', true); order(); order();
check('음성: 고객 대답 전에는 담지 않음', st.items.length === 0 && replies.at(-1).error === 'confirmation_required');
engine.onInput('네', true); order();
check('음성: 대답 뒤 다시 호출하면 담고 확인 카드 해제', st.items.length === 1 && st.voice.pending === null);

const { cartSummary } = await import('../public/v6/cart-summary.js');
const line = (pid, temp, qty) => ({ pid, temp, qty });
const mixed = cartSummary([line('a', 'HOT', 1), line('a', 'ICE', 2), line('b', 'ICE', 1)]);
check('장바구니: 종류는 상품 기준, 항목은 온도별로 유지', mixed.kinds === 2 && mixed.lines === 3 && mixed.quantity === 4 && mixed.temp === null);
const many = cartSummary(['a', 'b', 'c', 'd', 'e', 'f'].map((p) => line(p, null, p === 'a' ? 4 : 1)));
check('장바구니: 썸네일 3개와 남은 종류 수', many.thumbs.length === 3 && many.rest === 3 && many.quantity === 9 && many.first.pid === 'a');
check('장바구니: 대표 상품을 지우면 다음 상품', cartSummary([line('b', 'ICE', 1)]).first.pid === 'b' && cartSummary([]).first === null);

console.log(`Analytics tests: ${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
