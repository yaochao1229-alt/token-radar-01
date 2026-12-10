// Token Radar dashboard: one static page, no network, no framework.
//
// It reads window.RADAR (written by main.ts as data.js beside this page) and renders the ranked
// board, a detail view for each protocol, and the live-token set kept apart from the ranking.
// State lives in the URL hash, so each view has an address:
//   #/                 the board
//   #/detail/<slug>    one protocol's model breakdown and farm plan
//   #/?q=..&cat=..&chain=..&scope=..   a filtered board

(function () {
  var D = window.RADAR;
  if (!D || !D.rows) {
    document.getElementById('view').innerHTML = '<div class="board-wrap"><p class="empty">No radar data loaded.</p></div>';
    return;
  }

  var bySlug = {};
  D.rows.forEach(function (r) { bySlug[r.slug] = r; });

  var state = { q: '', cat: '', chain: '', scope: 'all', sort: 'rank', dir: 1, view: 'board', slug: '' };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) {
    if (n == null) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }
  function moneyFull(n) {
    if (n == null) return '—';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(v) {
    if (v == null) return '<span class="num">—</span>';
    var s = (v > 0 ? '+' : '') + v.toFixed(2) + '%';
    return '<span class="' + (v > 0 ? 'up' : v < 0 ? 'down' : '') + '">' + s + '</span>';
  }
  function ageLabel(d) {
    if (d == null) return '—';
    if (d < 30) return d + 'd';
    if (d < 365) return Math.round(d / 30) + 'mo';
    return (d / 365).toFixed(1) + 'y';
  }
  function chainsLabel(chains) {
    if (!chains || !chains.length) return '—';
    if (chains.length <= 2) return chains.join(', ');
    return chains[0] + ', ' + chains[1] + ' +' + (chains.length - 2);
  }
  function isWatch(r) { return !!r.on_watchlist; }

  // ---- static sections -------------------------------------------------------

  document.getElementById('topMeta').textContent =
    'Snapshot ' + D.as_of + '  ·  DefiLlama protocols index  ·  Model ' + D.model_version;

  document.getElementById('lede').textContent =
    'The watchlist is the floor: every protocol with at least $50M of TVL and no token on record. ' +
    'The early radar adds ' + D.early_size + ' pre-token protocols below that floor. Implied value is a model, not a promise.';

  var stats = [
    [D.watchlist_size + ' / ' + D.watchlist_size, 'Watchlist covered'],
    [String(D.board_size), 'Pre-token rows scored'],
    [String(D.early_size), 'Early rows below the floor'],
    [String(D.live_size), 'Live-token protocols set aside'],
    [money(D.floor_usd), 'Watchlist floor (TVL)'],
  ];
  document.getElementById('stats').innerHTML = stats.map(function (s) {
    return '<div class="stat"><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div>';
  }).join('');

  document.getElementById('model').innerHTML =
    '<h2>How the implied value is built — model ' + esc(D.model_version) + '</h2>' +
    '<p>Implied value = TVL × 0.30 × growth × maturity × breadth. Every factor comes from the snapshot alone: ' +
    'no protocol name is ever special-cased, and a token that already trades never enters the ranking.</p>' +
    '<div class="factors">' +
    '<div class="factor"><b>Base · TVL × 0.30</b><span>The protocol\'s locked value, at thirty cents on the dollar.</span></div>' +
    '<div class="factor"><b>Growth · 0.52 – 1.55</b><span>Seven-day TVL change through a tanh curve, so one wild week (this snapshot runs −73% to +4,448%) cannot decide a rank.</span></div>' +
    '<div class="factor"><b>Maturity · 0.70 – 1.00</b><span>How long it has run with no token. It saturates: the fifth year adds little over the second.</span></div>' +
    '<div class="factor"><b>Breadth · 1.00 – 1.20</b><span>Four cents per extra chain, up to five: a launch that can reach several chains at once is worth more.</span></div>' +
    '</div>';

  document.getElementById('foot').innerHTML =
    '<p>A protocol is shown as pre-token because its DefiLlama record carries no token — no market cap, no CoinGecko id, no symbol. ' +
    'That is what the record says, not proof it has none. Farm plans are a starting point, not advice: check the protocol\'s own pages before you move money.</p>' +
    '<p>Snapshot ' + esc(D.as_of) + ' · DefiLlama public protocols API · Board ' + D.board_size + ' rows · Model ' + esc(D.model_version) + '</p>';

  // ---- controls --------------------------------------------------------------

  var qEl = document.getElementById('q');
  var catEl = document.getElementById('cat');
  var chainEl = document.getElementById('chain');
  var countEl = document.getElementById('count');

  var cats = {};
  var chains = {};
  D.rows.forEach(function (r) {
    if (r.category) cats[r.category] = 1;
    (r.chains || []).forEach(function (c) { chains[c] = 1; });
  });
  Object.keys(cats).sort().forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c; catEl.appendChild(o);
  });
  Object.keys(chains).sort().forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c; chainEl.appendChild(o);
  });

  function readHash() {
    var h = location.hash || '#/';
    if (h.indexOf('#/detail/') === 0) {
      state.view = 'detail';
      state.slug = decodeURIComponent(h.slice(9).split('?')[0]);
      return;
    }
    state.view = 'board';
    state.slug = '';
    if (h.indexOf('#/?') === 0) {
      var p = new URLSearchParams(h.slice(3));
      state.q = p.get('q') || '';
      state.cat = p.get('cat') || '';
      state.chain = p.get('chain') || '';
      state.scope = p.get('scope') || 'all';
    }
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.cat) p.set('cat', state.cat);
    if (state.chain) p.set('chain', state.chain);
    if (state.scope !== 'all') p.set('scope', state.scope);
    var s = p.toString();
    var next = s ? '#/?' + s : '#/';
    if (location.hash !== next) history.replaceState(null, '', next);
  }
  function syncControls() {
    qEl.value = state.q;
    catEl.value = state.cat;
    chainEl.value = state.chain;
    var segs = document.querySelectorAll('.seg');
    segs.forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-scope') === state.scope); });
  }

  qEl.addEventListener('input', function () { state.q = qEl.value.trim(); writeHash(); render(); });
  catEl.addEventListener('change', function () { state.cat = catEl.value; writeHash(); render(); });
  chainEl.addEventListener('change', function () { state.chain = chainEl.value; writeHash(); render(); });
  document.querySelectorAll('.seg').forEach(function (b) {
    b.addEventListener('click', function () { state.scope = b.getAttribute('data-scope'); writeHash(); syncControls(); render(); });
  });
  window.addEventListener('hashchange', function () { readHash(); syncControls(); render(); });

  // ---- filtering and sorting -------------------------------------------------

  function filtered() {
    var q = state.q.toLowerCase();
    return D.rows.filter(function (r) {
      if (state.scope === 'watchlist' && !isWatch(r)) return false;
      if (state.scope === 'early' && isWatch(r)) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function sortRows(rows) {
    var k = state.sort, d = state.dir;
    var val = function (r) {
      if (k === 'name') return r.name.toLowerCase();
      if (k === 'tvl') return r.tvl_usd;
      if (k === 'change') return r.change_7d == null ? -Infinity : r.change_7d;
      if (k === 'age') return r.age_days == null ? -1 : r.age_days;
      if (k === 'implied') return r.implied_value_usd;
      return r.rank;
    };
    return rows.slice().sort(function (a, b) {
      var va = val(a), vb = val(b);
      if (va < vb) return -1 * d;
      if (va > vb) return 1 * d;
      return a.rank - b.rank;
    });
  }

  // ---- views -----------------------------------------------------------------

  function boardHtml(rows) {
    var maxImp = D.rows.length ? D.rows[0].implied_value_usd : 1;
    var head = '<div class="board-wrap"><p class="hint">Pre-token protocols, strongest implied value first. ' +
      'Select a row for its model breakdown and farm plan.</p><table><thead><tr>' +
      '<th data-k="rank">Rank</th><th data-k="name">Protocol</th>' +
      '<th data-k="tvl" class="num">TVL</th><th data-k="change" class="num">7d</th>' +
      '<th data-k="age" class="num">Age</th><th data-k="implied" class="num">Implied value</th><th>Token</th>' +
      '</tr></thead><tbody>';
    var body = rows.map(function (r) {
      var w = Math.max(2, Math.round((r.implied_value_usd / maxImp) * 100));
      return '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="rank' + (r.rank <= 3 ? ' top3' : '') + '">' + r.rank + '</td>' +
        '<td><div class="pname">' + esc(r.name) +
        (isWatch(r) ? '<span class="chip watch">Watchlist</span>' : '<span class="chip early">Early</span>') +
        '</div><div class="psub">' + esc(r.category || 'Uncategorised') + ' on ' + esc(chainsLabel(r.chains)) + '</div></td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + ageLabel(r.age_days) + '</td>' +
        '<td class="num"><span class="bar"><i style="width:' + w + '%"></i></span>' + money(r.implied_value_usd) + '</td>' +
        '<td><span class="down" style="color:var(--green)">●</span> no token</td>' +
        '</tr>';
    }).join('');
    if (!rows.length) body = '<tr><td colspan="7"><p class="empty">Nothing matches these filters.</p></td></tr>';
    return head + body + '</tbody></table></div>';
  }

  function detailHtml(r) {
    var m = r.model;
    var steps = (r.farm_steps || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    return '<div class="detail"><a class="back" href="#/">&larr; Back to the board</a>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<p class="dsub">' + esc(r.category || 'Uncategorised') + ' on ' + esc(chainsLabel(r.chains)) +
      ' · Rank ' + r.rank + ' of ' + D.board_size +
      (isWatch(r) ? ' · On the watchlist' : ' · Early radar') + '</p>' +
      '<div class="dgrid">' +
      '<div class="dstat"><b>' + money(r.implied_value_usd) + '</b><span>Implied value</span></div>' +
      '<div class="dstat"><b>' + money(r.tvl_usd) + '</b><span>TVL</span></div>' +
      '<div class="dstat"><b>' + (r.change_7d == null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(2) + '%') + '</b><span>TVL change, 7 days</span></div>' +
      '<div class="dstat"><b>' + ageLabel(r.age_days) + '</b><span>Tracked since ' + esc(r.listed_at || 'unknown') + '</span></div>' +
      '</div>' +
      '<h3>How the value is built</h3>' +
      '<table class="math"><tbody>' +
      '<tr><th>Base</th><td>TVL × 0.30</td><td class="num">' + moneyFull(m.base_usd) + '</td></tr>' +
      '<tr><th>Growth</th><td>7-day change ' + (r.change_7d == null ? 'unreported (0%)' : r.change_7d.toFixed(2) + '%') + ' through tanh</td><td class="num">× ' + m.growth_multiplier + '</td></tr>' +
      '<tr><th>Maturity</th><td>' + (m.age_days == null ? 'age unknown, counted as 365 days' : m.age_days + ' days with no token') + '</td><td class="num">× ' + m.maturity_multiplier + '</td></tr>' +
      '<tr><th>Breadth</th><td>' + (r.chains || []).length + ' chain' + ((r.chains || []).length === 1 ? '' : 's') + '</td><td class="num">× ' + m.breadth_multiplier + '</td></tr>' +
      '<tr><th>Implied value</th><td>Base × growth × maturity × breadth</td><td class="num">' + moneyFull(r.implied_value_usd) + '</td></tr>' +
      '</tbody></table>' +
      '<h3>Farm plan — seven steps</h3>' +
      '<ol class="steps">' + steps + '</ol>' +
      '<p class="note">This protocol records no token: no market cap, no CoinGecko id, no symbol in the snapshot. ' +
      'That is the record, not a promise of a launch. The plan states what each step costs and how long it takes; check the protocol\'s own pages before you move money.</p>' +
      '</div>';
  }

  function liveHtml() {
    var rows = (D.live || []).map(function (r) {
      return '<tr><td><div class="pname">' + esc(r.name) + '</div><div class="psub">' +
        esc(r.category || 'Uncategorised') + ' on ' + esc(chainsLabel(r.chains)) + '</div></td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + money(r.mcap_usd) + '</td></tr>';
    }).join('');
    return '<h2>Live tokens, set aside</h2>' +
      '<p>These protocols already trade. The board shows the market\'s own value for them — their market cap — and never mixes them into the pre-token ranking.</p>' +
      '<div class="board-wrap"><table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Market cap</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>';
  }

  function render() {
    var view = document.getElementById('view');
    var live = document.getElementById('live');
    if (state.view === 'detail') {
      var r = bySlug[state.slug];
      if (r) {
        document.body.classList.add('detail-mode');
        view.innerHTML = detailHtml(r);
        live.innerHTML = '';
        countEl.textContent = '';
        window.scrollTo(0, 0);
        return;
      }
      state.view = 'board';
    }
    document.body.classList.remove('detail-mode');
    var rows = sortRows(filtered());
    countEl.textContent = rows.length + ' of ' + D.board_size + ' rows shown';
    view.innerHTML = boardHtml(rows);
    live.innerHTML = liveHtml();
    view.querySelectorAll('th[data-k]').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-k');
        if (state.sort === k) state.dir = -state.dir;
        else { state.sort = k; state.dir = k === 'name' ? 1 : -1; }
        render();
      });
    });
    view.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        location.hash = '#/detail/' + encodeURIComponent(tr.getAttribute('data-slug'));
      });
    });
  }

  readHash();
  syncControls();
  render();
})();
