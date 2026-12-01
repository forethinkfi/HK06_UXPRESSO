// 장바구니 요약 값. 종류는 상품 id 기준, 항목(line)은 id·온도·옵션 조합 기준이다.
// 대표 상품은 먼저 담긴 상품이며, 지우면 다음 상품이 된다. 항목 자체는 합치지 않는다.
export function cartSummary(items) {
  const kinds = [];
  for (const line of items) if (!kinds.some((k) => k.pid === line.pid)) kinds.push(line);
  return {
    quantity: items.reduce((n, i) => n + i.qty, 0),
    kinds: kinds.length,
    lines: items.length,
    first: kinds[0] || null,
    thumbs: kinds.slice(0, 3),
    rest: Math.max(0, kinds.length - 3),
    // 항목이 모두 같은 온도일 때만 온도를 말할 수 있다
    temp: items.length && items.every((i) => i.temp === items[0].temp) ? items[0].temp : null,
  };
}
