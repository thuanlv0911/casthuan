import { HttpError } from './auth.js';

// Prices from the Bao Tin Manh Hai price page. `sell` (bán ra) is what the shop charges and
// `buy` (mua vào) is what it pays. Assets are valued at `sell`, the owner's choice.
const PRICE_URL = 'https://baotinmanhhai.vn/bang-gia-vang';

// Weights in chỉ (3.75 g)
const UNITS = { phan: 0.1, chi: 1, cay: 10, luong: 10, g: 1 / 3.75, gr: 1 / 3.75, gram: 1 / 3.75, kg: 1000 / 3.75 };

const normalize = text =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

// A cell runs from inside its own opening tag up to the next cell, so both ends can hold a partial tag
const cellText = html =>
  html.replace(/^[^>]*>/, '').replace(/<[^>]*(>|$)/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

const readPrice = text => /^\d{1,3}(\.\d{3})*$/.test(text ?? '') ? Number(text.replaceAll('.', '')) * 1000 : null;

/** Returns [{ name, unit, buy, sell }] in VND per `unit`; `sell` is null when the shop does not sell it */
export function parseGoldPrices(html) {
  // Refuse to guess if the page changes its columns or stops quoting thousands of VND
  const isKnownLayout = /nghìn VNĐ[\s\S]*?Mua vào[\s\S]*?Bán ra/.test(html);
  const prices = isKnownLayout ? html.split('role="row"').slice(1).flatMap(row => {
    const [name, , buyText, sellText] = row.split('role="cell"').slice(1).map(cellText);
    const buy = readPrice(buyText);
    if (!name || !buy) return [];
    const unit = normalize(name).match(/dvt: ?(\w+)/)?.[1] ?? 'chi';
    if (!UNITS[unit]) return [];
    return [{ name, unit, buy, sell: readPrice(sellText) }];
  }) : [];
  if (!prices.length) throw new HttpError(502, 'Trang Bảo Tín Mạnh Hải đã đổi cách hiển thị nên không đọc được giá. Giá cũ được giữ nguyên.');
  return prices;
}

export async function fetchGoldPrices() {
  let html;
  try {
    const res = await fetch(PRICE_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    html = await res.text();
  } catch (err) {
    console.error('Gold price page:', err);
    throw new HttpError(502, 'Không kết nối được trang Bảo Tín Mạnh Hải. Vui lòng thử lại sau.');
  }
  return parseGoldPrices(html);
}

// First rule that matches the asset name picks the row on the price page
const RULES = [
  [/sjc/, /sjc/],
  [/\bbac\b.*kg/, /bac.*1 kg/],
  [/\bbac thoi\b/, /bac thoi/],
  [/\bbac\b|ngan gia bao/, /ngan gia bao - tu quy/],
  [/nguyen lieu/, /nguyen lieu \(999\.9\)/],
  [/trang suc.*nhan tron|nhan tron.*trang suc/, /nhan tron/],
  [/trang suc/, /^vang trang suc.*999\.9/],
  [/gift/, /gift/],
  [/kim gia bao|tieu kim cat|nhan tron|9999|999\.9|24k/, /^kim gia bao 24k/],
];

/** Returns { price, row } with the price in VND per asset unit, or { reason } when it cannot be priced */
export function priceAsset(asset, prices) {
  const name = normalize(asset.name);
  const rule = RULES.find(([pattern]) => pattern.test(name));
  if (!rule) return { reason: 'tên không khớp loại nào trên trang' };
  const row = prices.find(p => rule[1].test(normalize(p.name)));
  if (!row) return { reason: 'trang không có giá loại này' };
  const assetUnit = UNITS[normalize(asset.unit)];
  if (!assetUnit) return { reason: `không quy đổi được đơn vị "${asset.unit}"` };
  // The shop only buys some kinds, so those have no selling price
  return { price: Math.round((row.sell ?? row.buy) * assetUnit / UNITS[row.unit]), row };
}
