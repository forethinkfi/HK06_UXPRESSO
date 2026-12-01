// v2-I 시안의 흐름·모션을 디자인 시스템 v6로 옮긴 비공식 프로토타입. 가격·분류는 시연용(menu-data.json).
import { cartSummary } from './cart-summary.js';
import { createLive } from './live-adapter.js'; // Gemini Live 음성 주문 연결부 (AI 코드는 live-adapter.js·../live-client.js·서버 lib/에 있다)
import { cartMetrics, completeOrderSession, endOrderSession, getOrderSession, incrementExtension, resetOrderSession, setEntrySource, setOrderStage, setOrderType, startOrderSession, trackEvent } from './analytics.js';
const IMG = 'https://ik.imagekit.io/siney0051/%EB%A9%94%EA%B0%80%EC%BB%A4%ED%94%BC_%ED%82%A4%EC%98%A4%EC%8A%A4%ED%81%AC_IMG/mega_kiosk/';
const { categories: CATS, recommended, products } = await fetch('menu-data.json').then((r) => r.json()).catch(() => {
  document.getElementById('screen').innerHTML = '<p class="load-fail">메뉴를 불러오지 못했어요.<br>직원에게 알려 주세요.</p>';
  return new Promise(() => {});
});
const P = Object.fromEntries(products.map((p) => [p.id, p]));
const REC = recommended.map((n) => products.find((p) => p.name === n)).filter(Boolean);
const IDLE_MS = 120000, GRACE_S = 60;
// 개발용 시험 스위치. 화면에는 버튼이 없고 주소로만 켠다 (?scenario=pay-unknown, ?soldout=d107 등)
const QUERY = new URLSearchParams(location.search), SCENARIO = QUERY.get('scenario') || '';
// 일회용품: 시연용 구성이며 실제 매장 정책이 아니다. 포장 주문에서만 묻는다
const DISPOSABLES = [
  { id: 'straw', label: '빨대', drinks: true }, { id: 'stick', label: '스틱', drinks: true },
  { id: 'carrier', label: '컵 캐리어', drinks: true }, { id: 'bag', label: '포장 봉투' },
];

const tagged = (...t) => [{ n: '전체' }, ...t.map(([n, tag]) => ({ n, f: (p) => p.tags.includes(tag || n) }))];
// 제조 방식보다 고객이 찾는 이름으로 나눈다. 어디에도 안 맞는 상품은 '전체'에서 보인다
const AMERICANO = { n: '아메리카노', f: (p) => /리카노/.test(p.name) };
const SUBS = [
  tagged(['콜라보 메뉴', 'c0:콜라보']),
  [{ n: '전체' }, { n: '커피', f: (p) => p.coffee }, { n: '음료', f: (p) => p.kind === 'd' && !p.coffee }, { n: '푸드', f: (p) => p.kind === 'f' }],
  [{ n: '전체' }, AMERICANO, ...tagged(['라떼', 'c2:라떼'], ['콜드브루', 'c2:콜드브루']).slice(1)],
  [{ n: '전체' }, AMERICANO, { n: '라떼', f: (p) => /라떼|카푸치노|마끼아또|모카/.test(p.name) }],
  tagged(['라떼·밀크', 'c4:라떼·밀크'], ['스무디·프라페', 'c4:스무디·프라페'], ['주스·에이드', 'c4:주스·에이드'], ['기타 음료', 'c4:기타 음료']),
  tagged(['과일차', 'c5:과일차'], ['허브티', 'c5:허브·블렌딩 티'], ['아이스티', 'c5:아이스티']),
  tagged(['베이커리', 'c6:베이커리'], ['디저트', 'c6:디저트'], ['간식', 'c6:샌드위치·간식']),
  tagged(['굿즈', 'c7:굿즈'], ['콜라보', 'c7:콜라보 상품']),
];
const PAGE_SIZE = 8; // 4열 × 2행
const VOICE_PAGE_SIZE = 4; // 음성 안내가 아래 줄 자리를 쓰는 동안에는 한 줄만
// 운영 설정: 상품 정보는 menu-data.json을 참조하고 여기에는 id만 둔다 (판매 순위가 아니다)
const QUICK = { enabled: true, productIds: ['d100', 'd107', 'd103'], maxItems: 3 };
// 광고 그림은 메가MGC커피 홈페이지 메인 배너를 주소로만 연결한다(2026-12-01 확인, 저장소에 복사하지 않음).
// 못 불러오면 첫 상품의 사진과 이름으로 대신한다
const BANNER = 'https://img.mega-mgccoffee.com/megahp/manager/upload/main/';
const PROMO = {
  enabled: true, intervalMs: 8000, transitionMs: 250, autoPlay: true,
  // category·sub: 누르면 가는 목록(대분류·소분류 번호). productIds: 배너에 실린 상품
  items: [
    { promotionId: 'party-new', promotionName: '오늘 MGC네로 초대할게 신메뉴', image: '20261021184121_1792575681532_7VzrQ1XUR2.jpg', category: 0, sub: 0, productIds: ['d001', 'd002', 'd003', 'f001', 'f002'], enabled: true },
    { promotionId: 'today-latte', promotionName: '오늘 기분 라떼', image: '20260902202656_1788348416411_Wxh4yM4Wdt.jpg', category: 4, sub: 1, productIds: ['d007', 'd008'], enabled: true },
    { promotionId: 'wish-goods', promotionName: 'WISH UPON A STAR 상품', image: '20260708210826_1783512506914_KxWefImj4k.jpg', category: 7, sub: 0, productIds: ['g008', 'g009'], enabled: true },
  ],
};
const promos = PROMO.enabled ? PROMO.items.filter((x) => x.enabled && x.productIds.some((id) => P[id] && !P[id].soldOut)) : [];
promos.forEach((x) => { new Image().src = BANNER + x.image; }); // 전환할 때 빈 화면이 비치지 않게 미리 받는다
const quick = QUICK.enabled ? QUICK.productIds.map((id) => P[id]).filter(Boolean).slice(0, QUICK.maxItems) : [];
// 마케팅 배지는 상품당 하나: 운영 지정 → 콜라보 → NEW → BEST
// BEST는 판매 데이터가 없어 비워 둔다. 팀이 정한 상품 id를 넣으면 표시된다(임의로 고르지 않는다)
const BEST_IDS = [];
const BADGES = { NEW: ['new', 'NEW', '신메뉴'], BEST: ['best', 'BEST', '인기 메뉴'], 콜라보: ['collab', '콜라보', '콜라보 메뉴'] };
const badgeOf = (p) => p.marketingBadge || (p.badge === '콜라보' ? '콜라보' : p.badge === 'NEW' ? 'NEW' : p.isBest || BEST_IDS.includes(p.id) ? 'BEST' : '');
const badge = (p) => { const b = BADGES[badgeOf(p)]; return b ? `<span class="badge m-${b[0]}" role="img" aria-label="${b[2]}">${b[1]}</span>` : ''; };
// 온도에 따라 값이 다르면 '~'로 시작 가격임을 알린다
const fromPrice = (p) => { const v = Object.values(p.sample_price); const min = Math.min(...v); return won(min) + (v.some((x) => x !== min) ? '~' : ''); };
const UTT = { recommend: '메뉴 추천해 줘', decaf: '디카페인 보여줘', newm: '새로 나온 메뉴 있어?', ice2: '아이스 아메리카노 두 잔 주세요', latte: '카페라떼 주세요', pay: '결제해 줘', done: '이제 됐어', fail: '(잡음) 인식 실패 시연', hot: '따뜻하게 주세요', shot: '샷 하나 추가해 줘', two: '두 잔 주세요', add: '이걸로 담아줘' };

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const won = (n) => n.toLocaleString('ko-KR') + '원';
const icon = (n) => `<i data-lucide="${n}"></i>`;
const icons = () => window.lucide?.createIcons();
const src = (p, temp) => { const f = p.images[temp] || p.images.ICE || p.images.HOT || p.images.one; return `${IMG}${f.split('_')[0]}/${f}`; };
const pic = (p, temp, cls = '') => `<img class="mult ${cls}" src="${src(p, temp)}" alt="" data-name="${p.name.replaceAll('"', '&quot;')}">`;
// 불러오지 못한 그림은 숨기고 글자로 대신한다. 결제 수단은 타일에 이름이 있어 그림만 숨긴다
addEventListener('error', (e) => {
  const img = e.target;
  if (img.tagName !== 'IMG' || img.hidden) return;
  img.hidden = true;
  if (img.closest('.mark')) return;
  const text = document.createElement('span');
  text.className = 'img-fallback';
  text.textContent = img.classList.contains('logo') ? '메가MGC커피' : img.dataset.name || img.alt || '이미지 준비 중';
  if (img.classList.contains('logo')) text.classList.add('logo');
  img.after(text);
}, true);
// 옵션: { shot: 1, syrup: 1 } — 값은 고른 항목의 순번, 0(기본)은 저장하지 않는다
const chosen = (id, opts) => P[id].options.filter((g) => opts[g.id]).map((g) => ({ group: g, choice: g.choices.find((c) => +c.id === opts[g.id]) }));
const unit = (id, temp, opts = {}) => P[id].sample_price[temp || (P[id].temps.length ? dtemp(P[id]) : 'one')] + chosen(id, opts).reduce((a, o) => a + o.choice.price, 0);
const label = (p) => p.displayName || p.name; // 목록·홈·장바구니 요약용. 상세와 주문 내역은 정식 name
const dtemp = (p) => (p.temps.includes('HOT') ? 'HOT' : p.temps[0] || null);

const stage = $('#stage'), screen = $('#screen'), voiceEl = $('#voice'), fx = $('#fx'), dlg = $('#dlg'), sess = $('#sess');
let S, timers = [], rotate, idle;
const calmOS = matchMedia('(prefers-reduced-motion: reduce)').matches;
// paused: 광고 자동 전환 정지(고객이 멈추면 다시 켜지 않는다)
const freshHome = () => ({ i: 0, paused: !PROMO.autoPlay || calmOS, calm: false, longTime: false, holding: false, held: null, elapsed: 0, seen: new Set() });
let home = freshHome(); // 홈의 프로모션 상태. 고객이 바뀌면 초기화
const fresh = () => ({ screen: '', cat: 1, sub: 0, page: 1, size: PAGE_SIZE, listKey: '', items: [], opt: null, type: '', stamp: false, disp: [], pick: [], fail: null, orderNo: '', method: null, key: '', attempt: 0, uid: 0, voice: null });
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; clearInterval(rotate); };
const total = () => S.items.reduce((a, i) => a + i.unit * i.qty, 0);
const count = () => S.items.reduce((a, i) => a + i.qty, 0);
if (P[QUERY.get('soldout')]) P[QUERY.get('soldout')].soldOut = true;
const idleMs = () => (home.longTime ? IDLE_MS * 2 : IDLE_MS);
const idleCopy = () => `${idleMs() / 60000}분 동안 조작이 없으면 종료 안내가 표시돼요.`;
const dispNames = () => DISPOSABLES.filter((d) => S.disp.includes(d.id)).map((d) => d.label).join(', ');
const soldOutInCart = () => S.items.some((i) => P[i.pid].soldOut);
const itemName = (i) => {
  const extra = [i.temp, ...chosen(i.pid, i.opts).map(({ group, choice }) => (group.id === 'ice' ? `얼음 ${choice.label}` : choice.label))].filter(Boolean);
  return P[i.pid].name + (extra.length ? ` (${extra.join(' · ')})` : '');
};

