const CATEGORY_ORDER = [
  '記事を探す・読む',
  '記事を書く・編集する',
  '画像・デザインを作る',
  '保存・管理する',
  '交流・通知を管理する',
  '活動を分析・記録する',
  'データを取得・出力する',
  '表示・操作環境を変える'
];

const PRICE_ORDER = [
  '無料',
  '条件付き無料',
  '1～500円',
  '501～1,000円',
  '1,001～3,000円',
  '3,001円以上',
  '月額・メンバーシップ',
  '価格不明'
];

// 画面に出す名前。CSV の値は変えず、ボタン・札・カードで同じ呼び名にそろえる。
const PURPOSES = [
  ['記事を書く・編集する', '記事を書く'],
  ['画像・デザインを作る', '画像を作る'],
  ['活動を分析・記録する', '分析する'],
  ['データを取得・出力する', 'データを取り出す'],
  ['保存・管理する', '保存・管理'],
  ['記事を探す・読む', '記事を読む'],
  ['交流・通知を管理する', 'コメント・通知'],
  ['表示・操作環境を変える', '画面を使いやすく']
];
const PURPOSE_LABELS = new Map(PURPOSES);

const PRICES = {
  '無料': ['無料', 'free'],
  '条件付き無料': ['一部無料', 'conditional'],
  '1～500円': ['1～500円', 'paid'],
  '501～1,000円': ['501～1,000円', 'paid'],
  '1,001～3,000円': ['1,001～3,000円', 'paid'],
  '3,001円以上': ['3,001円以上', 'paid'],
  '月額・メンバーシップ': ['月額・メンバーシップ', 'membership'],
  '価格不明': ['価格不明', 'unknown']
};

const SORTS = [
  ['default', '標準'],
  ['updated', '情報更新が新しい順'],
  ['name', 'ツール名順'],
  ['author', '作者名順']
];

// 左の言葉で探したら、左と右の言葉を全部探す。
const SYNONYMS = [
  [['サムネ', 'サムネイル', '見出し画像', 'アイキャッチ', 'ヘッダー画像'], []],
  [['アクセス解析', 'アクセス分析', 'アクセス数', '閲覧数', 'アナリティクス', 'PV'], ['アクセス', 'ビュー数']],
  [['ネタ', 'ネタ出し', 'ネタ探し', 'アイデア'], ['切り口', '一次情報', 'テーマガチャ', '書くテーマ', '企画室', '記事の企画']],
  [['イラスト', '挿絵'], ['画像生成']],
  [['予約投稿', '投稿予約', '投稿予定', '予約'], []],
  [['文章チェック', '校正', '推敲', '誤字'], []],
  [['共同マガジン', '共同運営マガジン', '共マガ'], []],
  [['メンバーシップ', 'メンシプ'], []],
  [['漫画', 'マンガ', 'コミック', '4コマ'], []]
];

const FAVORITES_KEY = 'favoriteTools';
const THUMBNAIL_KEY = 'thumbnailDisplay';

const $ = id => document.getElementById(id);
const elements = {
  search: $('searchInput'),
  purposes: $('purposeButtons'),
  results: $('results'),
  bar: $('resultBar'),
  count: $('resultSummaryCount'),
  filters: $('activeFilters'),
  chips: $('filterChips'),
  clearChips: $('clearChips'),
  favoriteView: $('favoriteView'),
  openPanel: $('openPanel'),
  grid: $('toolsGrid'),
  updatedAt: $('pageUpdatedAt'),
  latestUpdate: $('latestUpdate'),
  updateLog: $('updateLogList'),
  panel: $('filterPanel'),
  panelTitle: $('panelTitle'),
  panelSearch: $('panelSearch'),
  panelPurpose: $('panelPurpose'),
  panelPrice: $('panelPrice'),
  panelSort: $('panelSort'),
  thumbnails: $('thumbnailDisplay'),
  panelReset: $('panelReset'),
  panelApply: $('panelApply')
};

