const CONFIG = globalThis.__UXPRESSO_ANALYTICS__ || {};
const COMMON = new Set(['event_id', 'kiosk_order_id', 'ui_version', 'order_stage', 'input_method', 'environment', 'is_test_order', 'elapsed_time_ms', 'event_sequence', 'session_input_mode', 'entry_source']);
const CART = ['product_id', 'cart_item_count', 'cart_unique_product_count', 'cart_amount', 'previous_quantity', 'quantity', 'edit_type'];
const PROMO_KEYS = ['badge_type', 'promotion_id', 'promotion_name', 'creative_slot', 'carousel_index', 'items', 'product_id', 'screen_name'];
const LIST_KEYS = ['category_id', 'category_name', 'subcategory_id', 'subcategory_name', 'current_page', 'previous_page', 'total_pages', 'total_products', 'visible_product_count', 'navigation_source'];
const EVENTS = {
  product_list_viewed: LIST_KEYS, product_page_changed: LIST_KEYS,
  view_promotion: PROMO_KEYS, select_promotion: PROMO_KEYS, promotion_paused: PROMO_KEYS, promotion_resumed: PROMO_KEYS, promotion_changed: PROMO_KEYS,
  quick_menu_viewed: ['screen_name', 'menu_section'], all_menu_selected: ['screen_name'], quick_menu_selected: ['screen_name', 'product_id', 'menu_section', 'badge_type'], receipt_option_select: ['receipt_option', 'screen_name'], return_home: ['screen_name'], accessibility_opened: ['screen_name'],
  start_screen_viewed: [], order_started: [], order_type_selected: ['order_type'], language_changed: ['language'], accessibility_enabled: ['accessibility_type', 'motion_enabled'],
  menu_screen_viewed: [], category_selected: ['category_id', 'category_name', 'previous_category', 'navigation_source'], subcategory_selected: LIST_KEYS, menu_page_changed: ['page_number'], product_selected: ['product_id', 'product_name', 'category_id', 'category_name', 'current_page', 'menu_section'], promotion_selected: ['product_id', 'promotion_type'],
  product_detail_viewed: ['product_id', 'category_id', 'menu_section'], temperature_selected: ['product_id', 'temperature'], option_selected: ['product_id', 'option_type', 'option_value', 'price_delta'], option_changed: ['product_id', 'option_type', 'option_value', 'previous_option_value', 'price_delta'], quantity_changed: ['product_id', 'previous_quantity', 'quantity'], required_option_missing: ['product_id', 'option_type'], customization_completed: ['product_id', 'temperature', 'quantity', 'unit_price'], product_detail_closed: ['product_id'], add_to_cart: ['currency', 'value', 'items', 'product_id', 'quantity', 'unit_price'],
  voice_order_started: [], voice_input_submitted: ['intent_type'], voice_recognition_succeeded: ['recognition_status', 'response_time_ms'], voice_recognition_failed: ['recognition_status', 'error_type', 'response_time_ms'], voice_intent_matched: ['intent_type', 'product_id'], voice_intent_unmatched: ['intent_type', 'error_type'], voice_ui_navigated: ['target_screen', 'product_id'], voice_result_confirmed: ['product_id'], voice_retry_requested: ['error_type'], input_method_switched: ['from_input_method', 'to_input_method', 'switch_reason'], voice_order_ended: ['exit_reason'],
  cart_item_removed: CART, cart_quantity_changed: CART, cart_clear_requested: CART, cart_clear_cancelled: CART, cart_cleared: CART, cart_item_edited: CART,
  order_review_viewed: ['cart_item_count', 'cart_unique_product_count', 'cart_amount', 'order_type'], continue_shopping_selected: [], order_reviewed: ['cart_item_count', 'cart_unique_product_count', 'cart_amount', 'order_type'],
  payment_screen_viewed: ['order_amount', 'currency'], payment_instruction_viewed: ['payment_method'], disposable_selected: ['item_count'], disposable_skipped: [], stamp_result: ['result'], benefit_selected: ['benefit_type'], benefit_applied: ['benefit_type', 'discount_amount'], benefit_application_failed: ['benefit_type', 'error_type'], stamp_selected: ['benefit_type'], payment_method_selected: ['payment_method'], payment_started: ['payment_method', 'order_amount', 'final_amount', 'currency'], payment_succeeded: ['payment_method', 'payment_status', 'order_amount', 'final_amount', 'currency', 'duration_seconds'], payment_failed: ['payment_method', 'payment_status', 'error_type', 'duration_seconds'], payment_status_unknown: ['payment_method', 'payment_status', 'error_type', 'duration_seconds'], order_submission_failed: ['error_type'], order_completed: ['payment_method', 'payment_status', 'order_amount', 'final_amount', 'currency', 'duration_seconds'],
  session_warning_viewed: ['extension_count', 'remaining_time_seconds'], session_extended: ['extension_count', 'remaining_time_seconds'], session_resumed: ['remaining_time_seconds'], session_timed_out: ['exit_reason'], order_cancelled: ['exit_reason'], help_opened: ['help_type'],
};
const STAGES = new Set(['start', 'menu', 'customization', 'cart', 'review', 'payment', 'completion']);
const SENSITIVE = /customer_name|phone|card_number|barcode|coupon_code|transcript|email|address|auth|token/i;
const RESET_FIELDS = [...new Set([...COMMON, ...Object.values(EVENTS).flat()])];
const memory = { session: null, recent: new Map(), debug: [] };
const storage = {
  get() { try { return JSON.parse(sessionStorage.getItem('uxpresso_order_session')); } catch { return memory.session; } },
  set(v) { memory.session = v; try { v ? sessionStorage.setItem('uxpresso_order_session', JSON.stringify(v)) : sessionStorage.removeItem('uxpresso_order_session'); } catch {} },
};
const uuid = () => globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const now = () => Date.now();
const enabled = () => CONFIG.enabled === true;
const validInput = (v) => ['touch', 'voice', 'system'].includes(v) ? v : 'system';