const logo = '<img class="logo" src="logo.svg" alt="메가MGC커피">';
const voiceBtn = () => `<button class="btn ${S.voice ? 'btn-secondary' : 'btn-voice'}" data-a="voice" id="vbtn">${icon('mic')}${S.voice ? '음성 종료' : '음성 주문'}</button>`;
const helpBtn = () => `<button class="btn btn-text" data-a="help">${icon('circle-help')}도움말</button>`;
// 모든 주문 화면 공통: 왼쪽 이동, 가운데 로고, 오른쪽 도움말. 음성은 메뉴와 상품 화면에만 둔다
const NAV = { home: ['home', 'house', '처음으로'], menu: ['menu', 'chevron-left', '메뉴로'], edit: ['cancelEdit', 'chevron-left', '주문서로'], review: ['home', 'house', '처음으로'], pay: ['review', 'chevron-left', '주문서로'] };
const header = (back = 'home') => {
  const [act, ic, label] = NAV[back];
  return `<header class="hdr"><button class="btn btn-text" data-a="${act}">${icon(ic)}${label}</button>${logo}<div class="hdr-right">${back === 'review' || back === 'pay' ? helpBtn() : ''}${back === 'home' || back === 'menu' ? voiceBtn() : ''}</div></header>`;
};
const steps = (cur) => `<ol class="steps">${['메뉴 선택', '주문 확인', '할인·결제', '주문 완료']
  .map((n, i) => `<li class="${i < cur ? 'past' : i === cur ? 'now' : ''}" ${i === cur ? 'aria-current="step"' : ''}>${i < cur ? '✓ ' : ''}${n}</li>`).join('')}</ol>`;
const cupPath = 'M18 14h84l-10 108q-1 10-11 10H39q-10 0-11-10z';
const cupSvg = (id, w, h, stroke, inner) => `<svg viewBox="0 0 120 140" width="${w}" height="${h}" aria-hidden="true"><defs><clipPath id="${id}"><path d="${cupPath}"/></clipPath></defs><g clip-path="url(#${id})">${inner}</g><path d="${cupPath}" fill="none" stroke="${stroke}" stroke-width="5" stroke-linejoin="round"/><rect x="8" y="4" width="104" height="14" rx="4" fill="${stroke}"/></svg>`;
const wavePath = (fill, cls) => `<path class="${cls}" d="M-120 0q30-14 60 0t60 0t60 0t60 0t60 0t60 0V240H-120z" fill="${fill}"/>`;

// 공식 로고 파일이 있는 항목만 이미지로 보여준다. 결제사 로고는 그리지 않고 기능 아이콘으로 대신한다.
// 로고를 받으면 LOGOS에 'id: 경로'를 추가하면 된다.
const LOGOS = { cjgift: 'pay/cjgift.png', cjone: 'pay/cjone.png', daangn: 'pay/daangn.webp', hana: 'pay/hana.png', kakao: 'pay/kakao.png', kbpay: 'pay/kbpay.png', kia: 'pay/kia.png', kt: 'pay/kt.png', mpoint: 'pay/mpoint.png', naver: 'pay/naver.png', paybook: 'pay/paybook.png', payco: 'pay/payco.png', sol: 'pay/sol.png', tmem: 'pay/tmem.png', uju: 'pay/uju.png', zero: 'pay/zero.png', megacoupon: 'pay/mega.png', prepaid: 'pay/mega.png' };
const WHITE_LOGOS = ['cjone', 'uju']; // 흰색 로고는 색을 바꾸지 않고 검은 바탕에 올린다
const PAY_ICONS = { card: 'credit-card', appcard: 'qr-code', mobilegift: 'gift', cjgift: 'gift', cash: 'banknote', mpoint: 'coins', stamp: 'stamp', kt: 'ticket-percent', tmem: 'ticket-percent', cjone: 'coins', kia: 'ticket-percent', uju: 'ticket-percent' };
const PAY_LABEL = { card: ['카드 결제', '삼성페이'], appcard: ['앱카드', 'QR·바코드'], mobilegift: ['모바일 상품권', '교환권·금액권'] };
// 로고마다 비율이 달라 눈에 보이는 크기를 맞춘 표시 크기 [너비, 높이]. 원본은 변형하지 않는다(비율 유지)
const LOGO_SIZE = { kakao: [116, 48], naver: [120, 40], payco: [128, 30], zero: [124, 28], paybook: [132, 31], hana: [56, 56], kbpay: [56, 56], sol: [56, 56], daangn: [101, 46], mpoint: [56, 56], cjgift: [144, 27], megacoupon: [140, 36], prepaid: [140, 36], kt: [124, 20], tmem: [128, 20], cjone: [110, 30], kia: [150, 14], uju: [98, 36] };
// 첫 화면에서 로고를 메모리(blob)에 담아 둔다. 주문 중 서버 연결이 끊겨도 결제 화면의 로고가 남는다
const logoCache = {};
for (const path of new Set(Object.values(LOGOS))) fetch(path).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => { logoCache[path] = URL.createObjectURL(b); }).catch(() => {});
const mark = (id) => `<span class="mark${LOGOS[id] ? ' has-logo' : ''}${WHITE_LOGOS.includes(id) ? ' dark' : ''}">${LOGOS[id] ? `<img src="${logoCache[LOGOS[id]] || LOGOS[id]}" data-logo="${LOGOS[id]}" alt="" width="${LOGO_SIZE[id][0]}" height="${LOGO_SIZE[id][1]}">` : icon(PAY_ICONS[id] || 'smartphone')}</span>`;

const OPTION_TITLE = { shot: '샷 추가', syrup: '시럽 추가', ice: '얼음 양' };
const OPTION_HELP = { shot: '커피를 더 진하게 드시고 싶을 때 선택하세요.' };
const TEMP_KR = { HOT: '따뜻하게', ICE: '차갑게' };

/* ---------- screens ---------- */
// 결제 중·결과 화면은 로고만 둔다. 뒤로 가기는 화면 안의 버튼으로만 한다
const plainHeader = `<header class="hdr"><span></span>${logo}<span></span></header>`;
const resultScreen = (label, ic, tone, title, body, actions) => `<section class="scr flow" aria-label="${label}">${plainHeader}
  <div class="flow-body" role="alert"><span class="result-icon ${tone}" aria-hidden="true">${icon(ic)}</span><h1>${title}</h1><p class="desc">${body}</p>
    <p class="check-msg" role="status"></p><p class="mock-note">시연용 모의 결제예요. 실제로 결제되지 않아요.</p></div>
  <div class="flow-actions">${actions}</div></section>`;