const EMPTY_STATE = { query: '', categories: [], prices: [], favorites: false, change: null, sort: 'default' };
let state = { ...EMPTY_STATE };
let draftReset = false;
let draft = null; // 条件を選んでいる間の、まだ決めていない条件
let lastView = null; // ひとつ前の条件と、そのとき見ていた位置
let beforeFavorites = null; // ♥だけを見る前の条件と位置
let showThumbnails = true;
let allTools = [];
let updateLogEntries = [];

function normalizeCategory(tool) {
  return CATEGORY_ORDER.includes(tool.category) ? tool.category : '保存・管理する';
}

function deriveStatus(rawStatus = '') {
  const availability = rawStatus.includes('開発中')
    ? '開発中'
    : rawStatus.includes('休止')
      ? '休止中'
      : rawStatus.includes('終了')
        ? '公開終了'
        : '公開中';

  let priceCategory = '価格不明';

  if (rawStatus.includes('メンバーシップ') || rawStatus.startsWith('月額')) {
    priceCategory = '月額・メンバーシップ';
  } else if (
    rawStatus.includes('基本無料') ||
    rawStatus.includes('無料版') ||
    rawStatus.includes('無料利用可') ||
    rawStatus.includes('一部無料') ||
    rawStatus.includes('無料体験') ||
    rawStatus.includes('リポストで無料') ||
    (rawStatus.includes('API利用料別') && !rawStatus.startsWith('有料'))
  ) {
    priceCategory = '条件付き無料';
  } else if (rawStatus.startsWith('無料')) {
    priceCategory = '無料';
  } else {
    const match = rawStatus.replace(/,/g, '').match(/(\d{1,6})\s*円/);
    if (match) {
      const price = Number(match[1]);
      priceCategory = price <= 500
        ? '1～500円'
        : price <= 1000
          ? '501～1,000円'
          : price <= 3000
            ? '1,001～3,000円'
            : '3,001円以上';
    }
  }

  return { availability, priceCategory };
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }

  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function rowToTool(row) {
  const tool = {
    name: (row[0] || '').trim(),
    author: (row[1] || '').trim(),
    category: (row[2] || '').trim(),
    description: (row[3] || '').trim(),
    rawStatus: (row[4] || '').trim(),
    link: (row[5] || '').trim(),
    updatedAt: (row[6] || '').trim(),
    thumbnail: (row[7] || '').trim()
  };

  tool.category = normalizeCategory(tool);
  return Object.assign(tool, deriveStatus(tool.rawStatus));
}