export function initGTM() {
  const id = String(CONFIG.gtmId || '');
  if (typeof document === 'undefined' || !enabled() || !/^GTM-[A-Z0-9]+$/.test(id) || document.querySelector(`script[data-gtm-id="${id}"]`)) return false;
  globalThis.dataLayer = globalThis.dataLayer || [];
  globalThis.dataLayer.push({ 'gtm.start': now(), event: 'gtm.js' });
  const script = document.createElement('script');
  script.async = true; script.dataset.gtmId = id; script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
  const frame = document.createElement('iframe');
  frame.src = `https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(id)}`; frame.height = '0'; frame.width = '0'; frame.hidden = true;
  const noScript = document.createElement('noscript'); noScript.append(frame); document.body.prepend(noScript);
  return true;
}

export function getOrderSession() { return storage.get(); }
export function startOrderSession({ inputMethod = 'touch' } = {}) {
  const current = getOrderSession();
  if (current && !['completed', 'cancelled', 'timed_out', 'payment_status_unknown'].includes(current.order_status)) return current;
  const session = { kiosk_order_id: uuid(), started_at: now(), ended_at: null, ui_version: CONFIG.uiVersion || 'to_be', order_type: '', current_stage: 'start', session_input_mode: inputMethod === 'voice' ? 'voice_only' : 'touch_only', order_status: 'started', environment: CONFIG.environment || 'development', is_test_order: CONFIG.isTestOrder !== false, event_sequence: 0, extension_count: 0, completed_event_sent: false };
  storage.set(session);
  trackEvent('order_started', {}, { inputMethod, once: true });
  return session;
}
export function resetOrderSession() { storage.set(null); memory.recent.clear(); }
export function setOrderStage(stage, status) { const s = getOrderSession(); if (!s) return; if (STAGES.has(stage)) s.current_stage = stage; if (status && s.order_status !== 'payment_status_unknown') s.order_status = status; storage.set(s); }
// 주문의 첫 진입 경로. 이후 이벤트에 계속 붙는다
export function setEntrySource(source) { const s = getOrderSession(); if (!s || s.entry_source || !source) return; s.entry_source = source; storage.set(s); }
export function setOrderType(orderType) { const s = getOrderSession(); if (!s) return; s.order_type = orderType; storage.set(s); }
export function incrementExtension() { const s = getOrderSession(); if (!s) return 0; s.extension_count += 1; storage.set(s); return s.extension_count; }