// 개념 그림: 실제 단말기 모양·투입 방향·스캔 위치를 확정하지 않는다
const ILLUST = {
  card: '<svg viewBox="0 0 200 220" width="360" height="396" aria-hidden="true"><rect x="30" y="10" width="140" height="180" rx="14" fill="#E5E5E5" stroke="#767676" stroke-width="2"/><rect x="48" y="28" width="104" height="52" rx="6" fill="#fff"/><rect x="46" y="136" width="108" height="12" rx="6" fill="#171717"/><rect x="68" y="142" width="64" height="70" rx="8" fill="#FFDC00" stroke="#171717" stroke-width="2"/></svg>',
  phone: '<svg viewBox="0 0 200 220" width="360" height="396" aria-hidden="true"><rect x="52" y="10" width="96" height="200" rx="16" fill="#E5E5E5" stroke="#767676" stroke-width="2"/><rect x="64" y="34" width="72" height="138" rx="8" fill="#fff"/><path d="M78 62h18v18H78zM104 62h18v18h-18zM78 88h18v18H78zM106 90h6v6h-6zM116 100h6v6h-6z" fill="#171717"/><path d="M78 128v30M86 128v30M92 128v30M102 128v30M108 128v30M118 128v30" stroke="#171717" stroke-width="3"/><rect x="88" y="188" width="24" height="6" rx="3" fill="#FFDC00"/></svg>',
};
const VIEWS = {
  start() {
    return `<section class="scr start" aria-label="주문 시작">
      <header class="hdr"><span></span>${logo}<span></span></header>
      <h1 class="sr-only">주문 시작</h1>
      <div class="ad">
        <button class="ad-body" data-a="promo"></button>
        ${promos.length > 1 ? '<button class="ad-motion" data-a="adToggle"></button>' : ''}
      </div>
      <div class="entry">
        ${quick.length ? `<div class="quick"><h2>대표 커피 바로 주문</h2><div>${quick.map((p) => `<button data-a="quick" data-v="${p.id}" ${p.soldOut ? 'disabled' : ''}><span class="shot">${pic(p, 'ICE')}${badge(p)}</span><b>${label(p)}</b><strong>${p.soldOut ? '품절 · ' : ''}${fromPrice(p)}</strong></button>`).join('')}</div></div>` : ''}
        <button class="all-menu" data-a="allMenu">전체 메뉴 보기${icon('chevron-right')}</button>
        <button class="btn-voice voice-cta" data-a="startVoice"><span class="mic">${icon('mic')}</span><span class="txt"><b>음성으로 주문하기</b><small>“아이스 아메리카노 두 잔 주세요”</small></span></button>
      </div>
      <footer class="home-foot"><button class="btn btn-text" data-a="help">${icon('circle-help')}이용 방법</button>
        <p class="notice">UXPRESSO 비공식 프로토타입<br>가격은 시연용</p>
        <button class="btn btn-text" data-a="staff">${icon('bell-ring')}직원 호출</button></footer>
    </section>`;
  },
  menu() {
    return `<section class="scr" aria-label="메뉴 선택">${header()}
      <div class="nav-group">
        <div class="cats" role="tablist" aria-label="카테고리">${CATS.map((n, i) => `<button role="tab" data-a="selCat" data-v="${i}">${n}</button>`).join('')}</div>
        <div class="subs" role="tablist" aria-label="세부 분류"></div>
      </div>
      <h2 class="sr-only list-sr"></h2>
      <div id="grid"></div>
      <nav class="pager" aria-label="메뉴 페이지">
        <button class="btn" data-a="page" data-v="-1" aria-label="이전 메뉴 페이지">${icon('chevron-left')}이전</button>
        <p role="status"></p>
        <button class="btn" data-a="page" data-v="1" aria-label="다음 메뉴 페이지">다음${icon('chevron-right')}</button>
      </nav>
      <footer class="cart">
        <div class="session"><p role="status">${idleCopy()}</p><button class="btn btn-secondary" data-a="extend">시간 연장</button></div>
        <div class="cart-box">
          <div class="cart-head"><div class="cart-title">${icon('shopping-cart')}<b>장바구니</b><b class="count"></b></div><button class="btn clear" data-a="askClear">전체 삭제</button></div>
          <div class="cart-body">
            <div class="products"></div>
            <div class="order"><p class="amount"><span>주문금액</span><strong></strong></p><button class="btn btn-primary" data-a="review">주문 확인</button></div>
          </div>
        </div>
        <p class="added" role="status"></p>
      </footer></section>`;
  },
  opt() {
    const p = P[S.opt.pid];
    const group = (title, badge, help, body, attrs = '') => `<div class="group" ${attrs}><div class="label"><h2>${title}</h2>${badge}</div>${help ? `<p class="desc">${help}</p>` : ''}${body}</div>`;
    const only = p.temps.length === 1 ? p.temps[0] : '';
    const temps = !p.temps.length ? '' : only
      ? group('온도', '', `${TEMP_KR[only]}만 주문할 수 있는 메뉴예요.`, `<p class="temp-only"><b>${only}</b> · ${TEMP_KR[only]}</p>`)
      : group('온도', '<span class="badge">필수</span>', '어떤 온도로 드시겠어요?', `<div class="picks temp" role="radiogroup" aria-label="온도">${p.temps.map((t) => `<button role="radio" data-a="temp" data-v="${t}"><b>${t}</b><span>${TEMP_KR[t]}</span></button>`).join('')}</div>`, 'id="tempGroup"');
    const groups = p.options.map((g) => {
      const buttons = g.choices.map((c) => `<button role="radio" data-a="option" data-g="${g.id}" data-v="${c.id}"><span>${c.label}</span><small>${c.price ? '+' : ''}${won(c.price)}</small></button>`).join('');
      return group(OPTION_TITLE[g.id] || g.label, `<span class="badge opt">${g.required ? '필수' : '선택'}</span>`, OPTION_HELP[g.id] || g.help,
        `<div class="picks" role="radiogroup" aria-label="${OPTION_TITLE[g.id] || g.label}">${buttons}</div>`, g.onlyTemp ? `data-only="${g.onlyTemp}"` : '');
    }).join('');
    return `<section class="scr" aria-label="옵션 선택">${header(S.opt.editId ? 'edit' : 'menu')}
      <div class="hero">
        <img class="mult" id="optImg" alt="${p.name}">
        <div><h1>${p.name}</h1><p class="base"><span>기본 가격</span><strong id="unit"></strong></p><p class="caution" id="caution"></p>
          <button class="btn info-btn" data-a="more" aria-haspopup="dialog">${icon('info')}<span>상품·영양정보</span>${icon('chevron-right')}</button></div>
      </div>
      <div class="sheet">${temps}${groups}${temps || groups ? '' : `<p class="plain-desc">${p.description}</p>`}</div>
      <p class="strip" hidden></p>
      <div class="cta-bar">
        <div class="order-row">
          <p class="price-group"><span></span><strong></strong></p>
          <div class="qty-group" role="group" aria-label="수량"><span aria-hidden="true">수량</span>
            <div class="stepper"><button class="icon-btn" data-a="qty" data-v="-1" aria-label="수량 줄이기">${icon('minus')}</button><output></output><button class="icon-btn" data-a="qty" data-v="1" aria-label="수량 늘리기">${icon('plus')}</button></div></div>
        </div>
        <button class="btn btn-primary cta" data-a="add" id="addBtn"></button>
      </div></section>`;
  },
  review() {
    return `<section class="scr" aria-label="주문 확인">${header('review')}${steps(1)}
      <div class="title"><h1>주문 내역을 확인해 주세요.</h1><p class="cap">메뉴와 수량이 맞는지 확인해 주세요.</p></div>
      <div class="rows">${rows(true)}</div>
      <div class="where"><h2>어디에서 드시나요?</h2><div class="tiles2" role="radiogroup" aria-label="식사 방법">
        <button role="radio" data-a="type" data-v="매장에서 먹기">매장에서 먹기</button><button role="radio" data-a="type" data-v="포장하기">포장하기</button></div></div>
      <div class="foot"><p class="hint" role="alert"></p><div class="total"></div>
        <div class="foot-actions"><button class="btn btn-secondary" data-a="menu">메뉴 더 담기</button><button class="btn btn-primary" data-a="toPay">할인·결제하기</button></div></div></section>`;
  },
  pay() {
    const by = Object.fromEntries(methods.map((m) => [m.id, m]));
    const tile = (id, cls = '') => {
      const m = by[id];
      if (!m) return '';
      return `<button class="tile ${cls}" data-a="pay" data-v="${id}" ${m.supported ? '' : 'disabled'}>${mark(id)}<span>${PAY_LABEL[id]?.[0] || m.name}</span>${PAY_LABEL[id]?.[1] ? `<small>${PAY_LABEL[id][1]}</small>` : ''}${m.supported ? '' : '<small>지금은 사용 불가</small>'}</button>`;
    };
    const off = (id, name) => `<button class="tile" disabled>${mark(id)}<span>${name}</span><small>시연에서 사용 불가</small></button>`;
    return `<section class="scr" aria-label="할인과 결제">${header('pay')}${steps(2)}
      <div class="pay-list">
        <div class="step-title"><h2>할인·적립 혜택이 있나요?</h2><span class="badge opt">선택</span></div>
        <p class="cap">해당하는 혜택이 없다면 아래에서 바로 결제할 수 있어요.<br>현재 시연에서는 스탬프 적립만 지원해요.</p>
        <div class="discounts">
          <button class="tile" data-a="stampOpen">${mark('stamp')}<span>스탬프 적립</span>${S.stamp ? '<span class="stamp">번호 등록</span>' : ''}</button>
          ${off('kt', 'KT 멤버십')}${off('tmem', 'T 멤버십')}${off('cjone', 'CJ ONE 포인트')}
          ${off('kia', '기아멤버스')}${off('uju', 'SKT 우주패스')}${off('megacoupon', '메가쿠폰')}
        </div>
        <div class="step-title"><h2>어떻게 결제하시겠어요?</h2></div>
        <h3>카드 결제</h3>
        <div class="methods two">${tile('card', 'big')}${tile('appcard', 'big')}</div>
        <h3>간편결제</h3>
        <div class="methods">${['kakao', 'payco', 'naver', 'zero', 'paybook', 'hana', 'kbpay', 'sol', 'daangn', 'alipay'].map((id) => tile(id)).join('')}</div>
        <h3>상품권 및 기타 결제</h3>
        <div class="methods">${['mobilegift', 'prepaid', 'cjgift'].map((id) => tile(id)).join('')}${off('mpoint', '현대 M포인트')}${tile('cash')}</div>
        ${methods.length ? '' : '<p class="empty">결제 수단을 불러오지 못했어요.<br>직원에게 알려 주세요.</p>'}
      </div>
      <div class="paybar"><p class="order-type">${S.type}${S.disp.length ? ` · ${dispNames()}` : ''}</p><div><span>주문금액</span><b>${won(total())}</b></div><div><span>할인금액</span><b>${won(0)}</b></div><div class="final"><span>결제할 금액</span><strong>${won(total())}</strong></div></div></section>`;
  },
  guide() {
    const m = S.method, gift = ['mobilegift', 'prepaid', 'cjgift'].includes(m.id);
    const [title, desc] = gift ? ['상품권 바코드를 보여 주세요', '상품권 바코드를 인식기에 보여 주세요.'] : m.howTo || ['직원의 안내를 받아 주세요', ''];
    const kind = m.id === 'card' ? 'card' : 'phone';
    return `<section class="scr flow" aria-label="결제 방법 안내">${plainHeader}
      <div class="flow-body"><p class="flow-method">${PAY_LABEL[m.id]?.[0] || m.name}</p><h1>${title}</h1>
        <figure>${ILLUST[kind]}<figcaption>이해를 돕는 그림이에요. 실제 단말기와 위치가 다를 수 있어요.</figcaption></figure>
        <p class="desc">${desc}</p>
        <p class="amount-label">결제할 금액</p><p class="amount-big">${won(total())}</p></div>
      <div class="flow-actions"><button class="btn btn-primary" data-a="startPay">결제 진행하기 (시연)</button><button class="btn btn-secondary" data-a="changeMethod">결제 수단 변경</button></div></section>`;
  },
  proc() {
    const sending = S.proc === 'order';
    return `<section class="scr proc" aria-label="${sending ? '주문 접수' : '결제 처리'}" aria-live="polite">
      <svg viewBox="0 -70 120 215" width="200" height="358" aria-hidden="true"><defs><clipPath id="cupPay"><path d="${cupPath}"/></clipPath></defs>
        <rect x="48" y="-70" width="24" height="24" rx="4" fill="#171717"/><line class="flow-line" x1="60" y1="-46" x2="60" y2="118" stroke="#6B4226" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 10"/>
        <g clip-path="url(#cupPay)"><g class="liqrise">${wavePath('#FFDC00', 'wave')}</g></g>
        <path d="${cupPath}" fill="none" stroke="#171717" stroke-width="4" stroke-linejoin="round"/><rect x="8" y="4" width="104" height="14" rx="4" fill="#171717"/></svg>
      <div><h1>${sending ? '주문을 접수하고 있어요' : '결제하고 있어요'}</h1><p class="desc">${sending ? '결제는 승인됐어요.' : '결제가 끝날 때까지'} 잠시 기다려 주세요.</p></div>
      <div><p class="amount-label">결제할 금액</p><p class="amount-big">${won(total())}</p></div>
      <p class="proc-state">${sending ? '주문 접수 확인 중' : '결제 승인 확인 중'}</p>
      <p class="notice">모의 결제예요. 실제로 결제되지 않아요.</p></section>`;
  },
  failed() {
    return resultScreen('결제 실패', 'circle-alert', 'error', '결제하지 못했어요', `주문 내역은 그대로 유지돼요.</p><p class="desc">${S.fail.reason} ${S.fail.solution}`,
      '<button class="btn btn-primary" data-a="retryPay">다시 결제하기</button><button class="btn btn-secondary" data-a="changeMethod">다른 결제 수단 선택</button>');
  },
  unknown() {
    return resultScreen('결제 확인 중', 'clock', '', '결제 결과를 확인하고 있어요', '아직 결제가 완료됐는지 확인되지 않았어요.<br>중복 결제를 방지하기 위해 다시 결제하지 마세요.',
      '<button class="btn btn-primary" data-a="checkPay">결제 상태 확인</button><button class="btn btn-secondary" data-a="support">직원 도움 받기</button>');
  },
  submitFail() {
    return resultScreen('주문 접수 확인 필요', 'receipt-text', '', '결제는 완료됐어요', '주문 접수 결과를 확인하지 못했어요.<br>다시 결제하지 말고 직원에게 문의해 주세요.',
      '<button class="btn btn-primary" data-a="checkOrder">주문 상태 확인</button><button class="btn btn-secondary" data-a="support">직원 도움 받기</button>');
  },
  done() {
    const confetti = Array.from({ length: 28 }, (_, i) => `<i style="left:${(i * 137) % 1060}px;animation-delay:${(i % 7) * 90}ms;background:${['#171717', '#fff', '#EBC900'][i % 3]};rotate:${(i * 47) % 360}deg"></i>`).join('');
    const lines = S.items.map((i) => {
      const extra = [i.temp && `${i.temp} · ${TEMP_KR[i.temp]}`, ...chosen(i.pid, i.opts).map(({ group, choice }) => (group.id === 'ice' ? `얼음 ${choice.label}` : choice.label))].filter(Boolean);
      return `<li><div><b>${P[i.pid].name}</b><strong>${i.qty}개</strong></div>${extra.length ? `<p>${extra.join(' · ')}</p>` : ''}</li>`;
    }).join('');
    return `<section class="scr done" aria-label="주문 완료"><div class="confetti" aria-hidden="true">${confetti}</div>
      <div class="check"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></div>
      <h1>주문이 접수됐어요!</h1>
      <p class="num-label">주문번호</p><div class="num">${S.orderNo}</div>
      <p class="guide">주문번호가 호출되면 메뉴를 받아 가세요.</p>
      <div class="summary"><h2>주문 내역</h2><ul>${lines}</ul>
        <dl><div><dt>이용 방식</dt><dd>${S.type}</dd></div>${S.disp.length ? `<div><dt>일회용품</dt><dd>${dispNames()}</dd></div>` : ''}<div><dt>결제 수단</dt><dd>${S.method.name}</dd></div></dl>
        <div class="sum-total"><span>결제금액</span><strong>${won(total())}</strong></div></div>
      <div class="receipts"><h2>영수증이 필요하세요?</h2><div class="pair2"><button class="btn btn-secondary" data-a="receipt" data-v="yes" aria-pressed="false">영수증 받기</button><button class="btn btn-secondary" data-a="receipt" data-v="no" aria-pressed="false">받지 않기</button></div><p id="rmsg" role="status">&nbsp;</p></div>
      <button class="btn btn-home" data-a="goHome">처음으로</button><div class="shrink"></div></section>`;
  },
};

function rows(enter) {
  if (!S.items.length) return '<p class="empty">담은 메뉴가 없어요.<br>메뉴를 더 담아 주세요.</p>';
  return S.items.map((i, n) => {
    const p = P[i.pid];
    const opts = chosen(i.pid, i.opts).map(({ group, choice }) => `<p class="opt-line">${group.id === 'ice' ? `얼음 ${choice.label}` : choice.label}${choice.price ? ` +${won(choice.price)}` : ''}</p>`).join('');
    return `<div class="item ${enter ? 'enter' : ''}" style="animation-delay:${100 + n * 80}ms">${pic(p, i.temp)}
    <div class="info">${p.soldOut ? '<p class="soldout-line" role="alert">선택하신 메뉴가 품절됐어요. <button class="btn btn-link" data-a="menu">다른 메뉴 고르기</button></p>' : ''}<div class="item-head"><b>${p.name}</b><strong>${won(i.unit * i.qty)}</strong></div>${i.temp ? `<p class="temp-line">${i.temp} · ${TEMP_KR[i.temp]}</p>` : ''}${opts}
      <div class="item-foot"><div class="stepper"><button class="icon-btn" data-a="rowQty" data-v="-1" data-id="${i.id}" aria-label="수량 줄이기" ${i.qty <= 1 ? 'disabled' : ''}>${icon('minus')}</button><output>${i.qty}</output><button class="icon-btn" data-a="rowQty" data-v="1" data-id="${i.id}" aria-label="수량 늘리기" ${i.qty >= 9 ? 'disabled' : ''}>${icon('plus')}</button></div>
      <div class="item-actions">${p.temps.length > 1 || p.options.length ? `<button class="btn btn-secondary" data-a="editItem" data-id="${i.id}" aria-label="${itemName(i)} 옵션 수정">옵션 수정</button>` : ''}<button class="btn btn-destructive" data-a="del" data-id="${i.id}" aria-label="${itemName(i)} 삭제">삭제</button></div></div></div></div>`;
  }).join('');
}