function escapeHTML(value) {
  // Text nodes and quoted attributes must both be safe.
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function formatShortDate(date) {
  const [year, month, day] = date.split('-');
  if (!year || !month || !day) return date;
  return `${year.slice(-2)}/${month}/${day}`;
}

function changeTypeFromSummaryPart(part) {
  if (/^追加\d+件$/.test(part)) return 'added';
  if (/^更新\d+件$/.test(part)) return 'updated';
  return '';
}

// 全角と半角、大文字と小文字、ひらがなとカタカナの違いをならす。
function normalizeText(value) {
  return value.normalize('NFKC').toLowerCase()
    .replace(/[ぁ-ゖ]/g, char => String.fromCharCode(char.charCodeAt(0) + 0x60));
}

const SYNONYM_GROUPS = SYNONYMS.map(([asks, more]) => ({
  asks: asks.map(normalizeText),
  words: [...asks, ...more].map(normalizeText)
}));

function searchTerms(query) {
  return normalizeText(query).split(/\s+/).filter(Boolean)
    .map(term => SYNONYM_GROUPS.find(group => group.asks.includes(term))?.words || [term]);
}

// 値段が1つに決まるものは、その金額を返す。
function exactPrice(rawStatus) {
  const match = rawStatus.match(/^有料（(?:単品|通常|確認時)?([\d,]+)円(?:）|・)/);
  return match ? `${Number(match[1].replace(/,/g, '')).toLocaleString('ja-JP')}円` : '';
}

function prepareSearchText(tool) {
  tool.searchText = normalizeText([
    tool.name, tool.author, tool.description, tool.category, tool.rawStatus
  ].join('\n'));
  return tool;
}

function updatePageDate() {
  const latest = [
    ...allTools.map(tool => tool.updatedAt),
    ...updateLogEntries.map(entry => entry.date)
  ]
    .filter(Boolean)
    .sort()
    .at(-1) || '—';

  elements.updatedAt.textContent = `最終更新 ${latest.replaceAll('-', '.')}`;
}

function renderUpdateSummary(update) {
  const summary = update.summary || '';
  const parts = summary.split(/(追加\d+件|更新\d+件)/g).filter(Boolean);

  return parts.map(part => {
    const type = changeTypeFromSummaryPart(part);
    const targets = type && Array.isArray(update.changes?.[type]) ? update.changes[type] : [];

    if (!type || targets.length === 0) return escapeHTML(part);

    const isActive = state.change?.date === update.date && state.change?.type === type;
    const label = type === 'added' ? '追加' : '更新';

    return `<button class="update-log-filter${isActive ? ' is-active' : ''}" type="button" data-update-date="${escapeHTML(update.date || '')}" data-change-type="${type}" aria-pressed="${isActive}" title="${escapeHTML(formatShortDate(update.date || ''))}に${label}された${targets.length}件だけ表示">${escapeHTML(part)}</button>`;
  }).join('');
}

function renderUpdateLog(updates) {
  if (!elements.updateLog) return;

  if (!Array.isArray(updates) || updates.length === 0) {
    elements.updateLog.innerHTML = '<p>更新履歴はまだありません</p>';
    return;
  }

  elements.updateLog.innerHTML = updates.map(update => {
    const date = escapeHTML(update.date || '');
    return `<p><time datetime="${date}">${escapeHTML(formatShortDate(update.date || ''))}</time><span>${renderUpdateSummary(update)}</span></p>`;
  }).join('');
}

async function loadUpdateLog() {
  try {
    const response = await fetch('./updates.json?v=20270102-roll2');
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    updateLogEntries = await response.json();
    renderUpdateLog(updateLogEntries);
    elements.latestUpdate.textContent = updateLogEntries[0]?.summary || '';
    updatePageDate();
  } catch (error) {
    console.error(error);
    elements.updateLog.innerHTML = '<p>更新履歴の読み込みに失敗しました</p>';
  }
}

function allowedHttpsUrl(rawUrl, host) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' &&
      url.hostname === host &&
      !url.port &&
      !url.username &&
      !url.password
      ? url.href
      : '';
  } catch {
    return '';
  }
}

const safeNoteUrl = url => allowedHttpsUrl(url, 'note.com');
const safeThumbnailUrl = url => allowedHttpsUrl(url, 'assets.st-note.com');
const toolKey = tool => `${tool.name}|||${tool.author}`;

function getFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

const savedTools = () => {
  const favorites = getFavorites();
  return allTools.filter(tool => favorites.has(toolKey(tool)));
};

function filterTools(conditions) {
  const terms = searchTerms(conditions.query);
  const favorites = conditions.favorites ? getFavorites() : null;
  const changed = conditions.change ? new Set(conditions.change.names) : null;

  return allTools.filter(tool =>
    terms.every(words => words.some(word => tool.searchText.includes(word))) &&
    (!conditions.categories.length || conditions.categories.includes(tool.category)) &&
    (!conditions.prices.length || conditions.prices.includes(tool.priceCategory)) &&
    (!favorites || favorites.has(toolKey(tool))) &&
    (!changed || changed.has(tool.name))
  );
}

function sortTools(tools, conditions) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'ja');
  if (conditions.sort === 'updated') return tools.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || byName(a, b));
  if (conditions.sort === 'name') return tools.sort(byName);
  if (conditions.sort === 'author') return tools.sort((a, b) => a.author.localeCompare(b.author, 'ja') || byName(a, b));
  if (conditions.change) {
    const order = new Map(conditions.change.names.map((name, index) => [name, index]));
    return tools.sort((a, b) => order.get(a.name) - order.get(b.name));
  }
  return tools;
}