function safeProperties(name, properties) {
  const allowed = new Set(EVENTS[name] || []), out = {};
  for (const [key, value] of Object.entries(properties || {})) {
    if (!(allowed.has(key) || key === 'entry_source') || SENSITIVE.test(key) || value == null) continue;
    if (key === 'items') out.items = Array.isArray(value) ? value.slice(0, 20).map(({ item_id, item_name, price, quantity, item_category, item_variant }) => ({ item_id, item_name, price, quantity, item_category, item_variant })) : [];
    else if (['string', 'number', 'boolean'].includes(typeof value)) out[key] = typeof value === 'string' ? value.slice(0, 100) : value;
  }
  return out;
}
export function trackEvent(name, properties = {}, { inputMethod = 'system', once = false, dedupeKey = '' } = {}) {
  if (!enabled() || !Object.hasOwn(EVENTS, name)) return false;
  const s = getOrderSession();
  const input = validInput(inputMethod);
  if (s) {
    s.event_sequence += 1;
    if (input !== 'system' && ['menu', 'customization'].includes(s.current_stage)) {
      const next = input === 'voice' ? 'voice_only' : 'touch_only';
      if (s.session_input_mode !== next) s.session_input_mode = 'mixed';
    }
  }
  const extra = safeProperties(name, properties);
  const key = dedupeKey || `${name}:${JSON.stringify(extra)}`;
  const last = memory.recent.get(key);
  if ((once && last) || (last && now() - last < 300)) { if (s) { s.event_sequence -= 1; storage.set(s); } return false; }
  memory.recent.set(key, now());
  const payload = { event: name, event_id: uuid(), kiosk_order_id: s?.kiosk_order_id || undefined, ui_version: s?.ui_version || CONFIG.uiVersion || 'to_be', order_stage: s?.current_stage || 'start', input_method: input, environment: s?.environment || CONFIG.environment || 'development', is_test_order: s?.is_test_order ?? (CONFIG.isTestOrder !== false), elapsed_time_ms: s ? now() - s.started_at : 0, event_sequence: s?.event_sequence || 0, session_input_mode: s?.session_input_mode || undefined, entry_source: s?.entry_source || undefined, ...extra };
  if (s) storage.set(s);
  globalThis.dataLayer = globalThis.dataLayer || [];
  try { globalThis.dataLayer.push(Object.fromEntries(['event', ...RESET_FIELDS].map((key) => [key, undefined]))); globalThis.dataLayer.push(payload); } catch { return false; }
  if (CONFIG.debug) { memory.debug.push({ ...payload, timestamp: new Date().toISOString(), tracking_status: 'dataLayer_pushed' }); console.debug('[analytics]', payload); }
  return true;
}
export function completeOrderSession(properties = {}) {
  const s = getOrderSession(); if (!s || s.completed_event_sent) return false;
  setOrderStage('completion', 'completed');
  const sent = trackEvent('order_completed', properties, { inputMethod: 'system', once: true, dedupeKey: `order_completed:${s.kiosk_order_id}` });
  const done = getOrderSession(); done.completed_event_sent = sent; done.ended_at = now(); done.order_status = 'completed'; storage.set(done); return sent;
}
export function endOrderSession(reason, properties = {}) {
  const s = getOrderSession(); if (!s) return false;
  const map = { cancelled: 'order_cancelled', timed_out: 'session_timed_out', payment_status_unknown: 'payment_status_unknown' };
  const event = map[reason]; if (!event) return false;
  const sent = trackEvent(event, { exit_reason: reason, payment_status: reason, ...properties }, { inputMethod: 'system', once: true, dedupeKey: `${event}:${s.kiosk_order_id}` });
  const ended = getOrderSession(); ended.order_status = reason; ended.ended_at = now(); storage.set(ended); return sent;
}
export function cartMetrics(items, total) { return { cart_item_count: items.reduce((n, i) => n + i.qty, 0), cart_unique_product_count: new Set(items.map((i) => i.pid)).size, cart_amount: total }; }
export function getDebugEvents() { return memory.debug.map((x) => ({ ...x })); }
export function exportDebugEvents(format = 'json') {
  const rows = getDebugEvents();
  if (format !== 'csv') return JSON.stringify(rows, null, 2);
  const keys = [...new Set(rows.flatMap(Object.keys))];
  const cell = (value) => `"${String(value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : value).replaceAll('"', '""')}"`;
  return [keys.map(cell).join(','), ...rows.map((row) => keys.map((key) => cell(row[key])).join(','))].join('\n');
}

initGTM();
globalThis.UXPRESSOAnalytics = { getOrderSession, getDebugEvents, exportDebugEvents, resetOrderSession };