/* ---------- 부분 갱신: DOM을 유지해야 CSS 전환이 이어진다 ---------- */
const still = () => home.calm || calmOS;
function setBump(el, text) {
  const changed = el.textContent && el.textContent !== text;
  el.textContent = text;
  if (changed && !still()) el.animate([{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
}
function card(p, section = 'category') {
  const t = dtemp(p);
  return `<button class="card" data-a="open" data-v="${p.id}" data-sec="${section}" ${p.soldOut ? 'disabled' : ''}><span class="shot-bg">${pic(p, t)}${p.soldOut ? '<em class="sold">품절<small>현재 주문할 수 없는 메뉴예요.</small></em>' : ''}</span>${badge(p)}<b>${label(p)}</b><strong>${fromPrice(p)}</strong></button>`;
}
// 현재 분류의 상품. 대표 커피는 앞에 둔다(판매량 순위가 아니라 설정값)
function listFor(c, s) {
  const quickFirst = (list) => [...quick.filter((p) => list.includes(p)), ...list.filter((p) => !quick.includes(p))];
  // 추천메뉴 전체: 대표 커피 → 신메뉴 → 콜라보 → 나머지 추천 (같은 상품은 한 번)
  if (c === 1 && s === 0) return [...new Set([...quick, ...products.filter((p) => p.badge === 'NEW'), ...products.filter((p) => p.badge === '콜라보'), ...REC])];
  const base = c === 1 ? REC : products.filter((p) => p.categories.includes(c));
  const list = base.filter(SUBS[c][s].f || (() => true));
  return c === 2 ? quickFirst(list) : list;
}
const pageSize = () => (S.voice ? VOICE_PAGE_SIZE : PAGE_SIZE);
const totalPages = () => Math.max(1, Math.ceil(listFor(S.cat, S.sub).length / pageSize()));
function listParams(source, previous) {
  const total = listFor(S.cat, S.sub).length;
  return { category_id: String(S.cat), category_name: CATS[S.cat], subcategory_id: String(S.sub), subcategory_name: SUBS[S.cat][S.sub].n, current_page: S.page, previous_page: previous, total_pages: totalPages(), total_products: total, visible_product_count: Math.min(pageSize(), Math.max(0, total - (S.page - 1) * pageSize())), navigation_source: source };
}
function syncMenu() {
  $$('.cats button').forEach((b, i) => b.setAttribute('aria-selected', i === S.cat));
  $('.subs').innerHTML = SUBS[S.cat].map((s, i) => `<button role="tab" data-a="selSub" data-v="${i}" aria-selected="${i === S.sub}">${s.n}</button>`).join('');
  // 한 쪽의 개수가 바뀌면 보고 있던 첫 상품이 있는 쪽으로 맞춘다
  const size = pageSize();
  if (size !== S.size) { S.page = Math.floor(((S.page - 1) * S.size) / size) + 1; S.size = size; }
  const list = listFor(S.cat, S.sub), pages = totalPages();
  S.page = Math.min(Math.max(1, S.page), pages);
  const section = (p) => (S.cat === 1 && S.sub === 0 && quick.includes(p) ? 'signature' : 'category');
  $('.list-sr').textContent = `${CATS[S.cat]} ${SUBS[S.cat][S.sub].n}, 총 ${list.length}개 메뉴`;
  const shown = list.slice((S.page - 1) * size, S.page * size);
  $('#grid').innerHTML = shown.length ? `<div class="grid">${shown.map((p) => card(p, section(p))).join('')}</div>` : '<p class="empty">이 분류는 준비 중이에요.<br>다른 메뉴를 골라 주세요.</p>';
  $('.pager').style.visibility = pages > 1 ? 'visible' : 'hidden';
  $('.pager p').innerHTML = `<b>${S.page}</b> / ${pages}`;
  $('.pager p').setAttribute('aria-label', `${pages}쪽 중 ${S.page}쪽`);
  $('.pager [data-v="-1"]').disabled = S.page <= 1;
  $('.pager [data-v="1"]').disabled = S.page >= pages;
  // 보이는 목록이 바뀐 때만 노출로 센다
  const key = `${S.cat}.${S.sub}.${S.page}.${size}`;
  if (S.listKey !== key) { S.listKey = key; trackEvent('product_list_viewed', listParams(), { inputMethod: 'system' }); }
  icons();
  syncCart();
}
// 쪽 이동. 터치와 음성이 같은 길을 쓴다
function turnPage(d, inputMethod = 'touch') {
  const previous = S.page, next = Math.min(Math.max(1, previous + d), totalPages());
  if (next === previous) return false;
  S.page = next; syncMenu();
  trackEvent('product_page_changed', listParams(inputMethod === 'voice' ? 'voice' : 'pagination', previous), { inputMethod });
  return true;
}
const unitWord = (p) => (p.kind === 'd' ? '잔' : '개');
function syncCart() {
  const c = cartSummary(S.items), n = c.quantity;
  const thumb = (i) => `<span class="thumb-img">${pic(P[i.pid], i.temp)}</span>`;
  let html = '<p class="none">아직 담은 메뉴가 없어요.</p>';
  if (c.kinds === 1) {
    const p = P[c.first.pid];
    html = `<div class="one">${thumb(c.first)}<div class="text"><b>${label(p)}</b><small>${[c.temp, `${n}${unitWord(p)}`].filter(Boolean).join(' · ')}</small></div></div>`;
  } else if (c.kinds) {
    html = `<div class="many"><div class="thumbs">${c.thumbs.map(thumb).join('')}${c.rest ? `<span class="more-kinds" aria-label="그 밖에 ${c.rest}종">+${c.rest}</span>` : ''}</div>
      <div class="text"><b>${label(P[c.first.pid])} 외 ${c.kinds - 1}종</b><small>총 ${c.kinds}종 · ${n}개</small></div></div>`;
  }
  setBump($('.cart .count'), `${n}개`);
  $('.cart .products').innerHTML = html;
  setBump($('.cart .amount strong'), won(total()));
  $('.cart .btn-primary').disabled = !n;
  $('.cart .clear').style.visibility = n ? 'visible' : 'hidden';
}
function syncOpt() {
  const o = S.opt, p = P[o.pid];
  const temp = o.temp || dtemp(p);
  for (const g of p.options) if (g.onlyTemp && o.temp !== g.onlyTemp) delete o.opts[g.id];
  // 온도를 고르기 전에는 확정 금액처럼 보이지 않게 시작 가격으로 적는다
  const need = p.temps.length && !o.temp;
  const priceOf = (opts, qty) => {
    const values = need ? p.temps.map((t) => unit(o.pid, t, opts) * qty) : [unit(o.pid, o.temp, opts) * qty];
    const min = Math.min(...values);
    return won(min) + (values.some((v) => v !== min) ? '~' : '');
  };
  $('#unit').textContent = priceOf({}, 1); // 기본 가격: 옵션·수량을 넣지 않은 값
  $('#optImg').src = src(p, temp);
  $$('.temp button').forEach((b) => b.setAttribute('aria-checked', b.dataset.v === o.temp));
  $$('.group[data-only]').forEach((g) => { g.hidden = g.dataset.only !== o.temp; });
  $$('[data-a=option]').forEach((b) => b.setAttribute('aria-checked', (o.opts[b.dataset.g] || 0) === +b.dataset.v));
  setBump($('.cta-bar .stepper output'), `${o.qty}${unitWord(p)}`);
  $('[data-a=qty][data-v="-1"]').disabled = o.qty <= 1;
  $('[data-a=qty][data-v="1"]').disabled = o.qty >= 9;
  $('.price-group span').textContent = need ? '예상 주문금액' : '주문금액';
  setBump($('.price-group strong'), priceOf(o.opts, o.qty));
  $('#addBtn').disabled = !!need;
  $('#addBtn').textContent = o.editId ? '수정 완료' : '장바구니 담기';
  // 꼭 알아야 하는 안전 정보는 요약에도 보인다
  const high = variantsOf(p, o.temp).filter((v) => caffeineHigh(p.info[v]));
  $('#caution').textContent = high.length ? `${!o.temp && p.temps.length > 1 && high.length === 1 ? `${high[0]} ` : ''}고카페인 함유` : '';
  syncStrip();
}
// 주문 영역 바로 위의 한 줄: 필수 선택 안내가 먼저, 아니면 아래에 옵션이 더 있다는 안내.
// 옵션 영역의 높이만 바뀌므로 담기 버튼은 움직이지 않는다
function syncStrip() {
  const sheet = $('.sheet'), strip = $('.strip'), o = S.opt;
  if (!sheet || !strip || !o) return;
  const need = P[o.pid].temps.length && !o.temp;
  strip.hidden = true;
  const scrollable = sheet.scrollHeight > sheet.clientHeight + 4;
  strip.hidden = !need && !scrollable;
  strip.classList.toggle('need', !!need);
  strip.setAttribute('role', need ? 'alert' : 'presentation');
  const text = need ? '온도를 선택해 주세요.' : `${icon('chevron-down')}아래에 옵션이 더 있어요`;
  if (strip.dataset.text !== text) { strip.dataset.text = text; strip.innerHTML = text; icons(); }
  // 끝까지 내려가면 자리는 두고 글만 감춰 화면이 출렁이지 않게 한다
  strip.style.visibility = need || sheet.scrollHeight - sheet.scrollTop - sheet.clientHeight > 4 ? 'visible' : 'hidden';
}

/* ---------- 상품·영양정보 (아래에서 올라오는 창. 주문 화면은 그대로 둔다) ---------- */
function variantsOf(p, temp) {
  if (temp && p.info[temp]) return [temp];
  const both = p.temps.filter((t) => p.info[t]);
  return both.length ? both : Object.keys(p.info).slice(0, 1);
}
// 데이터의 알레르기 칸에는 '고카페인 함유'가 섞여 있어 나눠서 보여준다
const caffeineHigh = (info) => /고카페인/.test(info?.allergens || '');
const allergensOf = (info) => (info?.allergens || '').replace(/고카페인\s*함유/g, '').replace(/함유/g, '').split(',').map((x) => x.trim()).filter(Boolean).join(', ');
function infoBlock(p, key, heading) {
  const info = p.info[key];
  if (!info) return '<section><p>영양 정보는 확인되지 않았어요.</p><p>알레르기 정보는 직원에게 확인해 주세요.</p></section>';
  const rows = (info.nutrition || []).map((n) => { const m = n.match(/^(\D+?)\s*(\d[\d,.]*.*)$/); return m ? `<div><dt>${m[1].trim()}</dt><dd>${m[2]}</dd></div>` : `<div><dt>${n}</dt><dd></dd></div>`; }).join('');
  const key2 = [['용량', info.volume], ['열량', info.kcal]].filter(([, v]) => v).map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('');
  const allergens = allergensOf(info);
  return `${heading ? `<h3 class="variant">${key} ${TEMP_KR[key] || ''} 기준</h3>` : ''}
    ${key2 ? `<div class="highlights">${key2}</div>` : ''}
    ${rows ? `<section><h3>상세 영양성분</h3><dl>${rows}</dl></section>` : ''}
    <section><h3>카페인</h3><p>${caffeineHigh(info) ? '고카페인 함유' : '고카페인 표시가 없어요.'}</p></section>
    <section><h3>알레르기 유발 성분</h3><p>${allergens || '알레르기 정보는 직원에게 확인해 주세요.'}</p>${allergens ? '<p class="cap">알레르기가 있으면 주문 전에 직원에게 꼭 확인해 주세요.</p>' : ''}</section>`;
}
function infoSheet() {
  const o = S.opt, p = P[o.pid], list = variantsOf(p, o.temp);
  if (S.voice) endVoice('info_sheet'); // 보는 동안 말로 주문이 바뀌지 않게. 닫아도 자동으로 켜지 않는다
  const date = p.info_source.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  open(`<header><h2 id="info-title">상품·영양정보</h2><button class="icon-btn" data-a="closeInfo" aria-label="상품·영양정보 닫기">${icon('x')}</button></header>
    <div class="info-body" tabindex="0">
      <section><h3>${p.name}</h3><p>${p.description || '상품 설명이 등록되지 않았어요.'}</p></section>
      ${list.length ? list.map((k) => infoBlock(p, k, list.length > 1 || (p.temps.length > 1 && !!o.temp))).join('') : infoBlock(p, '', false)}
      <p class="source">메가MGC커피 홈페이지 기준${date ? `(${date})` : ''}이에요. 가격·옵션은 시연용이에요.</p>
    </div>
    <footer><button class="btn black" data-a="closeInfo">닫기</button></footer>`, 'info');
}
function closeInfo() {
  dialogKind = ''; dlg.close();
  screen.inert = voiceEl.inert = false; // close 이벤트보다 먼저 풀어야 버튼에 초점이 돌아간다
  $('.hero [data-a=more]')?.focus({ preventScroll: true, focusVisible: false });
}
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !warning && dlg.open && dlg.classList.contains('info-sheet')) closeInfo(); });