// 同じ種類の条件は足し合わせ、違う種類の条件は重ねる。札は1つずつ外せる。
function activeConditions(conditions) {
  const list = [];
  if (conditions.favorites) list.push({ id: 'favorites', type: 'favorites', label: '♥だけ', without: { favorites: false } });
  if (conditions.change) {
    const kind = conditions.change.type === 'added' ? '追加' : '更新';
    list.push({ id: 'update', type: 'update', label: `${formatShortDate(conditions.change.date)}の${kind}`, without: { change: null } });
  }
  if (conditions.query.trim()) list.push({ id: 'search', type: 'search', label: conditions.query.trim(), without: { query: '' } });
  conditions.categories.forEach(value => list.push({
    id: `category:${value}`, type: 'category', label: PURPOSE_LABELS.get(value),
    without: { categories: conditions.categories.filter(item => item !== value) }
  }));
  conditions.prices.forEach(value => list.push({
    id: `price:${value}`, type: 'price', label: PRICES[value][0],
    without: { prices: conditions.prices.filter(item => item !== value) }
  }));
  if (conditions.sort !== 'default') list.push({ id: 'sort', type: 'sort', label: new Map(SORTS).get(conditions.sort), without: { sort: 'default' } });
  return list;
}

function createCard(tool, favorites) {
  const [priceText, priceClass] = PRICES[tool.priceCategory];
  const key = toolKey(tool);
  const isFavorite = favorites.has(key);
  const noteUrl = safeNoteUrl(tool.link);
  const thumbnailUrl = safeThumbnailUrl(tool.thumbnail);
  const name = escapeHTML(tool.name);

  const thumbnail = showThumbnails && thumbnailUrl
    ? `<img class="card-thumbnail" src="${escapeHTML(thumbnailUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : '';
  const title = noteUrl
    ? `<a class="card-link" href="${escapeHTML(noteUrl)}" target="_blank" rel="noopener noreferrer">${name}</a>`
    : name;
  const price = exactPrice(tool.rawStatus) || priceText;
  const stopped = ['休止中', '公開終了'].includes(tool.availability);
  const badges = [
    stopped ? '' : `<span class="badge badge-${priceClass}">${escapeHTML(price)}</span>`,
    tool.availability !== '公開中' ? `<span class="availability-badge${stopped ? ' is-stopped' : ''}">${escapeHTML(tool.availability)}</span>` : ''
  ].join('');
  const said = [price, '公開中', `有料（${price}）`, `有料（${price.replace(',', '')}）`];
  const detail = tool.rawStatus && !said.includes(tool.rawStatus)
    ? `<p class="card-status-detail">${escapeHTML(tool.rawStatus)}</p>`
    : '';

  return `<article class="card${stopped ? ' is-stopped' : ''}">${thumbnail}<div class="card-inner"><div class="card-top"><h3 class="card-title">${title}</h3><button class="favorite-btn${isFavorite ? ' is-favorite' : ''}" type="button" data-key="${escapeHTML(encodeURIComponent(key))}" aria-label="${name}をお気に入りに入れる" aria-pressed="${isFavorite}">${isFavorite ? '♥' : '♡'}</button></div><p class="card-author">${escapeHTML(tool.author)}</p><p class="card-desc">${escapeHTML(tool.description)}</p><p class="card-meta">${badges}<span class="card-category">${escapeHTML(PURPOSE_LABELS.get(tool.category))}</span></p>${detail}</div></article>`;
}

function optionButton(value, label, count, selected) {
  const amount = count === null ? '' : `<span class="option-count">${count}</span>`;
  const disabled = count === 0 && !selected ? ' disabled' : '';
  return `<button type="button" data-value="${escapeHTML(value)}" aria-pressed="${selected}"${disabled}>${escapeHTML(label)}${amount}</button>`;
}

// ボタンの数字は、ほかの条件を残したまま、それを選んだときの件数。
function renderPurposes(container, conditions) {
  const pool = filterTools({ ...conditions, categories: [] });
  setButtons(container, PURPOSES.map(([value, label]) =>
    optionButton(value, label, pool.filter(tool => tool.category === value).length, conditions.categories.includes(value))));
}

// 描き直しても、キーボードの位置を保つ。
function setButtons(container, buttons) {
  const focused = container.contains(document.activeElement) ? document.activeElement.dataset.value : null;
  container.innerHTML = buttons.join('');
  if (focused !== null) [...container.children].find(button => button.dataset.value === focused)?.focus({ preventScroll: true });
}

function renderFavoriteView() {
  const count = savedTools().length;
  elements.favoriteView.hidden = count === 0 && !state.favorites;
  elements.favoriteView.textContent = `♥ ${count}${state.favorites ? ' ×' : ''}`;
  elements.favoriteView.setAttribute('aria-pressed', String(state.favorites));
  elements.favoriteView.setAttribute('aria-label', state.favorites ? 'お気に入りだけの表示をやめる' : `お気に入り${count}件だけを見る`);
}

function renderChips() {
  const all = activeConditions(state);
  const active = all.filter(condition => condition.id !== 'favorites'); // ♥は、ボタンのほうに出す
  elements.chips.innerHTML = active.map(({ id, label }) =>
    `<button type="button" class="filter-chip" data-filter="${escapeHTML(id)}" aria-label="${escapeHTML(label)}の条件を外す"><span>${escapeHTML(label)}</span> ×</button>`
  ).join('');
  elements.filters.hidden = active.length === 0;
  elements.clearChips.hidden = active.length < 2;
  elements.openPanel.classList.toggle('is-active', all.length > 0);
}

function renderEmpty() {
  const exits = activeConditions(state).filter(condition => condition.type !== 'sort')
    .map(condition => ({ ...condition, count: filterTools({ ...state, ...condition.without }).length }))
    .filter(condition => condition.count > 0);
  const buttons = exits.map(({ id, label, count }) =>
    `<button type="button" data-filter="${escapeHTML(id)}">「${escapeHTML(label)}」を外す<span class="option-count">${count}件</span></button>`).join('');
  return `<div class="empty-state" role="status"><p>条件に合うツールが見つかりませんでした。</p>${state.query.trim() ? '<p>「サムネ」「予約」のような短い言葉で探してみてください。</p>' : ''}<div class="empty-actions">${buttons}<button type="button" data-filter="all">すべてのツールを見る</button></div></div>`;
}

function renderTools() {
  const tools = sortTools(filterTools(state), state);
  const favorites = getFavorites();

  elements.count.innerHTML = `<span class="result-number">${tools.length}</span>件`;
  renderPurposes(elements.purposes, state);
  renderFavoriteView();
  renderChips();
  elements.grid.innerHTML = tools.length
    ? tools.map(tool => createCard(tool, favorites)).join('')
    : renderEmpty();
  return tools.length;
}

function scrollToResults() {
  const distance = Math.abs(elements.results.getBoundingClientRect().top);
  const calm = distance > window.innerHeight * 1.5 || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  elements.results.scrollIntoView({ behavior: calm ? 'instant' : 'smooth', block: 'start' });
}

const viewKey = conditions => JSON.stringify(conditions);

// 「戻る」で1つ前の条件へ。条件は URL に出さず、ブラウザの履歴の中だけに持つ。
function rememberScroll() {
  history.replaceState({ ...history.state, view: state, scrollY: window.scrollY }, '');
}

function show(scrollY) {
  if (!state.favorites) beforeFavorites = null;
  if (elements.search.value !== state.query) elements.search.value = state.query;
  renderUpdateLog(updateLogEntries);
  renderTools();
  if (scrollY !== undefined) window.scrollTo({ top: scrollY, behavior: 'instant' });
}

// 新しい条件なら結果の先頭へ。ひとつ前の条件に戻したときは、見ていた位置へ。
function setState(changes, { scroll = true, typing = false } = {}) {
  if (!typing) flushSearch();
  const next = { ...state, ...changes };
  const changed = viewKey(next) !== viewKey(state);
  const back = scroll && lastView?.key === viewKey(next) ? lastView : null;
  const inPanel = history.state?.panel;
  if (changed && !inPanel && !(typing && history.state?.typing)) {
    rememberScroll();
    history.pushState({ view: next, typing }, '');
  } else if (changed || inPanel) {
    history.replaceState({ view: next, typing }, '');
  }
  if (changed && scroll) lastView = { key: viewKey(state), scrollY: window.scrollY };
  state = next;
  show(back?.scrollY);
  if (scroll && !back) scrollToResults();
}

function onHistoryBack(event) {
  if (elements.panel.open) {
    elements.panel.close();
    return;
  }
  const view = event.state?.view || EMPTY_STATE;
  if (viewKey(view) === viewKey(state)) return;
  flushSearch();
  state = view;
  lastView = null;
  show(event.state?.scrollY || 0);
}

function removeCondition(id) {
  if (id === 'all') {
    trackCompassEvent('compass_filter_reset');
    setState(EMPTY_STATE);
    return;
  }
  trackCompassEvent('compass_filter_remove', { filter_type: id.split(':')[0] });
  if (id === 'favorites') {
    toggleFavoriteView();
    return;
  }
  setState(activeConditions(state).find(condition => condition.id === id)?.without || {});
}

// ♥だけを見て、もう一度押すと、元の条件と位置に戻る。
function toggleFavoriteView() {
  trackCompassEvent('compass_filter', { filter_type: 'favorites', filter_value: state.favorites ? 'off' : 'on' });
  if (!state.favorites) {
    const previous = { state: { ...state }, scrollY: window.scrollY };
    setState({ ...EMPTY_STATE, favorites: true });
    beforeFavorites = previous;
    return;
  }
  const previous = beforeFavorites;
  if (!previous) {
    setState({ favorites: false });
    return;
  }
  setState(previous.state, { scroll: false });
  window.scrollTo({ top: previous.scrollY, behavior: 'instant' });
}

function toggleFavorite(button) {
  flushSearch();
  const key = decodeURIComponent(button.dataset.key);
  const favorites = getFavorites();
  const added = !favorites.has(key);
  added ? favorites.add(key) : favorites.delete(key);
  localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites]));
  trackCompassEvent('compass_favorite', { tool_key: key });

  if (state.favorites) {
    renderTools();
    return;
  }
  button.textContent = added ? '♥' : '♡';
  button.classList.toggle('is-favorite', added);
  button.setAttribute('aria-pressed', String(added));
  renderFavoriteView();
}

function toggleUpdateFilter(date, type) {
  const names = updateLogEntries.find(entry => entry.date === date)?.changes?.[type];
  if (!Array.isArray(names) || names.length === 0) return;
  const same = state.change?.date === date && state.change?.type === type;
  setState({ change: same ? null : { date, type, names } }, { scroll: !same });
}

// ---- 条件を変える ----

function renderPanel() {
  renderPurposes(elements.panelPurpose, draft);
  const pool = filterTools({ ...draft, prices: [] });
  setButtons(elements.panelPrice, PRICE_ORDER.map(value =>
    optionButton(value, PRICES[value][0], pool.filter(tool => tool.priceCategory === value).length, draft.prices.includes(value))));
  setButtons(elements.panelSort, SORTS.map(([value, label]) => optionButton(value, label, null, draft.sort === value)));

  const count = filterTools(draft).length;
  elements.panelTitle.textContent = draft.favorites ? '♥の中から選ぶ' : '条件を選ぶ';
  elements.panelApply.textContent = count ? `${count}件を見る` : '0件です。条件を減らしてみてください';
  elements.panelApply.disabled = count === 0;
  elements.panelReset.disabled = activeConditions({ ...draft, favorites: false }).length === 0;
}

function openPanel() {
  flushSearch();
  draftReset = false;
  draft = { ...state };
  elements.panelSearch.value = draft.query;
  elements.thumbnails.checked = showThumbnails;
  renderPanel();
  rememberScroll();
  history.pushState({ view: state, panel: true }, '');
  elements.panel.showModal();
  elements.panel.querySelector('.panel-body').scrollTop = 0;
}

function applyPanel() {
  if (!draft) return;
  const next = { ...draft, query: elements.panelSearch.value };
  const changed = Object.keys(next).filter(key => viewKey(next[key]) !== viewKey(state[key]));
  const thumbnailsChanged = elements.thumbnails.checked !== showThumbnails;
  elements.panel.close();
  if (thumbnailsChanged) {
    showThumbnails = elements.thumbnails.checked;
    localStorage.setItem(THUMBNAIL_KEY, showThumbnails ? 'show' : 'hide');
  }
  if (!changed.length) {
    if (thumbnailsChanged) {
      renderTools();
      scrollToResults();
    }
    return;
  }

  if (draftReset) trackCompassEvent('compass_filter_reset');
  for (const [key, type] of [['categories', 'category'], ['prices', 'price']]) {
    if (!draftReset) state[key].filter(value => !next[key].includes(value))
      .forEach(() => trackCompassEvent('compass_filter_remove', { filter_type: type }));
    next[key].filter(value => !state[key].includes(value))
      .forEach(value => trackCompassEvent('compass_filter', { filter_type: type, filter_value: value }));
  }
  if (!draftReset && changed.includes('query') && !next.query.trim()) trackCompassEvent('compass_filter_remove', { filter_type: 'search' });
  if (!draftReset && changed.includes('change') && !next.change) trackCompassEvent('compass_filter_remove', { filter_type: 'update' });
  if (changed.includes('sort')) trackCompassEvent('compass_sort', { order: next.sort });
  setState(next);
  if (changed.includes('query')) trackSearch();
}

function trackCompassEvent(name, params = {}) {
  window.compassAnalytics?.event(name, params);
}

let searchTimer = null;
let pendingSearch = null;

function trackSearch(conditions = state) {
  const query = conditions.query.trim();
  if (!query) return;
  // Free text can contain contact details; never send obvious identifiers.
  const safeQuery = /[@＠]|https?:|www\.|\d{5,}/i.test(query) ? '[非収集]' : query.slice(0, 100);
  const count = filterTools(conditions).length;
  const params = {
    search_term: safeQuery,
    result_count: count,
    search_scope: conditions.categories.length || conditions.prices.length || conditions.favorites || conditions.change ? 'filtered' : 'all'
  };
  trackCompassEvent('compass_search', params);
  if (count === 0) trackCompassEvent('compass_search_zero', params);
}

function flushSearch() {
  clearTimeout(searchTimer);
  searchTimer = null;
  const conditions = pendingSearch;
  pendingSearch = null;
  if (conditions) trackSearch(conditions);
}

// 日本語の変換中は動かさず、確定してから探す。
function onTextInput(input, handler) {
  input.addEventListener('input', event => { if (!event.isComposing) handler(input.value); });
  input.addEventListener('compositionend', () => handler(input.value));
}

function attachListeners() {
  onTextInput(elements.search, query => {
    if (query === state.query) return;
    setState({ query }, { scroll: false, typing: true });
    clearTimeout(searchTimer);
    pendingSearch = { ...state };
    searchTimer = setTimeout(flushSearch, 700);
  });
  elements.search.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
    flushSearch();
    elements.search.blur();
    scrollToResults();
  });

  elements.purposes.addEventListener('click', event => {
    const purpose = event.target.closest('button')?.dataset.value;
    if (!purpose) return;
    const selected = !(state.categories.length === 1 && state.categories[0] === purpose);
    trackCompassEvent('compass_purpose', { purpose, selected });
    if (selected && !state.categories.includes(purpose)) trackCompassEvent('compass_filter', { filter_type: 'category', filter_value: purpose });
    if (!selected || state.categories.some(value => value !== purpose)) trackCompassEvent('compass_filter_remove', { filter_type: 'category' });
    setState({ categories: selected ? [purpose] : [] }, { scroll: selected });
  });

  elements.filters.addEventListener('click', event => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    removeCondition(button.dataset.filter);
    elements.openPanel.focus({ preventScroll: true });
  });
  elements.favoriteView.addEventListener('click', toggleFavoriteView);

  elements.updateLog.addEventListener('click', event => {
    const button = event.target.closest('.update-log-filter');
    if (!button) return;
    trackCompassEvent('compass_update_filter', { update_date: button.dataset.updateDate, change_type: button.dataset.changeType });
    toggleUpdateFilter(button.dataset.updateDate, button.dataset.changeType);
  });

  elements.openPanel.addEventListener('click', openPanel);
  $('closePanel').addEventListener('click', () => elements.panel.close());
  elements.panelApply.addEventListener('click', applyPanel);
  elements.panel.addEventListener('click', event => { if (event.target === elements.panel) elements.panel.close(); });
  // ×・Esc・外側を押したときは、何も変えない。
  elements.panel.addEventListener('close', () => {
    draft = null;
    if (history.state?.panel) history.back();
  });
  window.addEventListener('popstate', onHistoryBack);
  window.addEventListener('pagehide', () => { flushSearch(); rememberScroll(); });
  elements.panelReset.addEventListener('click', () => {
    draftReset = true;
    draft = { ...EMPTY_STATE, favorites: draft.favorites };
    elements.panelSearch.value = '';
    renderPanel();
  });
  onTextInput(elements.panelSearch, query => {
    if (!draft) return;
    draft.query = query;
    renderPanel();
  });
  elements.panelSearch.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) elements.panelSearch.blur();
  });
  const pick = (container, choose) => container.addEventListener('click', event => {
    const value = event.target.closest('button')?.dataset.value;
    if (value === undefined) return;
    choose(value);
    renderPanel();
  });
  // 並びをそろえておくと、押した順が違っても同じ条件として扱える。
  const toggle = (order, chosen, value) => order.filter(item => (item === value) !== chosen.includes(item));
  pick(elements.panelPurpose, value => { draft.categories = toggle(PURPOSES.map(([key]) => key), draft.categories, value); });
  pick(elements.panelPrice, value => { draft.prices = toggle(PRICE_ORDER, draft.prices, value); });
  pick(elements.panelSort, value => { draft.sort = value; });

  elements.grid.addEventListener('click', event => {
    const exit = event.target.closest('button[data-filter]');
    if (exit) {
      removeCondition(exit.dataset.filter);
      return;
    }
    const favorite = event.target.closest('.favorite-btn');
    if (favorite) {
      toggleFavorite(favorite);
      return;
    }
    const link = event.target.closest('.card-link');
    if (!link) return;
    flushSearch();
    trackCompassEvent('tool_article_click', {
      tool_name: link.textContent.trim(),
      author: link.closest('.card').querySelector('.card-author').textContent.trim(),
      link_url: link.href
    });
  });

  elements.grid.addEventListener('error', event => {
    if (event.target.matches?.('.card-thumbnail')) event.target.remove();
  }, true);
}

async function loadTools() {
  try {
    const response = await fetch('./note%20tools.csv?v=20270102-roll2');
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

    const rows = parseCSV(await response.text())
      .filter(row => row.some(cell => cell.trim() !== ''));

    allTools = rows.slice(1).map(rowToTool).map(prepareSearchText);
    const opened = history.state; // 読み込み直したときは、前の条件と位置から
    if (opened?.view) state = opened.view;
    else state.query = elements.search.value;
    history.scrollRestoration = 'manual';
    history.replaceState({ ...opened, view: state, panel: false }, '');
    updatePageDate();
    attachListeners();
    show(opened?.scrollY || 0);
  } catch (error) {
    console.error(error);
    elements.grid.innerHTML = `<div class="empty-state">データの読み込みに失敗しました。<br>エラー: ${escapeHTML(error.message)}</div>`;
  }
}

showThumbnails = localStorage.getItem(THUMBNAIL_KEY) !== 'hide';
loadUpdateLog();
loadTools();