function syncReview(redraw) {
  if (redraw) $('.rows').innerHTML = rows(false);
  $('.total').innerHTML = `<span>주문금액 · 총 ${count()}개</span><strong>${won(total())}</strong>`;
  $$('.tiles2 button').forEach((b) => { b.disabled = !S.items.length; b.setAttribute('aria-checked', b.dataset.v === S.type); });
  $('[data-a=toPay]').disabled = !S.items.length;
  icons();
}

function show(name, inputMethod = 'system') {
  clearTimers();
  S.screen = name;
  if (!['menu', 'opt'].includes(name)) { S.voice = null; live?.stop(); } // 주문 확인부터 마이크를 끈다
  screen.innerHTML = VIEWS[name]();
  if (name === 'menu') syncMenu();
  if (name === 'opt') { $('.sheet').addEventListener('scroll', syncStrip, { passive: true }); syncOpt(); }
  if (name === 'review') syncReview();
  if (name === 'start') startHome();
  if (name === 'done') later(reset, 20000);
  if (name === 'start') { setOrderStage('start'); trackEvent('start_screen_viewed', {}, { inputMethod, dedupeKey: 'start_screen_viewed' }); }
  if (name === 'menu') { setOrderStage('menu', 'browsing'); trackEvent('menu_screen_viewed', {}, { inputMethod }); }
  if (name === 'opt') setOrderStage('customization', 'customizing');
  if (name === 'review') { setOrderStage('review', 'reviewing'); trackEvent('order_review_viewed', { ...cartMetrics(S.items, total()), order_type: S.type || undefined }, { inputMethod }); }
  if (name === 'pay') { setOrderStage('payment', 'awaiting_payment'); trackEvent('payment_screen_viewed', { order_amount: total(), currency: 'KRW' }, { inputMethod }); }
  if (name === 'done') setOrderStage('completion', 'completed');
  if (name === 'guide') trackEvent('payment_instruction_viewed', { payment_method: S.method.id }, { inputMethod });
  renderVoice();
  icons();
  const h = $('h1', screen);
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true, focusVisible: false }); }
}
/* ---------- 홈 프로모션 ---------- */
const promoParams = () => {
  const x = promos[home.i];
  return { promotion_id: x.promotionId, promotion_name: x.promotionName, creative_slot: 'home_hero', carousel_index: home.i + 1, screen_name: 'home', items: x.productIds.filter((id) => P[id]).map((id) => ({ item_id: id, item_name: P[id].name, price: unit(id, dtemp(P[id])) })) };
};
// 배너와 대상 목록을 한 번에 바꾼다. 가격은 상품 화면에서 확인한다
function drawPromo() {
  const c = $('.ad-body');
  if (!promos.length) { c.innerHTML = '<b class="empty">전체 메뉴를 둘러보세요</b><span class="cta">메뉴 보기 ›</span>'; return; }
  const x = promos[home.i], p = P[x.productIds.find((id) => P[id])];
  c.setAttribute('aria-label', `${x.promotionName} 메뉴 보기`);
  c.innerHTML = `<span class="slide" style="animation-duration:${PROMO.transitionMs}ms">
      <span class="art"><img class="edge top" src="${BANNER + x.image}" alt=""><img class="front" src="${BANNER + x.image}" alt="" data-name="${x.promotionName}"><img class="edge bottom" src="${BANNER + x.image}" alt=""></span>
      <span class="fallback">${badge(p)}<b>${x.promotionName}</b>${pic(p, dtemp(p))}</span>
    </span>`;
  $('.front', c).addEventListener('error', () => $('.slide', c)?.classList.add('fail'));
  home.elapsed = 0;
  // 1초 이상 보였을 때만 노출로 센다. 홈 방문당 프로모션마다 한 번 (빈 화면에서 도는 동안 부풀지 않게)
  const at = home.i;
  later(() => { if (S.screen === 'start' && home.i === at && !document.hidden && !dlg.open && !home.seen.has(x.promotionId)) { home.seen.add(x.promotionId); trackEvent('view_promotion', promoParams()); } }, 1000);
}
const promoBlocked = () => home.paused || home.holding || dlg.open || sess.open || document.hidden || !!$('.ad :focus-visible');
function syncMotionBtn() {
  const b = $('.ad-motion');
  if (!b) return;
  b.innerHTML = icon(home.paused ? 'play' : 'pause');
  b.setAttribute('aria-label', home.paused ? '광고 자동 전환 다시 시작' : '광고 자동 전환 일시정지');
}
function startHome() {
  home.holding = false; home.held = null; home.seen = new Set();
  drawPromo(); syncMotionBtn();
  rotate = setInterval(() => {
    if (promos.length < 2) return;
    if (promoBlocked()) { home.elapsed = 0; return; }
    home.elapsed += 500;
    if (home.elapsed >= PROMO.intervalMs) { home.i = (home.i + 1) % promos.length; drawPromo(); icons(); }
  }, 500);
  later(() => { if (S.screen === 'start' && quick.length) trackEvent('quick_menu_viewed', { screen_name: 'home', menu_section: 'signature' }); }, 1000);
}
// 컵이 차오르는 전환
function nav(name, inputMethod = 'system') {
  fx.innerHTML = `<div class="wipe">${cupSvg('cupWipe', 220, 256, '#171717', `<g class="liq">${wavePath('#171717', 'wave')}</g>`)}</div>`;
  setTimeout(() => show(name, inputMethod), 400);
  setTimeout(() => { $('.wipe', fx)?.remove(); }, 860);
}
function reset(reason = 'cancelled') {
  const session = getOrderSession();
  if (session && !['completed', 'cancelled', 'timed_out', 'payment_status_unknown'].includes(session.order_status)) endOrderSession(reason);
  resetOrderSession(); dlg.close(); sess.close(); dlg.inert = screen.inert = voiceEl.inert = false; phone = ''; S = fresh(); home = freshHome(); stage.classList.remove('calm'); armIdle(); nav('start', 'system');
}

/* ---------- 주문 ---------- */
// 온도가 둘이면 직접 고르게 비워 둔다
function openOpt(pid, extra = {}, inputMethod = 'touch', from = { source: inputMethod === 'voice' ? 'voice' : 'category' }) {
  if (P[pid].soldOut) return;
  startOrderSession({ inputMethod });
  setEntrySource(from.source);
  S.opt = { pid, temp: P[pid].temps.length === 1 ? P[pid].temps[0] : null, qty: 1, opts: {}, ...extra }; show('opt', inputMethod);
  const seen = { product_id: pid, product_name: P[pid].name, category_id: String(S.cat), category_name: CATS[S.cat], current_page: S.page, entry_source: from.source, menu_section: from.section };
  trackEvent('product_selected', seen, { inputMethod });
  trackEvent('product_detail_viewed', seen, { inputMethod });
}
function add({ pid, temp, qty, opts = {} }, inputMethod = 'touch') {
  const same = S.items.find((i) => i.pid === pid && i.temp === temp && JSON.stringify(chosen(i.pid, i.opts)) === JSON.stringify(chosen(pid, opts)));
  if (same) same.qty = Math.min(9, same.qty + qty);
  else S.items.push({ id: ++S.uid, pid, temp, opts: { ...opts }, qty, unit: unit(pid, temp, opts) });
  if (S.screen === 'menu') syncCart(); else show('menu');
  fx.insertAdjacentHTML('beforeend', pic(P[pid], temp, 'fly'));
  const el = fx.lastElementChild;
  setTimeout(() => el.remove(), 920);
  const cartIcon = $('.cart-title svg');
  cartIcon?.classList.remove('bump'); void cartIcon?.getBoundingClientRect(); cartIcon?.classList.add('bump');
  const added = $('.cart .added');
  added.textContent = `${label(P[pid])} ${qty}${P[pid].kind === 'd' ? '잔을' : '개를'} 담았어요.`;
  later(() => { added.textContent = ''; }, 2000);
  const price = unit(pid, temp, opts);
  trackEvent('customization_completed', { product_id: pid, temperature: temp || undefined, quantity: qty, unit_price: price }, { inputMethod });
  trackEvent('add_to_cart', { currency: 'KRW', value: price * qty, product_id: pid, quantity: qty, unit_price: price, items: [{ item_id: pid, item_name: P[pid].name, price, quantity: qty, item_category: CATS[S.cat], item_variant: temp || 'one' }] }, { inputMethod });
}

/* ---------- 모의 결제 (/api/pay, 같은 key는 중복 결제되지 않음) ---------- */
let methods = [];
fetch('/api/payment-methods').then((r) => r.json()).catch(() => fetch('/data/payments.json').then((r) => r.json()))
  .then((d) => { methods = d.methods; }).catch(() => {});

const post = async (url, body) => (await fetch(url, { method: 'POST', body: JSON.stringify(body) })).json();
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const paid = () => ({ payment_method: S.method.id, order_amount: total(), final_amount: total(), currency: 'KRW' });

async function pay() {
  const session = S, id = S.method.id;
  S.key ||= crypto.randomUUID();
  S.attempt += 1;
  S.proc = 'pay';
  show('proc');
  const started = Date.now(), seconds = () => Math.round((Date.now() - started) / 1000);
  trackEvent('payment_started', paid(), { inputMethod: 'touch' });
  let r;
  try {
    r = await post('/api/pay', { method: id, amount: total(), key: S.key, attempt: S.attempt, scenario: SCENARIO });
    while (r.status === 'pending') { await wait(1000); r = await (await fetch(`/api/pay/${r.txId}`)).json(); }
    await wait(Math.max(0, 2400 - (Date.now() - started))); // 처리 화면이 읽히는 시간 (시연)
  } catch { r = { status: 'unknown' }; }
  if (S !== session) return;
  if (r.status === 'approved') {
    trackEvent('payment_succeeded', { ...paid(), payment_status: 'approved', duration_seconds: seconds() }, { inputMethod: 'system' });
    return submitOrder();
  }
  if (r.status === 'failed') {
    trackEvent('payment_failed', { payment_method: id, payment_status: 'failed', error_type: 'declined', duration_seconds: seconds() }, { inputMethod: 'system' });
    return showFailed(r);
  }
  // 결과 불명: 같은 key를 유지해 중복 결제를 막고, 자동 초기화도 하지 않는다
  S.unknown = true;
  endOrderSession('payment_status_unknown', { payment_method: id, error_type: 'network', duration_seconds: seconds() });
  show('unknown');
}
function showFailed(r) {
  S.unknown = false;
  S.fail = { reason: r.reason || '', solution: r.solution || '' };
  show('failed');
}
// 결제 승인과 주문 접수는 다른 일이다. 접수 응답을 받아야 완료 화면과 주문번호를 보여준다
async function submitOrder() {
  const session = S;
  S.unknown = true; S.proc = 'order';
  show('proc');
  let r;
  try { await wait(600); r = await post('/api/orders', { key: S.key, scenario: SCENARIO }); } catch { r = {}; }
  if (S !== session) return;
  if (r.status !== 'submitted') {
    trackEvent('order_submission_failed', { error_type: r.status || 'network' }, { inputMethod: 'system' });
    return show('submitFail');
  }
  S.unknown = false; S.orderNo = r.orderNo;
  completeOrderSession({ ...paid(), payment_status: 'approved', duration_seconds: Math.round((Date.now() - (getOrderSession()?.started_at || Date.now())) / 1000) });
  nav('done', 'system');
}
async function checkPay() {
  const session = S, button = $('[data-a=checkPay]');
  button.disabled = true;
  $('.check-msg').textContent = '확인하고 있어요.';
  let r;
  try { await wait(800); r = await post('/api/pay/status', { key: S.key }); } catch { r = { status: 'unknown' }; }
  if (S !== session || S.screen !== 'unknown') return;
  if (r.status === 'approved') return submitOrder();
  if (r.status === 'failed') return showFailed(r);
  button.disabled = false;
  $('.check-msg').textContent = '아직 확인되지 않았어요. 직원에게 도움을 받아 주세요.';
}
// 결제 결과를 확정할 수 없을 때만: 직원이 확인한 뒤 눌러 처음으로 간다
function supportDialog() {
  trackEvent('help_opened', { help_type: 'staff_call' }, { inputMethod: 'touch' });
  const stuck = ['unknown', 'submitFail'].includes(S.screen);
  open(`<h2>${icon('bell-ring')}직원의 도움이 필요하세요?</h2><p>가까운 직원에게 도움을 요청해 주세요.<br>${stuck ? '결제 상태를 직원과 함께 확인해 주세요.' : '현재 주문 내역은 그대로 유지돼요.'}</p><p class="cap">시연용이라 직원에게 알림이 가지는 않아요.</p>
    <div class="pair">${stuck ? '<button class="btn btn-secondary" data-a="reset">직원 확인 후 처음으로</button>' : ''}<button class="btn btn-primary" data-a="close">${stuck ? '돌아가기' : '주문 계속하기'}</button></div>`, 'help');
}

/* ---------- 일회용품 (포장 주문에서만) ---------- */
const dispItems = () => {
  if (S.type !== '포장하기') return [];
  const drinks = S.items.some((i) => P[i.pid].kind === 'd');
  return DISPOSABLES.filter((d) => drinks || !d.drinks);
};
function dispDialog(focus) {
  open(`<h2>필요한 일회용품이 있나요?</h2><p>필요한 항목만 선택해 주세요.</p>
    <div class="checks">${dispItems().map((d) => `<button role="checkbox" aria-checked="${S.pick.includes(d.id)}" data-a="dispToggle" data-v="${d.id}"><i class="box" aria-hidden="true"></i>${d.label}</button>`).join('')}</div>
    <div class="pair"><button class="btn btn-secondary" data-a="dispNone">필요 없어요</button><button class="btn btn-primary" data-a="dispDone" ${S.pick.length ? '' : 'disabled'}>선택 완료</button></div>
    <button class="btn btn-link back-link" data-a="close">주문 확인으로 돌아가기</button>`, 'disposables');
  if (focus) $(`#dlg [data-v="${focus}"]`)?.focus({ preventScroll: true });
}
function goPay() {
  dialogKind = ''; dlg.close();
  trackEvent('order_reviewed', { ...cartMetrics(S.items, total()), order_type: S.type }, { inputMethod: 'touch' });
  nav('pay', 'touch');
}

/* ---------- 대화상자 ---------- */
// 열려 있는 동안 뒤 화면은 누를 수 없다 (바깥 터치로는 닫히지도 실행되지도 않는다)
let dialogKind = '';
function open(html, kind = '') {
  dialogKind = kind || dialogKind;
  const sheet = kind === 'info';
  dlg.classList.toggle('info-sheet', sheet);
  for (const [name, value] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-labelledby', 'info-title']]) if (sheet) dlg.setAttribute(name, value); else dlg.removeAttribute(name);
  dlg.innerHTML = html; if (!dlg.open) dlg.show(); screen.inert = voiceEl.inert = true; icons(); }
dlg.addEventListener('close', () => { if (!dlg.open) screen.inert = voiceEl.inert = false; });
let phone = '';
const maskPhone = () => {
  const d = phone.slice(3);
  return `010 - ${d.slice(0, 4).padEnd(4, '_')} - ${d.slice(4, 8).padEnd(4, '_')}`;
};
// state: '' 입력, invalid, processing, registered, failed
function stampDialog(state = '', focus = '') {
  if (state === 'registered') {
    return open(`<h2>${icon('circle-check')}스탬프 적립 정보가 등록됐어요.</h2><p>적립은 결제가 승인된 뒤에 처리돼요. (시연)</p><div class="pair"><button class="btn btn-primary" data-a="stampBack">확인</button></div>`);
  }
  const msg = { invalid: '휴대전화 번호를 다시 확인해 주세요.', processing: '등록하고 있어요.', failed: '적립 정보를 등록하지 못했어요. 다시 시도하거나 결제를 진행할 수 있어요.' }[state] || '';
  const busy = state === 'processing';
  open(`<h2>스탬프를 적립할까요?</h2><p>적립할 휴대전화 번호를 입력해 주세요.<br><small>시연용이에요. 실제 번호를 넣지 마세요. 번호는 저장하지 않아요.</small></p>
    <div class="field ${state === 'invalid' || state === 'failed' ? 'bad' : ''}" aria-label="입력한 번호">${maskPhone()}</div><p class="field-msg" role="alert">${msg}</p>
    <div class="keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '전체 삭제', '0', '지우기'].map((k) => `<button data-a="key" data-v="${k}" ${busy ? 'disabled' : ''}>${k}</button>`).join('')}</div>
    <div class="pair"><button class="btn btn-secondary" data-a="stampSkip" ${busy ? 'disabled' : ''}>건너뛰기</button><button class="btn btn-primary" data-a="stamp" ${busy || phone.length <= 3 ? 'disabled' : ''}>적립하기</button></div>`);
  if (focus) $(`#dlg [data-v="${focus}"]`)?.focus({ preventScroll: true });
}

/* ---------- 음성 (모의 입력) ---------- */
const V = (o) => { S.voice = { status: 'listening', said: '', reply: '', next: '', pending: null, ...S.voice, ...o }; renderVoice(); };
const NEXT = '원하는 메뉴를 말하거나 눌러 주세요.';
function endVoice(reason = 'user') { if (S.voice) { trackEvent('voice_order_ended', { exit_reason: reason }, { inputMethod: 'voice' }); if (reason === 'user') trackEvent('input_method_switched', { from_input_method: 'voice', to_input_method: 'touch', switch_reason: 'user_selected_touch' }, { inputMethod: 'touch' }); } live?.stop(); S.voice = null; renderVoice(); }
function renderVoice() {
  const v = S.voice, b = $('#vbtn');
  if (b) { b.className = `btn ${v ? 'btn-secondary' : 'btn-voice'}`; b.innerHTML = `${icon('mic')}${v ? '음성 종료' : '음성 주문'}`; }
  voiceEl.hidden = !v;
  voiceEl.classList.toggle('low', S.screen === 'opt');
  if (S.screen === 'menu' && S.size !== pageSize() && $('#grid')) syncMenu();
  if (!v) { voiceEl.innerHTML = ''; return icons(); }
  const title = { listening: '듣고 있어요.', processing: '확인하고 있어요.', confirming: '이 메뉴가 맞나요?', asking: '알려 주세요.', success: '담았어요!', speaking: '답하고 있어요.', error: v.live === 'off' && v.reply ? '음성 주문을 쓸 수 없어요.' : '잘 듣지 못했어요.' }[v.status] || '화면을 확인해 주세요.';
  const live = ['listening', 'processing'].includes(v.status);
  const p = v.pending && P[v.pending.pid];
  voiceEl.innerHTML = `<div class="head"><span class="mic ${live ? 'pulse' : ''}">${icon('mic')}</span><b aria-live="polite">${title}</b>
      <span class="bars ${live ? 'live' : ''}" aria-hidden="true">${[30, 45, 60, 37, 52, 33, 48, 56, 40].map((h, i) => `<i style="height:${h}px;animation-delay:${i * 100}ms"></i>`).join('')}</span>
      <button class="btn btn-secondary" data-a="endVoice" style="color:var(--black)">종료</button></div>
    ${v.said ? `<div><p class="cap">말씀하신 내용</p><p class="said">“${v.said}”</p></div>` : ''}
    ${v.reply ? `<div><p class="reply">${v.reply}</p><p class="cap">${v.next}</p></div>` : ''}
    ${p && v.status !== 'asking' ? `<div class="pending">${pic(p, v.pending.temp)}<div><b>${p.name}</b><p class="cap" style="color:var(--gray-70)">${[v.pending.temp && `${v.pending.temp} ${TEMP_KR[v.pending.temp]}`, ...chosen(p.id, v.pending.opts || {}).map(({ group, choice }) => (group.id === 'ice' ? `얼음 ${choice.label}` : choice.label)), `${v.pending.qty}개`].filter(Boolean).join(' · ')}</p><strong>${won(unit(p.id, v.pending.temp, v.pending.opts || {}) * v.pending.qty)}</strong></div>
      <button class="btn btn-secondary" data-a="editPending">수정</button><button class="btn btn-primary" data-a="confirmPending" style="height:88px">담기</button></div>` : ''}
    ${v.status === 'asking' ? '<div class="pair"><button class="btn btn-secondary" style="color:var(--black)" data-a="askTemp" data-v="HOT">HOT 따뜻하게</button><button class="btn btn-secondary" style="color:var(--black)" data-a="askTemp" data-v="ICE">ICE 차갑게</button></div>' : ''}
    ${v.status === 'error' ? `<div class="pair">${v.noRetry ? '' : '<button class="btn btn-primary" style="height:88px" data-a="retry">다시 말하기</button>'}<button class="btn ${v.noRetry ? 'btn-primary' : 'btn-secondary'}" ${v.noRetry ? 'style="height:88px"' : 'style="color:var(--black)"'} data-a="endVoice">직접 선택하기</button></div>` : ''}`;
  icons();
}
function say(k) {
  V({ status: 'processing', said: UTT[k], reply: '', next: '', pending: null });
  const session = S.voice;
  later(() => { if (S.voice === session) resolve(k); }, 1300);
}
function resolve(k) {
  const o = S.opt, reply = (r, n = NEXT) => V({ status: 'responding', reply: r, next: n });
  const toCat = (c, r) => { selCat(c); reply(r); };
  if (k === 'recommend') return toCat(1, '추천 메뉴를 보여드릴게요.');
  if (k === 'decaf') return toCat(3, '디카페인 메뉴를 보여드릴게요.');
  if (k === 'newm') return toCat(0, '새로 나온 메뉴를 보여드릴게요.');
  if (k === 'ice2') return V({ status: 'confirming', pending: { pid: 'd100', temp: 'ICE', qty: 2 }, reply: '이렇게 담아드릴까요?', next: '맞으면 담기를 눌러 주세요.' });
  if (k === 'latte') return V({ status: 'asking', pending: { pid: 'd107', temp: null, qty: 1 }, reply: '따뜻하게 드릴까요, 차갑게 드릴까요?', next: '말하거나 눌러 주세요.' });
  if (k === 'pay') return reply('결제는 화면에서 직접 선택해 주세요.', '주문 확인 뒤에 결제 수단을 직접 골라 주세요.');
  if (k === 'done') return S.items.length ? nav('review') : reply('먼저 메뉴를 담아 주세요.');
  if (k === 'fail') return V({ status: 'error', said: '', reply: '잘 듣지 못했어요.', next: '다시 말하거나 화면에서 선택해 주세요.' });
  if (S.screen !== 'opt') return reply('메뉴를 먼저 골라 주세요.');
  const p = P[o.pid];
  if (k === 'hot') {
    if (!p.temps.includes('HOT')) return reply('이 메뉴는 따뜻하게 주문할 수 없어요.', '다른 옵션을 골라 주세요.');
    o.temp = 'HOT'; syncOpt(); return reply('따뜻하게 선택했어요.', '담으려면 “이걸로 담아줘”라고 말해 주세요.');
  }
  if (k === 'shot') {
    if (!p.options.some((g) => g.id === 'shot')) return reply('이 메뉴에는 샷 추가가 없어요.', '다른 옵션을 골라 주세요.');
    o.opts.shot = Math.min(2, (o.opts.shot || 0) + 1); syncOpt(); return reply('샷을 추가했어요.', '금액을 확인하고 담아 주세요.');
  }
  if (k === 'two') { o.qty = 2; syncOpt(); return reply('2잔으로 바꿨어요.', '담으려면 “이걸로 담아줘”라고 말해 주세요.'); }
  if (k === 'add') {
    if (p.temps.length && !o.temp) return reply('온도를 먼저 골라 주세요.', '따뜻하게 또는 차갑게를 눌러 주세요.');
    add(o); return added();
  }
}
const added = () => V({ status: 'success', pending: null, reply: '장바구니에 담았어요.', next: '더 담거나 “이제 됐어”라고 말해 주세요.' });
function selCat(c, inputMethod = 'touch', sub = 0) {
  if (S.screen === 'menu' && c === S.cat && sub === S.sub) return; // 같은 분류를 다시 누르면 바뀌는 것이 없다
  const nav = inputMethod === 'voice' ? 'voice' : 'primary_category';
  const previous = S.cat, source = inputMethod === 'voice' ? 'voice' : undefined;
  startOrderSession({ inputMethod }); if (source) setEntrySource(source); S.cat = c; S.sub = sub; S.page = 1;
  if (S.screen === 'menu') syncMenu(); else show('menu', inputMethod);
  trackEvent('category_selected', { category_id: String(c), category_name: CATS[c], previous_category: String(previous), entry_source: source, navigation_source: nav }, { inputMethod });
}

/* ---------- 이벤트 ---------- */
const HELP = {
  start: '① 대표 커피나 전체 메뉴에서 선택<br>② 온도와 옵션 선택<br>③ 장바구니 담기<br>④ 주문 내역 확인<br>⑤ 할인 및 결제',
  menu: '위에서 종류를 고르고 메뉴 사진을 눌러 주세요. 더 보려면 아래의 이전·다음을 누르고, 다 담았으면 주문 확인을 눌러 주세요.',
  opt: '온도와 옵션을 고른 뒤 아래의 노란 버튼을 눌러 주세요. 추가 옵션은 고르지 않아도 돼요.',
  review: '메뉴와 수량을 확인해 주세요. 매장에서 먹기나 포장하기를 고른 뒤 할인·결제하기를 눌러 주세요. 포장은 필요한 일회용품을 물어봐요.',
  pay: '할인·적립은 고르지 않아도 돼요. 결제 수단을 누르면 결제 방법 안내가 나와요.',
};
function saveEdit() {
  const { editId, pid, temp, qty, opts } = S.opt;
  const item = S.items.find((i) => i.id === editId);
  const twin = S.items.find((i) => i !== item && i.pid === pid && i.temp === temp && JSON.stringify(chosen(pid, i.opts)) === JSON.stringify(chosen(pid, opts)));
  if (twin) { twin.qty = Math.min(9, twin.qty + qty); S.items = S.items.filter((i) => i !== item); }
  else if (item) Object.assign(item, { temp, qty, opts: { ...opts }, unit: unit(pid, temp, opts) });
  S.key = ''; S.attempt = 0; S.opt = null; show('review', 'touch');
  trackEvent('cart_item_edited', { ...cartMetrics(S.items, total()), product_id: pid, quantity: qty, edit_type: 'options' }, { inputMethod: 'touch' });
}
function a11yDialog() {
  const row = (act, on, name) => `<button class="btn btn-secondary toggle" data-a="${act}" aria-pressed="${on}"><span>${name}</span><b>${on ? '켜짐' : '꺼짐'}</b></button>`;
  open(`<h2>${icon('accessibility')} 접근성 설정</h2>${row('a11yCalm', home.calm, '화면 움직임 줄이기')}${row('a11yPause', home.paused, '광고 자동 전환 정지')}${row('a11yTime', home.longTime, '주문 시간 늘리기 (4분)')}<div class="pair"><button class="btn btn-secondary" data-a="a11yReset">기본 설정으로</button><button class="btn btn-primary" data-a="close">설정 완료</button></div>`, 'a11y');
}
function motionToggled(kind, on) {
  trackEvent('accessibility_enabled', { accessibility_type: `${kind}_${on ? 'on' : 'off'}`, motion_enabled: !home.paused }, { inputMethod: 'touch' });
  syncMotionBtn(); icons();
}
function motionChanged(kind, on) { motionToggled(kind, on); a11yDialog(); }
function timeChanged() {
  trackEvent('accessibility_enabled', { accessibility_type: `long_time_${home.longTime ? 'on' : 'off'}` }, { inputMethod: 'touch' });
  const line = $('.session p');
  if (line) line.textContent = idleCopy();
  armIdle();
}
const A = {
  promo: () => {
    // 누르기 시작할 때 보이던 상품으로 이동한다
    const i = home.held ?? home.i, x = promos[i];
    if (!x) return A.allMenu();
    home.i = i;
    trackEvent('select_promotion', promoParams(), { inputMethod: 'touch' });
    startOrderSession({ inputMethod: 'touch' }); setEntrySource('home_promotion'); selCat(x.category, 'touch', x.sub);
  },
  // 대상 상품이 모두 빠졌을 때 광고 자리는 전체 메뉴로 간다
  allMenu: () => { startOrderSession({ inputMethod: 'touch' }); setEntrySource('all_menu'); trackEvent('all_menu_selected', { screen_name: 'home' }, { inputMethod: 'touch' }); show('menu', 'touch'); },
  adToggle: () => { home.paused = !home.paused; home.elapsed = 0; syncMotionBtn(); icons(); trackEvent(home.paused ? 'promotion_paused' : 'promotion_resumed', promoParams(), { inputMethod: 'touch' }); },
  quick: (v) => { trackEvent('quick_menu_selected', { screen_name: 'home', product_id: v, menu_section: 'signature', entry_source: 'home_quick_menu', badge_type: badgeOf(P[v]) || undefined }, { inputMethod: 'touch' }); openOpt(v, {}, 'touch', { source: 'home_quick_menu', section: 'signature' }); },
  a11y: () => { trackEvent('accessibility_opened', { screen_name: S.screen === 'start' ? 'home' : S.screen }, { inputMethod: 'touch' }); a11yDialog(); },
  a11yPause: () => { home.paused = !home.paused; motionChanged('promotion_pause', home.paused); },
  a11yCalm: () => { home.calm = !home.calm; if (home.calm) home.paused = true; stage.classList.toggle('calm', home.calm); motionChanged('reduce_motion', home.calm); },
  help: () => { trackEvent('help_opened', { help_type: S.screen }, { inputMethod: 'touch' }); open(`<h2>${icon('circle-help')} 도움말</h2><p>${HELP[S.screen]}</p><p>더 도움이 필요하면 직원에게 말씀해 주세요.</p><div class="pair"><button class="btn btn-secondary" data-a="a11y">${icon('accessibility')}접근성 설정</button><button class="btn btn-primary" data-a="close">계속 주문하기</button></div>`, 'help'); },
  // 호출 장치가 없는 시연이라 실제로 부르는 것처럼 말하지 않는다
  staff: () => supportDialog(),
  support: () => supportDialog(),
  startPay: () => pay(),
  retryPay: () => { trackEvent('payment_method_selected', { payment_method: S.method.id }, { inputMethod: 'touch' }); show('guide', 'touch'); },
  changeMethod: () => show('pay', 'touch'),
  checkPay: () => checkPay(),
  checkOrder: () => submitOrder(),
  dispToggle: (v) => { S.pick = S.pick.includes(v) ? S.pick.filter((x) => x !== v) : [...S.pick, v]; dispDialog(v); },
  dispNone: () => { S.disp = []; trackEvent('disposable_skipped', {}, { inputMethod: 'touch' }); goPay(); },
  dispDone: () => { S.disp = [...S.pick]; trackEvent('disposable_selected', { item_count: S.disp.length }, { inputMethod: 'touch' }); goPay(); },
  stampSkip: () => { phone = '010'; dialogKind = ''; dlg.close(); trackEvent('stamp_result', { result: 'skipped' }, { inputMethod: 'touch' }); },
  stampBack: () => { dialogKind = ''; dlg.close(); show('pay', 'touch'); },
  a11yTime: () => { home.longTime = !home.longTime; timeChanged(); a11yDialog(); },
  a11yReset: () => { home.paused = calmOS; home.calm = false; home.longTime = false; stage.classList.remove('calm'); timeChanged(); motionChanged('reset', true); },
  editItem: (_, el) => { const i = S.items.find((x) => x.id === +el.dataset.id); S.opt = { pid: i.pid, temp: i.temp, qty: i.qty, opts: { ...i.opts }, editId: i.id }; show('opt', 'touch'); },
  cancelEdit: () => { S.opt = null; show('review', 'touch'); },
  home: () => (S.items.length ? open('<h2>주문을 종료할까요?</h2><p>장바구니에 담은 메뉴가 모두 삭제돼요.</p><div class="pair"><button class="btn btn-secondary" data-a="reset">주문 종료하기</button><button class="btn btn-primary" data-a="close">계속 주문하기</button></div>', 'order-cancel') : reset()),
  reset: () => reset('cancelled'), close: () => {
    if (dialogKind === 'cart-clear') trackEvent('cart_clear_cancelled', cartMetrics(S.items, total()), { inputMethod: 'touch' });
    dialogKind = ''; dlg.close();
  },
  resume: () => resume(),
  extend: () => {
    armIdle();
    trackEvent('session_extended', { extension_count: incrementExtension(), remaining_time_seconds: GRACE_S }, { inputMethod: 'touch' });
    const p = $('.session p');
    p.textContent = '주문 시간을 연장했어요.';
    later(() => { p.textContent = idleCopy(); }, 2000);
  },
  cat: (v) => selCat(+v, 'touch'),
  startVoice: () => { startOrderSession({ inputMethod: 'voice' }); setEntrySource('voice'); S.cat = 1; S.sub = 0; S.page = 1; S.voice = null; show('menu', 'voice'); V({}); trackEvent('voice_order_started', {}, { inputMethod: 'voice' }); live.start(); },
  voice: () => { if (S.voice) endVoice(); else { startOrderSession({ inputMethod: 'voice' }); V({}); trackEvent('voice_order_started', {}, { inputMethod: 'voice' }); live.start(); } },
  endVoice,
  selCat: (v) => selCat(+v),
  selSub: (v) => { if (+v === S.sub) return; S.sub = +v; S.page = 1; syncMenu(); trackEvent('subcategory_selected', listParams('secondary_category'), { inputMethod: 'touch' }); },
  page: (v) => turnPage(+v),
  open: (v, el) => {
    const section = el.dataset.sec;
    const source = section === 'signature' ? 'menu_quick_menu' : 'category';
    if (section === 'signature') trackEvent('quick_menu_selected', { screen_name: 'menu', product_id: v, menu_section: section, entry_source: source }, { inputMethod: 'touch' });
    openOpt(v, {}, 'touch', { source, section });
  },
  menu: () => { if (S.screen === 'opt') trackEvent('product_detail_closed', { product_id: S.opt.pid }, { inputMethod: 'touch' }); else if (S.screen === 'review') trackEvent('continue_shopping_selected', {}, { inputMethod: 'touch' }); S.opt = null; show('menu', 'touch'); },
  temp: (v) => { S.opt.temp = v; syncOpt(); trackEvent('temperature_selected', { product_id: S.opt.pid, temperature: v }, { inputMethod: 'touch' }); },
  option: (v, el) => { const previous = S.opt.opts[el.dataset.g]; if (+v) S.opt.opts[el.dataset.g] = +v; else delete S.opt.opts[el.dataset.g]; syncOpt(); trackEvent(previous == null ? 'option_selected' : 'option_changed', { product_id: S.opt.pid, option_type: el.dataset.g, option_value: v, previous_option_value: previous == null ? undefined : String(previous) }, { inputMethod: 'touch' }); },
  more: () => infoSheet(),
  closeInfo: () => closeInfo(),
  qty: (v) => { const previous = S.opt.qty; S.opt.qty = Math.max(1, Math.min(9, S.opt.qty + +v)); syncOpt(); trackEvent('quantity_changed', { product_id: S.opt.pid, previous_quantity: previous, quantity: S.opt.qty }, { inputMethod: 'touch' }); },
  add: () => {
    if (P[S.opt.pid].temps.length && !S.opt.temp) {
      syncStrip();
      $('#tempGroup')?.scrollIntoView({ block: 'nearest' });
      return trackEvent('required_option_missing', { product_id: S.opt.pid, option_type: 'temperature' }, { inputMethod: 'touch' });
    }
    if (S.opt.editId) return saveEdit();
    const talking = !!S.voice; add(S.opt); if (talking) added();
  },
  askClear: () => { trackEvent('cart_clear_requested', cartMetrics(S.items, total()), { inputMethod: 'touch' }); open(`<h2>${icon('trash-2')}장바구니를 비울까요?</h2><p>담아 둔 메뉴가 모두 삭제돼요.</p><div class="pair"><button class="btn btn-secondary" data-a="clear">전체 삭제</button><button class="btn btn-primary" data-a="close" autofocus>계속 주문하기</button></div>`, 'cart-clear'); },
  clear: () => { const before = cartMetrics(S.items, total()); S.items = []; S.key = ''; S.attempt = 0; dialogKind = ''; dlg.close(); syncCart(); trackEvent('cart_cleared', before, { inputMethod: 'touch' }); },
  review: () => { const late = P[QUERY.get('soldout-late')]; if (late) late.soldOut = true; if (S.items.length) nav('review', 'touch'); },
  rowQty: (v, el) => { const i = S.items.find((x) => x.id === +el.dataset.id); const previous = i.qty; i.qty = Math.max(1, Math.min(9, i.qty + +v)); S.key = ''; S.attempt = 0; syncReview(true); trackEvent('cart_quantity_changed', { ...cartMetrics(S.items, total()), product_id: i.pid, previous_quantity: previous, quantity: i.qty }, { inputMethod: 'touch' }); },
  del: (_, el) => { const i = S.items.find((x) => x.id === +el.dataset.id); S.items = S.items.filter((x) => x.id !== +el.dataset.id); S.key = ''; S.attempt = 0; syncReview(true); trackEvent('cart_item_removed', { ...cartMetrics(S.items, total()), product_id: i.pid, previous_quantity: i.qty, quantity: 0 }, { inputMethod: 'touch' }); },
  type: (v) => { S.type = v; setOrderType(v); $('.foot .hint').textContent = ''; syncReview(); trackEvent('order_type_selected', { order_type: v }, { inputMethod: 'touch' }); },
  toPay: () => {
    if (!S.items.length) return;
    if (soldOutInCart()) { $('.foot .hint').textContent = '품절된 메뉴를 삭제하거나 다른 메뉴를 골라 주세요.'; return; }
    if (!S.type) { $('.foot .hint').textContent = '매장에서 먹기 또는 포장하기를 먼저 선택해 주세요.'; return; }
    S.pick = S.disp.filter((id) => dispItems().some((d) => d.id === id));
    if (dispItems().length) return dispDialog();
    S.disp = [];
    goPay();
  },
  stampOpen: () => { phone = '010'; trackEvent('benefit_selected', { benefit_type: 'stamp' }, { inputMethod: 'touch' }); stampDialog(); },
  key: (k) => { phone = k === '전체 삭제' ? '010' : k === '지우기' ? phone.slice(0, Math.max(3, phone.length - 1)) : (phone + k).slice(0, 11); stampDialog('', k); },
  stamp: () => {
    if (!/^010\d{8}$/.test(phone)) { trackEvent('stamp_result', { result: 'invalid' }, { inputMethod: 'touch' }); return stampDialog('invalid'); }
    stampDialog('processing');
    const session = S;
    later(() => {
      if (S !== session || !dlg.open) return;
      if (SCENARIO === 'stamp-fail') { trackEvent('stamp_result', { result: 'failed' }, { inputMethod: 'system' }); return stampDialog('failed'); }
      S.stamp = true; phone = '010'; // 번호는 등록 시연이 끝나면 지운다
      trackEvent('stamp_selected', { benefit_type: 'stamp' }, { inputMethod: 'touch' });
      trackEvent('benefit_applied', { benefit_type: 'stamp', discount_amount: 0 }, { inputMethod: 'touch' });
      trackEvent('stamp_result', { result: 'registered' }, { inputMethod: 'system' });
      stampDialog('registered');
    }, 900);
  },
  pay: (v) => { S.method = methods.find((m) => m.id === v); trackEvent('payment_method_selected', { payment_method: v }, { inputMethod: 'touch' }); show('guide', 'touch'); },
  // 프린터가 없는 시연: 출력했다고 말하지 않는다
  receipt: (v, el) => {
    if (el.getAttribute('aria-pressed') === 'true') return;
    $$('[data-a=receipt]').forEach((b) => b.setAttribute('aria-pressed', b === el));
    const msg = $('#rmsg');
    if (v !== 'yes') msg.textContent = '영수증 없이 마무리할게요.';
    else {
      // 모의 발행: 한 번만. 실패해도 주문 접수 결과는 그대로다
      $$('[data-a=receipt]').forEach((b) => { b.disabled = true; });
      msg.textContent = '영수증을 출력하고 있어요.';
      later(() => { msg.textContent = SCENARIO === 'receipt-fail' ? '영수증을 출력하지 못했어요. 필요하시면 직원에게 문의해 주세요.' : '영수증 발행 시연이 끝났어요. 실제로 출력되지는 않아요.'; }, 1200);
    }
    trackEvent('receipt_option_select', { receipt_option: v, screen_name: 'order_complete' }, { inputMethod: 'touch' });
  },
  goHome: () => { trackEvent('return_home', { screen_name: 'order_complete' }, { inputMethod: 'touch' }); reset(); },
  say, retry: () => { trackEvent('voice_retry_requested', { error_type: 'recognition_or_connection' }, { inputMethod: 'voice' }); live.start(); },
  confirmPending: () => { const { pid, temp, qty, opts } = S.voice.pending; add({ pid, temp, qty, opts }); trackEvent('voice_result_confirmed', { product_id: pid }, { inputMethod: 'touch' }); added(); },
  editPending: () => { const p = S.voice.pending; openOpt(p.pid, { temp: p.temp, qty: p.qty, opts: { ...p.opts } }); V({ status: 'responding', pending: null, reply: '옵션 화면에서 직접 고쳐 주세요.', next: '말로도, 눌러서도 바꿀 수 있어요.' }); },
  askTemp: (v) => V({ status: 'confirming', pending: { ...S.voice.pending, temp: v }, reply: '선택한 메뉴를 확인해 주세요.', next: '맞으면 담기를 눌러 주세요.' }),
};
stage.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled || $('.wipe', fx)) return;
  const top = sess.open ? sess : dlg.open ? dlg : null;
  if (top && !top.contains(el)) return;
  // 끌거나 밀다가 뗀 것은 선택이 아니다 (키보드·보조기기 누름은 detail 0)
  if (e.detail && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 24) return;
  if (['qty', 'rowQty'].includes(el.dataset.a)) { if (e.timeStamp - lastStep < 250) return; lastStep = e.timeStamp; }
  A[el.dataset.a](el.dataset.v, el);
});

/* ---------- 미사용 120초 → 60초 안내 (결제 중·결과 불명일 때는 초기화하지 않는다) ---------- */
let warning = false, left = 0, returnFocus = null;
function armIdle() {
  clearTimeout(idle); clearInterval(idle); warning = false;
  idle = setTimeout(() => {
    if (['start', 'proc', 'done'].includes(S.screen) || S.unknown) return armIdle();
    showWarning();
  }, idleMs());
}
function showWarning() {
  warning = true; left = GRACE_S;
  endVoice();
  trackEvent('session_warning_viewed', { extension_count: getOrderSession()?.extension_count || 0, remaining_time_seconds: left }, { inputMethod: 'system' });
  returnFocus = document.activeElement;
  sess.innerHTML = `<span class="sess-icon" aria-hidden="true">${icon('clock')}</span>
    <h2 id="sess-title">아직 주문 중이신가요?</h2>
    <p id="sess-desc">계속 주문하기를 누르면<br>선택한 메뉴와 옵션이 그대로 유지돼요.</p>
    <div class="sess-time" id="sess-time"><p class="label">주문 종료까지 남은 시간</p><p class="count"><b>${left}</b><span>초</span></p><p>시간이 지나면 주문 내역이 초기화돼요.</p></div>
    <p class="sr-only" role="status"></p>
    <div class="pair"><button class="btn btn-secondary" data-a="reset">주문 종료하기</button><button class="btn btn-primary" data-a="resume">계속 주문하기</button></div>`;
  sess.show(); dlg.inert = screen.inert = voiceEl.inert = true; icons();
  $('[data-a=resume]', sess).focus({ preventScroll: true });
  idle = setInterval(() => {
    left -= 1;
    if (left <= 0) return reset('timed_out');
    $('.count b', sess).textContent = left; // 숫자만 바꿔 초점과 배치를 지킨다
    // 화면 낭독기에는 매초가 아니라 두 번만 알린다
    if (left === 30 || left === 10) $('[role=status]', sess).textContent = `주문 종료까지 ${left}초 남았어요.`;
  }, 1000);
}
// 계속 주문하기: 화면을 다시 그리지 않아 선택·수량·스크롤이 그대로다. 음성은 다시 켜지 않는다
function resume() {
  if (!warning) return;
  trackEvent('session_resumed', { remaining_time_seconds: left }, { inputMethod: 'touch' });
  sess.close(); dlg.inert = false; screen.inert = voiceEl.inert = dlg.open;
  armIdle();
  if (returnFocus?.isConnected && returnFocus !== document.body) returnFocus.focus({ preventScroll: true, focusVisible: false });
}
sess.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  e.preventDefault();
  const [a, b] = $$('button', sess);
  (document.activeElement === a ? b : a).focus();
});
// 홈에서 누르고 있는 동안에는 전환하지 않고, 누른 순간의 상품을 기억한다
let down = null, lastStep = 0;
stage.addEventListener('pointerdown', (e) => {
  if (still() || !e.target.closest('button:not(:disabled)')) return;
  const r = stage.getBoundingClientRect(), k = r.width / 1080, dot = document.createElement('i');
  dot.className = 'ripple';
  dot.style.cssText = `left:${(e.clientX - r.left) / k}px;top:${(e.clientY - r.top) / k}px`;
  fx.append(dot);
  setTimeout(() => dot.remove(), 600);
});
stage.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY };
  if (S.screen !== 'start') return;
  home.holding = true; home.held = e.target.closest('[data-a=promo]') ? home.i : null;
});
const release = (e) => { home.holding = false; home.elapsed = 0; if (e.type === 'pointercancel') home.held = null; else setTimeout(() => { home.held = null; }); };
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

// 안내가 떠 있을 때는 버튼을 눌러야만 풀린다
const onUse = () => { if (!warning) armIdle(); };
addEventListener('pointerdown', onUse);
addEventListener('keydown', onUse);

// AI 연결부: 음성과 터치가 같은 S.items를 쓴다. app.js의 상태·함수만 넘기고, AI 쪽은 화면을 직접 그리지 않는다.
const live = createLive({
  S: () => S, P, products, CATS, REC, SUBS,
  count, total, unit,
  optLabels: (i) => chosen(i.pid, i.opts).map(({ group, choice }) => (group.id === 'ice' ? `얼음 ${choice.label}` : choice.label)),
  add, openOpt, selCat, nav, alive: () => onUse(), visibleCount: () => $$('#grid .card').length, turnPage, totalPages, page: () => S.page, SUBS_OF: (c) => SUBS[c].map((x) => x.n), askClear: () => A.askClear(), endVoice, V,
  track: (name, properties = {}, options = {}) => trackEvent(name, properties, { inputMethod: 'voice', ...options }),
  afterCartChange: () => { S.key = ''; S.attempt = 0; if (S.screen === 'menu') syncCart(); },
});
const fit = () => { stage.style.transform = `translate(-50%,-50%) scale(${Math.min(innerWidth / 1080, innerHeight / 1920)})`; };
addEventListener('resize', fit);
fit();
const previousSession = getOrderSession();
if (previousSession) {
  if (!['completed', 'cancelled', 'timed_out', 'payment_status_unknown'].includes(previousSession.order_status)) endOrderSession('cancelled', { exit_reason: 'page_reload' });
  resetOrderSession();
}
S = fresh();
show('start');
armIdle();
