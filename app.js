(async () => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const names = {quarterly:'quarterly', fac:'facilities', bd:'breakdowns', tr:'trends', fw:'fieldwork', tg:'targets', ind:'indicators', pub:'published', map:'map'};
const D = {};
let LIVE = null, liveErr = false;
const liveURL = () => 'https://raw.githubusercontent.com/odoema/uganda-pac-dashboard/live/live.json?t=' + Math.floor(Date.now() / 60000);
try {
  await Promise.all(Object.entries(names).map(async ([k, f]) => { const r = await fetch('data/' + f + '.json'); if (!r.ok) throw Error(f); D[k] = (await r.json()).rows; }));
  await document.fonts.ready;
} catch (e) { $('.page').hidden = false; $('.page').innerHTML = '<p class="err">The data files did not load. Refresh the page to try again.</p>'; return; }

/* ---------- state ---------- */
const SAMPLE = {bd:D.bd, tr:D.tr, fw:D.fw}, NAMES = Object.fromEntries(D.fw.map(r => [r.tool, r.name])), SQ = [...new Set(D.quarterly.map(r => r.quarter))].sort();
let QS = SQ;
const RG = ['Central','Eastern','Northern','Western'], LV = ['HC III','HC IV','Hospital','Private or NGO'];
const S = {src:new URLSearchParams(location.search).get('data') === 'live' ? 'live' : 'sample', page:'overview', region:'', level:'', quarter:QS[QS.length - 1], code:'R1', group:'', sort:{fac:['ready',1], ind:null}};
const RUN = new Set(['T1','T2','C3','C4','C5']), GOAL = {T1:3000, T2:520, C3:10000, C4:500, C5:4e6, Q1:37500};
const SHORT = {T3:'Skills check passed', T4:'Competent at 6 months', T5:'Practising in 90 days', R1:'Ready to standard', R2:'Working MVA kit', Q2:'Managed to standard', Q4:'Safe method used', Q7:'Modern method accepted', C1:'Arrived within 24 hours', D2:'Accurate data'};
const TEN = ['T3','T4','T5','R1','R2','Q2','Q4','Q7','C1','D2'];
const I = Object.fromEntries(D.ind.map(i => [i.code, i])), target = c => I[c].target_pct || GOAL[c] || null;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const T = () => d3.transition().duration(still ? 0 : 750).ease(d3.easeCubicOut);
const nf = n => Math.round(n).toLocaleString('en'), pc = v => Math.round(v) + '%';
const nice = d => d3.timeFormat('%-d %b')(new Date(d + 'T12:00:00'));

function val(code, o = {}) {
  const q = o.quarter || S.quarter, region = 'region' in o ? o.region : S.region, level = 'level' in o ? o.level : S.level;
  if (S.src === 'live') {
    const r = (LIVE ? LIVE.ind : []).filter(r => r.code === code && r.region === region && r.level === level && (RUN.has(code) && !o.only ? r.quarter <= q : r.quarter === q));
    if (!r.length) return null;
    const n = d3.sum(r, z => z.num), d = r[0].den == null ? 0 : d3.sum(r, z => z.den);
    return {v:d ? n / d * 100 : n, n, d, pct:!!d};
  }
  let n = 0, d = 0, any = false, isPct = false;
  for (const r of D.quarterly) {
    if (r.code !== code || (region && r.region !== region) || (level && r.level !== level)) continue;
    if (RUN.has(code) && !o.only ? r.quarter > q : r.quarter !== q) continue;
    any = true; n += r.num; if (r.den != null) { d += r.den; isPct = true; }
  }
  if (!any) return null;
  if (isPct && d < 5) return {v:null, n, d, pct:true, small:true};
  return {v:isPct ? n / d * 100 : n, n, d, pct:isPct};
}
const show = x => !x ? '—' : x.small ? 'Under 5' : x.pct ? pc(x.v) : nf(x.v);
const series = c => QS.map(q => ({q, x:val(c, {quarter:q})})).filter(d => d.x && d.x.v != null).map(d => ({q:d.q, v:d.x.v, x:d.x}));
function share(chart) {
  const m = new Map();
  D.bd.forEach(r => { if (r.chart !== chart || (S.src === 'live' ? r.region !== S.region : S.region && r.region !== S.region)) return; const o = m.get(r.label) || {label:r.label, sort:r.sort, num:0, den:0}; o.num += r.num; o.den += r.den; m.set(r.label, o); });
  return [...m.values()].sort((a, b) => a.sort - b.sort).map(o => ({...o, v:o.den < 5 ? null : o.num / o.den * 100}));
}
function mix(chart, q) {
  const m = new Map(); let t = 0;
  D.tr.forEach(r => { if (r.chart !== chart || r.quarter !== q || (S.src === 'live' ? r.region !== S.region : S.region && r.region !== S.region)) return; const o = m.get(r.label) || {label:r.label, sort:r.sort, n:0}; if (r.n == null) return; o.n += r.n; t += r.n; m.set(r.label, o); });
  return [...m.values()].sort((a, b) => a.sort - b.sort).map(o => ({...o, total:t, v:t ? o.n / t * 100 : 0}));
}
const facs = () => S.src === 'live' ? [] : D.fac.filter(f => (!S.region || f.region === S.region) && (!S.level || f.level === S.level));

/* ---------- helpers ---------- */
const tip = $('#tip');
function hover(sel, lines) {
  sel.on('pointermove', (e, d) => {
    const l = lines(d, e); if (!l) return;
    tip.replaceChildren(...l.map((t, i) => { const n = document.createElement(i ? 'div' : 'b'); n.textContent = t; return n; }));
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.transform = `translate(${Math.min(innerWidth - w - 8, e.clientX + 14)}px,${e.clientY + h + 22 > innerHeight ? e.clientY - h - 12 : e.clientY + 16}px)`; tip.style.opacity = 1;
  }).on('pointerleave', () => { tip.style.opacity = 0; });
  return sel;
}
function stage(el, label) {
  const w = el.clientWidth, h = el.clientHeight; let s = d3.select(el).select('svg');
  if (s.empty()) s = d3.select(el).append('svg').attr('role', 'img');
  s.attr('aria-label', label); return [s, w, h];
}
const layer = (s, n) => { let g = s.select('g.' + n); return g.empty() ? s.append('g').attr('class', n) : g; };
const cx = document.createElement('canvas').getContext('2d');
const wide = t => { cx.font = '12.5px ' + getComputedStyle(document.body).fontFamily; return cx.measureText(t).width; };
function lines(t, max) { const o = []; let l = ''; t.split(' ').forEach(w => { const n = l ? l + ' ' + w : w; if (l && wide(n) > max) { o.push(l); l = w; } else l = n; }); o.push(l); return o; }
function wrap(sel, max, x, dy = 15) { sel.each(function (d) { const t = d3.select(this), L = lines(d.label, max); t.selectAll('tspan').data(L).join('tspan').attr('x', x).attr('dy', (z, i) => i ? dy : -(L.length - 1) * dy / 2).text(z => z); }); }
const legend = (id, items) => { const e = $('#' + id); if (e) e.replaceChildren(...items.map(([t, c, cls]) => { const s = document.createElement('span'), i = document.createElement('i'); i.style.background = c; if (cls) i.className = cls; s.append(i, t); return s; })); };
function count(el, to, fmt) { const from = el._v ?? 0; el._v = to; if (still || from === to) { el.textContent = fmt(to); return; } d3.select(el).transition().duration(800).ease(d3.easeCubicOut).tween('n', () => { const f = d3.interpolateNumber(from, to); return t => { el.textContent = fmt(f(t)); }; }); }
const pick = r => { S.region = S.region === r ? '' : r; if (S.src === 'live' && S.region) S.level = ''; update(); };

/* ---------- charts ---------- */
function hbars(el, rows, o = {}) {
  const [s, w, h] = stage(el, (o.label || 'Bar chart') + ': ' + rows.map(d => d.label + ' ' + (d.v == null ? 'hidden' : (o.fmt || pc)(d.v))).join(', '));
  const lw = Math.min(w * (o.lw || .42), Math.max(...rows.map(d => wide(d.label))) + 14), y = d3.scaleBand(rows.map(d => d.label), [0, h]).paddingInner(.34).paddingOuter(.12);
  const max = o.max || Math.max(1, d3.max(rows, d => Math.max(d.v || 0, d.t || 0))) * 1.02, x = d3.scaleLinear([0, max], [0, Math.max(30, w - lw - 48)]), bh = Math.min(30, y.bandwidth()), t = T();
  const mid = d => y(d.label) + y.bandwidth() / 2;
  const g = layer(s, 'rows').selectAll('g.row').data(rows, d => d.label).join(en => { const a = en.append('g').attr('class', 'row').attr('transform', d => `translate(0,${mid(d)})`); a.append('rect').attr('class', 'trk'); a.append('rect').attr('class', 'bar').attr('width', 0); a.append('line').attr('class', 'tgt'); a.append('text').attr('class', 'lab'); a.append('text').attr('class', 'val strong').attr('x', lw + 6); a.append('rect').attr('class', 'hitbox').attr('fill', 'transparent'); return a; }, u => u, ex => ex.remove());
  g.transition(t).attr('transform', d => `translate(0,${mid(d)})`);
  g.select('.trk').attr('x', lw).attr('y', -bh / 2).attr('height', bh).attr('rx', 3).attr('width', o.track ? x(max) : 0).style('fill', 'var(--track)');
  g.select('.bar').attr('x', lw).attr('y', -bh / 2).attr('height', bh).attr('rx', 3).style('fill', d => o.color ? o.color(d) : 'var(--blue)').transition(t).attr('width', d => d.v == null ? 0 : Math.max(2, x(d.v)));
  g.select('.tgt').attr('y1', -bh / 2 - 3).attr('y2', bh / 2 + 3).style('stroke', 'var(--fg)').attr('stroke-width', 2).style('display', d => d.t ? null : 'none').transition(t).attr('x1', d => lw + x(d.t || 0)).attr('x2', d => lw + x(d.t || 0));
  g.select('.lab').attr('text-anchor', 'end').attr('y', 4.5).call(wrap, lw - 10, lw - 9);
  g.select('.val').attr('y', 4.5).text(d => d.v == null ? 'Under 5: hidden' : (o.fmt || pc)(d.v)).transition(t).attr('x', d => o.valEnd ? w - 40 : lw + x(d.v || 0) + 7);
  g.classed('dim', d => !!(o.active && o.active() && o.active() !== d.label)).classed('hit', !!o.click);
  hover(g.select('.hitbox').attr('y', d => -y.step() / 2).attr('width', w).attr('height', y.step()), o.tip || (d => [d.label, d.v == null ? 'Fewer than 5 women' : pc(d.v) + ' (' + nf(d.num) + ' of ' + nf(d.den) + ')'])).on('click', (e, d) => o.click && o.click(d));
}
function vcols(el, rows, o = {}) {
  const [s, w, h] = stage(el, 'Column chart: ' + rows.map(d => d.label + ' ' + pc(d.v || 0)).join(', ')), b = 38, x = d3.scaleBand(rows.map(d => d.label), [0, w]).padding(.3), y = d3.scaleLinear([0, d3.max(rows, d => d.v) * 1.12], [h - b, 4]), t = T();
  const g = layer(s, 'cols').selectAll('g.c').data(rows, d => d.label).join(en => { const a = en.append('g').attr('class', 'c'); a.append('rect').attr('class', 'bar').attr('y', h - b).attr('height', 0); a.append('text').attr('class', 'val strong').attr('y', h - b); a.append('text').attr('class', 'lab ax'); a.append('rect').attr('class', 'hb').attr('fill', 'transparent'); return a; });
  g.attr('transform', d => `translate(${x(d.label)},0)`);
  const bw = Math.min(70, x.bandwidth()), ox = (x.bandwidth() - bw) / 2;
  g.select('.bar').attr('x', ox).attr('width', bw).attr('rx', 3).style('fill', (d, i) => o.color ? o.color(d, i) : 'var(--blue)').transition(t).attr('y', d => y(d.v)).attr('height', d => h - b - y(d.v));
  g.select('.val').attr('x', x.bandwidth() / 2).attr('text-anchor', 'middle').text(d => pc(d.v)).transition(t).attr('y', d => y(d.v) - 6);
  g.select('.lab').attr('text-anchor', 'middle').attr('y', d => h - b + 17 + (lines(d.label, x.step() - 6).length - 1) * 7).call(wrap, x.step() - 6, x.bandwidth() / 2, 14);
  hover(g.select('.hb').attr('width', x.bandwidth()).attr('height', h), d => [d.label, pc(d.v) + ' (' + nf(d.num) + ' of ' + nf(d.den) + ')']);
  layer(s, 'base').selectAll('line').data([0]).join('line').attr('x2', w).attr('y1', h - b).attr('y2', h - b).style('stroke', 'var(--mut)');
}
function line(el, data, o = {}) {
  const [s, w, h] = stage(el, 'Trend: ' + data.map(d => d.q + ' ' + show(d.x)).join(', ')); if (!data.length) { s.selectAll('*').remove(); return; }
  const big = !o.spark, m = big ? {t:14, r:22, b:28, l:38} : {t:4, r:0, b:0, l:0}, pct = data[0].x.pct, tg = big ? o.target : null;
  const top = big && pct ? 100 : Math.max(d3.max(data, d => d.v), tg || 0) * 1.15, x = d3.scalePoint(QS, [m.l, w - m.r]).padding(big ? .25 : 0), y = d3.scaleLinear([0, top], [h - m.b, m.t]), t = T();
  const flat = data.map(d => ({...d, v:0})), ln = d3.line().x(d => x(d.q)).y(d => y(d.v)).curve(d3.curveMonotoneX), ar = d3.area().x(d => x(d.q)).y0(h - m.b).y1(d => y(d.v)).curve(d3.curveMonotoneX);
  if (big) {
    layer(s, 'grid').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', w - m.r).attr('y1', y).attr('y2', y).style('stroke', 'var(--grid)');
    layer(s, 'ay').selectAll('text').data(y.ticks(5)).join('text').attr('class', 'ax').attr('x', m.l - 8).attr('text-anchor', 'end').attr('y', d => y(d) + 4).text(d => pct ? d + '%' : d3.format('~s')(d));
    layer(s, 'ax').selectAll('text').data(QS).join('text').attr('text-anchor', 'middle').attr('x', x).attr('y', h - 7).attr('class', d => d === S.quarter ? 'strong' : 'ax').text(d => w < 380 ? d.replace(' ', '') : d);
    layer(s, 'now').selectAll('rect').data([S.quarter]).join('rect').attr('y', m.t).attr('height', h - m.b - m.t).attr('width', x.step() * .8).attr('rx', 4).style('fill', 'var(--hover)').transition(t).attr('x', x(S.quarter) - x.step() * .4); s.select('g.now').lower();
  }
  const one = (n, tag, f) => layer(s, n).selectAll(tag).data([data]).join(en => en.append(tag).attr('d', f(flat)), u => u);
  const prev = el._n; el._n = data.length;
  const A = one('area', 'path', ar).style('fill', 'var(--blue)').attr('fill-opacity', big ? .13 : .16), L = one('line', 'path', ln).attr('fill', 'none').style('stroke', 'var(--blue)').attr('stroke-width', big ? 3 : 2).attr('stroke-linecap', 'round');
  if (prev && prev !== data.length) { A.attr('d', ar); L.attr('d', ln); } else { A.transition(t).attr('d', ar(data)); L.transition(t).attr('d', ln(data)); }
  if (!big) return;
  const tl = layer(s, 'tl'); tl.selectAll('line').data(tg ? [tg] : []).join('line').attr('x1', m.l).attr('x2', w - m.r).style('stroke', 'var(--orange)').attr('stroke-width', 2).attr('stroke-dasharray', '6 5').transition(t).attr('y1', y).attr('y2', y);
  tl.selectAll('text').data(tg ? [tg] : []).join('text').attr('class', 'strong').attr('x', m.l + 6).transition(t).attr('y', d => y(d) + (y(d) < 32 ? 17 : -8)).text(d => 'Target ' + (pct ? d + '%' : nf(d)));
  layer(s, 'dots').selectAll('circle').data(data, d => d.q).join(en => en.append('circle').attr('cx', d => x(d.q)).attr('cy', y(0)).attr('r', 0)).style('fill', d => d.q === S.quarter ? 'var(--blue)' : 'var(--card)').style('stroke', 'var(--blue)').attr('stroke-width', 2.5).transition(t).attr('cx', d => x(d.q)).attr('cy', d => y(d.v)).attr('r', d => d.q === S.quarter ? 6.5 : 4.5);
  layer(s, 'vals').selectAll('text').data(data, d => d.q).join(en => en.append('text').attr('y', y(0))).attr('class', 'strong').attr('text-anchor', 'middle').text(d => show(d.x)).transition(t).attr('x', d => x(d.q)).attr('y', d => tg && y(d.v) - 26 < y(tg) && y(d.v) > y(tg) ? y(d.v) + 23 : y(d.v) - 13);
  hover(layer(s, 'hit').selectAll('rect').data(data).join('rect').attr('class', 'hit').attr('fill', 'transparent').attr('x', d => x(d.q) - x.step() / 2).attr('width', x.step()).attr('height', h), d => [d.q, show(d.x) + (d.x.pct ? ' (' + nf(d.x.n) + ' of ' + nf(d.x.d) + ')' : ''), 'Click to select this quarter']).on('click', (e, d) => { S.quarter = d.q; update(); });
}
function gauge(el, code) {
  const v = val(code), g = target(code), [s, w, h] = stage(el, I[code].name + ' ' + show(v) + ', target ' + g + '%'), R = Math.min(w / 2 - 14, h - 26), a = d3.scaleLinear([0, 100], [-Math.PI / 2, Math.PI / 2]), arc = d3.arc().innerRadius(R * .72).outerRadius(R).startAngle(-Math.PI / 2).cornerRadius(3), G = layer(s, 'g').attr('transform', `translate(${w / 2},${h - 18})`), x = v && v.v != null ? v.v : 0, old = el._a ?? 0; el._a = x;
  G.selectAll('path.t').data([0]).join('path').attr('class', 't').attr('d', arc({endAngle:Math.PI / 2})).style('fill', 'var(--track)');
  G.selectAll('path.v').data([x]).join('path').attr('class', 'v').style('fill', 'var(--blue)').transition(T()).attrTween('d', () => { const i = d3.interpolateNumber(old, x); return k => arc({endAngle:a(i(k))}); });
  G.selectAll('line').data([g]).join('line').style('stroke', 'var(--fg)').attr('stroke-width', 2.5).attr('x1', Math.sin(a(g)) * R * .67).attr('y1', -Math.cos(a(g)) * R * .67).attr('x2', Math.sin(a(g)) * (R + 5)).attr('y2', -Math.cos(a(g)) * (R + 5));
  const n = G.selectAll('text.n').data([0]).join('text').attr('class', 'n').attr('text-anchor', 'middle').attr('y', -4).style('font', '600 ' + Math.max(24, R * .4) + 'px var(--din)').node(); if (v && v.v != null) count(n, x, pc); else n.textContent = show(v);
  G.selectAll('text.e').data([['0%', -1], ['100%', 1]]).join('text').attr('class', 'e ax').attr('text-anchor', 'middle').attr('x', d => d[1] * R * .86).attr('y', 15).text(d => d[0]);
  hover(G.selectAll('path'), () => [I[code].name, show(v) + (v ? ' (' + nf(v.n) + ' of ' + nf(v.d) + ')' : ''), 'Target ' + g + '%']);
}
function donut(el, chart) {
  const rows = mix(chart, S.quarter).filter(d => d.n || S.src !== 'live'), hid = [...new Set(D.tr.filter(r => r.chart === chart && r.quarter === S.quarter && r.region === S.region && r.n == null).map(r => r.label))], [s, w, h] = stage(el, 'Severity: ' + rows.map(d => d.label + ' ' + d.v.toFixed(1) + '%').join(', ')), col = ['--s1','--s2','--s3','--s4','--s5'], side = w > 430, R = Math.min(side ? h / 2 - 6 : (h - 116) / 2, side ? w * .24 : w / 2 - 8), cxx = side ? R + 20 : w / 2, cy = side ? h / 2 : R + 4;
  const arc = d3.arc().innerRadius(R * .64).outerRadius(R).padAngle(.018).cornerRadius(2), pie = d3.pie().sort(null).value(d => d.n)(rows), G = layer(s, 'g').attr('transform', `translate(${cxx},${cy})`);
  hover(G.selectAll('path').data(pie, d => d.data.label).join('path').style('fill', d => `var(${col[(d.data || d).sort]})`), d => [d.data.label, nf(d.data.n) + ' women, ' + d.data.v.toFixed(1) + '%']).transition(T()).attrTween('d', function (d) { const i = d3.interpolate(this._p || {startAngle:0, endAngle:0}, d); this._p = d; return t => arc(i(t)); });
  const n = G.selectAll('text.n').data([0]).join('text').attr('class', 'n').attr('text-anchor', 'middle').attr('y', 6).style('font', '600 28px var(--din)').node(); count(n, rows[0].total, nf);
  G.selectAll('text.u').data([0]).join('text').attr('class', 'u ax').attr('text-anchor', 'middle').attr('y', 24).text(S.src === 'live' ? 'cases audited' : 'women');
  const L = layer(s, 'l').selectAll('g').data(rows, d => d.label).join(en => { const a = en.append('g'); a.append('rect'); a.append('text').attr('class', 'a'); a.append('text').attr('class', 'b strong'); return a; }), lx = side ? cxx + R + 26 : 4, ly = side ? h / 2 - 48 : 2 * R + 22, rw = side ? Math.min(w - lx - 4, 230) : w - 8;
  L.attr('transform', (d, i) => `translate(${lx},${ly + i * 20})`); layer(s, 'hid').selectAll('text').data(S.src === 'live' && hid.length ? [0] : []).join('text').attr('class', 'ax').attr('x', lx).attr('y', ly + rows.length * 20 + 4).text('Under 5, hidden: ' + hid.length + (hid.length === 1 ? ' group' : ' groups')); L.select('rect').attr('width', 10).attr('height', 10).attr('y', -9).attr('rx', 2).style('fill', d => `var(${col[(d.data || d).sort]})`); L.select('.a').attr('x', 17).text(d => d.label); L.select('.b').attr('x', rw).attr('text-anchor', 'end').text(d => d.v.toFixed(1) + '%');
}
function stacked(el, qs, keys, get, o) {
  const [s, w, h] = stage(el, o.label), x = d3.scaleBand(qs, [38, w]).padding(.26), top = o.pct ? 100 : d3.max(qs, q => d3.sum(keys, k => get(q, k))) * 1.08, y = d3.scaleLinear([0, top], [h - 26, 8]), t = T(), cells = [];
  qs.forEach(q => { let b = 0; keys.forEach((k, i) => { const v = get(q, k); cells.push({q, k, i, v, b}); b += v; }); });
  layer(s, 'grid').selectAll('line').data(y.ticks(4)).join('line').attr('x1', 34).attr('x2', w).attr('y1', y).attr('y2', y).style('stroke', 'var(--grid)');
  layer(s, 'ay').selectAll('text').data(y.ticks(4)).join('text').attr('class', 'ax').attr('text-anchor', 'end').attr('x', 30).attr('y', d => y(d) + 4).text(d => d + (o.pct ? '%' : ''));
  layer(s, 'ax').selectAll('text').data(qs).join('text').attr('class', d => d === S.quarter ? 'strong' : 'ax').attr('text-anchor', 'middle').attr('x', d => x(d) + x.bandwidth() / 2).attr('y', h - 7).text(d => w < 380 ? d.replace(' ', '') : d);
  hover(layer(s, 'c').selectAll('rect').data(cells, d => d.q + d.k).join(en => en.append('rect').attr('y', h - 26).attr('height', 0)).attr('class', 'hit').attr('x', d => x(d.q)).attr('width', x.bandwidth()).attr('rx', 2).style('fill', d => o.color(d.k, d.i)), o.tip).on('click', (e, d) => { if (o.click) o.click(d); else { S.quarter = d.q; update(); } }).classed('dim', d => o.dim ? o.dim(d) : false).transition(t).attr('y', d => y(d.b + d.v) + 1).attr('height', d => Math.max(0, y(d.b) - y(d.b + d.v) - 2));
  layer(s, 'v').selectAll('text').data(o.pct ? cells.filter(d => d.v >= 9 && x.bandwidth() > 34) : [], d => d.q + d.k).join(en => en.append('text').attr('y', h - 30)).attr('class', 'strong').style('fill', '#071529').style('pointer-events', 'none').attr('text-anchor', 'middle').attr('x', d => x(d.q) + x.bandwidth() / 2).text(d => pc(d.v)).transition(t).attr('y', d => y(d.b + d.v / 2) + 4);
}
function treemap(el, chart) {
  const rows = share(chart).filter(d => d.v).sort((a, b) => b.v - a.v), [s, w, h] = stage(el, 'Methods chosen: ' + rows.map(d => d.label + ' ' + pc(d.v)).join(', ')), root = d3.treemap().size([w, h]).paddingInner(3)(d3.hierarchy({children:rows}).sum(d => d.v)), t = T(), cs = ['#0c4a8c','#0b62b5','#1a7fe0','#7fbcff','#a9d3ff','#cfe6ff'];
  const g = layer(s, 't').selectAll('g').data(root.leaves(), d => d.data.label).join(en => { const a = en.append('g').attr('transform', `translate(${w / 2},${h / 2})`).attr('opacity', 0); a.append('rect'); a.append('text').attr('class', 'a'); a.append('text').attr('class', 'b'); return a; });
  g.transition(t).attr('transform', d => `translate(${d.x0},${d.y0})`).attr('opacity', 1); g.select('rect').attr('rx', 3).style('fill', (d, i) => cs[i]).transition(t).attr('width', d => d.x1 - d.x0).attr('height', d => d.y1 - d.y0);
  const ok = d => d.x1 - d.x0 > wide(d.data.label) + 14 && d.y1 - d.y0 > 44, ink = (d, i) => i < 3 ? '#fff' : '#0b1c38';
  g.select('.a').attr('x', 9).attr('y', 20).style('fill', ink).text(d => ok(d) ? d.data.label : d.x1 - d.x0 > wide(d.data.label) + 50 && d.y1 - d.y0 > 24 ? d.data.label + '  ' + pc(d.data.v) : ''); g.select('.b').attr('x', 9).attr('y', 42).style('font', '600 21px var(--din)').style('fill', ink).text(d => ok(d) ? pc(d.data.v) : '');
  hover(g, d => [d.data.label, pc(d.data.v) + ' of women who took a method']);
}
function signal(el) {
  const a = share('signal_done'), b = share('signal_ready'), rows = a.map(d => ({label:d.label, a:d.v, b:(b.find(z => z.label === d.label) || d).v})), [s, w, h] = stage(el, 'Done and ready: ' + rows.map(d => `${d.label} ${pc(d.a)} and ${pc(d.b)}`).join(', ')), lw = Math.min(w * .4, 178), y = d3.scaleBand(rows.map(d => d.label), [0, h - 24]), x = d3.scaleLinear([0, 100], [lw + 8, w - 14]), t = T();
  layer(s, 'grid').selectAll('line').data([0, 25, 50, 75, 100]).join('line').attr('x1', x).attr('x2', x).attr('y2', h - 24).style('stroke', 'var(--grid)');
  layer(s, 'ax').selectAll('text').data([0, 25, 50, 75, 100]).join('text').attr('class', 'ax').attr('text-anchor', 'middle').attr('x', x).attr('y', h - 6).text(d => d + '%');
  const g = layer(s, 'r').selectAll('g').data(rows, d => d.label).join(en => { const k = en.append('g'); k.append('text'); k.append('line').attr('x1', x(0)).attr('x2', x(0)); k.append('circle').attr('class', 'a').attr('cx', x(0)); k.append('circle').attr('class', 'b').attr('cx', x(0)); k.append('rect').attr('fill', 'transparent'); return k; }).attr('transform', d => `translate(0,${y(d.label) + y.bandwidth() / 2})`);
  g.select('text').attr('text-anchor', 'end').attr('y', 4).call(wrap, lw - 8, lw - 4); g.select('line').style('stroke', 'var(--s2)').attr('stroke-width', 6).transition(t).attr('x1', d => x(d.b)).attr('x2', d => x(d.a));
  g.select('.a').attr('r', 7).style('fill', 'var(--orange)').style('stroke', 'var(--card)').attr('stroke-width', 2).transition(t).attr('cx', d => x(d.a)); g.select('.b').attr('r', 7).style('fill', 'var(--blue)').style('stroke', 'var(--card)').attr('stroke-width', 2).transition(t).attr('cx', d => x(d.b));
  hover(g.select('rect').attr('y', -y.bandwidth() / 2).attr('width', w).attr('height', y.bandwidth()), d => [d.label, 'Done in 6 months: ' + pc(d.a), 'Ready today: ' + pc(d.b), 'Gap: ' + Math.round(d.a - d.b) + ' points']);
}
D.map.forEach(r => { r.g = JSON.parse(r.rings); });
function map(el) {
  const f = facs(), [s, w, h] = stage(el, `Map: ${f.filter(d => d.ready).length} of ${f.length} sample facilities ready`), B = {x0:29.5, x1:35.05, y0:-1.5, y1:4.25}, k0 = Math.min(w / (B.x1 - B.x0), h / (B.y1 - B.y0)), ox = (w - k0 * (B.x1 - B.x0)) / 2, oy = (h - k0 * (B.y1 - B.y0)) / 2, X = v => ox + (v - B.x0) * k0, Y = v => oy + (B.y1 - v) * k0;
  const path = r => r.g.map(a => 'M' + a.map(c => X(c[0]).toFixed(1) + ',' + Y(c[1]).toFixed(1)).join('L') + 'Z').join(''), rv = Object.fromEntries(RG.map(r => [r, val('R1', {region:r})])), col = r => { const v = rv[r] && rv[r].v; return v == null ? 'var(--land)' : `color-mix(in oklab, var(--s2) ${Math.max(0, Math.min(100, (v - 10) * 2))}%, var(--land))`; };
  s.style('overflow', 'hidden'); const G = layer(s, 'z'); let k = 1, tx = 0, ty = 0;
  if (S.region) { const p = D.map.filter(r => r.level === 'region' && r.name === S.region).flatMap(r => r.g.flat()), a = d3.extent(p, c => X(c[0])), b = d3.extent(p, c => Y(c[1])); k = Math.min(2.6, .94 * Math.min(w / (a[1] - a[0]), h / (b[1] - b[0]))); tx = w / 2 - k * (a[0] + a[1]) / 2; ty = h / 2 - k * (b[0] + b[1]) / 2; }
  hover(layer(G, 'd').selectAll('path').data(D.map.filter(r => r.level === 'district')).join('path').attr('class', 'hit').attr('d', path).style('fill', d => col(d.region)).style('stroke', 'var(--card)').attr('stroke-width', .8).attr('vector-effect', 'non-scaling-stroke').style('transition', 'opacity .5s,fill .5s').style('opacity', d => S.region && d.region !== S.region ? .3 : 1), d => [d.name + ' district', d.region + ' region: ' + show(rv[d.region]) + ' of facilities ready', S.region === d.region ? 'Click to clear the filter' : 'Click to filter by ' + d.region]).on('click', (e, d) => pick(d.region));
  layer(G, 'rg').selectAll('path').data(D.map.filter(r => r.level === 'region')).join('path').attr('d', path).attr('fill', 'none').style('stroke', 'var(--mut)').attr('stroke-width', 1.3).attr('vector-effect', 'non-scaling-stroke').style('pointer-events', 'none');
  const dots = layer(G, 'p').selectAll('circle').data(f, d => d.code).join(en => en.append('circle').attr('r', 0), u => u, ex => ex.transition().duration(300).attr('r', 0).remove()).attr('cx', d => X(d.lon)).attr('cy', d => Y(d.lat)).style('fill', d => d.ready ? 'var(--blue)' : 'var(--card)').style('stroke', d => d.ready ? 'var(--card)' : 'var(--orange)').attr('stroke-width', 1.8).attr('vector-effect', 'non-scaling-stroke');
  hover(dots, d => [d.code + ', ' + d.district, d.level + ': ' + d.ready_word, 'Missing: ' + d.missing]);
  G.transition().duration(still || !el._m ? 0 : 750).attr('transform', `translate(${tx},${ty}) scale(${k})`); el._m = 1; dots.transition().duration(still ? 0 : 500).delay((d, i) => still ? 0 : Math.min(i * 5, 500)).attr('r', 4.8 / k);
  if (S.src === 'live') { legend('map-leg', [['Darker region: more ready', 'var(--s2)'], ['Pale: fewer than 5 facilities so far', 'var(--land)']]); return; }
  legend('map-leg', [['Ready: ' + f.filter(d => d.ready).length, 'var(--blue)', 'o'], ['Not ready: ' + f.filter(d => !d.ready).length, 'var(--card);', 'o'], ['Darker region: more ready', 'var(--s2)']]); const o = $$('#map-leg i')[1]; o.style.boxShadow = 'inset 0 0 0 2px var(--orange)';
}
function days(el) {
  const m = d3.rollup(D.fw.filter(r => !S.region || r.region === S.region), v => d3.sum(v, r => r.completed), r => r.day), rows = [...m].map(([d, v]) => ({d, v})).sort((a, b) => d3.ascending(a.d, b.d)), avg = d3.mean(rows, d => d.v), [s, w, h] = stage(el, 'Records completed each day, average ' + nf(avg)), x = d3.scaleBand(rows.map(d => d.d), [38, w]).padding(.22), y = d3.scaleLinear([0, d3.max(rows, d => d.v)], [h - 26, 16]).nice(), t = T();
  layer(s, 'grid').selectAll('line').data(y.ticks(4)).join('line').attr('x1', 36).attr('x2', w).attr('y1', y).attr('y2', y).style('stroke', 'var(--grid)'); layer(s, 'ay').selectAll('text').data(y.ticks(4)).join('text').attr('class', 'ax').attr('text-anchor', 'end').attr('x', 31).attr('y', d => y(d) + 4).text(d => d);
  layer(s, 'b').selectAll('rect').data(rows, d => d.d).join(en => en.append('rect').attr('y', h - 26).attr('height', 0)).attr('x', d => x(d.d)).attr('width', x.bandwidth()).attr('rx', 2).style('fill', 'var(--blue)').transition(t).delay((d, i) => still ? 0 : i * 12).attr('y', d => y(d.v)).attr('height', d => h - 26 - y(d.v));
  layer(s, 'av').selectAll('line').data([avg]).join('line').attr('x1', 38).attr('x2', w).style('stroke', 'var(--orange)').attr('stroke-width', 2).attr('stroke-dasharray', '6 5').transition(t).attr('y1', y).attr('y2', y); layer(s, 'at').selectAll('text').data([avg]).join('text').attr('class', 'strong').attr('text-anchor', 'end').attr('x', w).attr('y', 11).text('Dashed line: average ' + nf(avg) + ' a day');
  layer(s, 'ax').selectAll('text').data(typeof rows[0].d === 'number' ? [1, 5, 10, 15, 20, 25, 30] : rows.filter((d, i) => i === 0 || i === rows.length - 1 || i % Math.ceil(rows.length / 6) === 0 && i < rows.length - 2).map(d => d.d)).join('text').attr('class', 'ax').attr('text-anchor', 'middle').attr('x', d => x(d) + x.bandwidth() / 2).attr('y', h - 7).text(d => d === 1 ? 'Day 1' : typeof d === 'string' ? nice(d) : d);
  hover(layer(s, 'h').selectAll('rect').data(rows).join('rect').attr('fill', 'transparent').attr('x', d => x(d.d)).attr('width', x.step()).attr('height', h), d => [typeof d.d === 'string' ? nice(d.d) : 'Day ' + d.d, nf(d.v) + ' completed records']);
}
const tools = () => D.tg.map(t => { const r = D.fw.filter(z => z.tool === t.tool && (!S.region || z.region === S.region)), k = a => d3.sum(r, z => z[a]), target = S.region ? t.target / 4 : t.target, c = k('completed'); return {label:NAMES[t.tool], test:S.src === 'live' && LIVE ? LIVE.tools.find(z => z.tool === t.tool).test : 0, all:k('all'), completed:c, target, v:c / target * 100, dup:k('dup'), nogps:k('nogps'), fast:k('fast')}; });

const shades = ['var(--s2)','var(--s3)','var(--s4)','var(--s5)'];
const VIZ = {
  spark: (el, d) => line(el, series(d.code), {spark:true}),
  trend: el => { $('#trend-title').textContent = I[S.code].name; line(el, series(S.code), {target:target(S.code)}); },
  region: el => { $('#region-title').textContent = SHORT[S.code] + ', by region'; hbars(el, RG.map(r => { const x = val(S.code, {region:r}); return {label:r, v:x && x.v, num:x ? x.n : 0, den:x ? x.d : 0, t:target(S.code)}; }), {max:100, track:true, active:() => S.region, click:d => pick(d.label), label:SHORT[S.code]}); },
  targets: el => hbars(el, TEN.map(c => { const x = val(c); return {label:SHORT[c], code:c, v:x && x.v, num:x ? x.n : 0, den:x ? x.d : 0, t:target(c)}; }).filter(d => d.v != null), {max:100, track:true, valEnd:true, color:d => d.code === S.code ? 'var(--blue)' : 'var(--s3)', click:d => { S.code = d.code; update(); }, tip:d => [I[d.code].name, pc(d.v) + ' now, target ' + d.t + '%', 'Click to show its trend']}),
  donut: (el, d) => donut(el, d.src), map, signal, days, gauge: (el, d) => gauge(el, d.code), treemap: (el, d) => treemap(el, d.src),
  columns: (el, d) => vcols(el, share(d.src), d.src === 'delay' ? {color:(r, i) => i < 3 ? 'var(--blue)' : 'var(--orange)'} : {}),
  bars: (el, d) => { const r = share(d.src); if (d.sort) r.sort((a, b) => (b.v - a.v) * d.sort); hbars(el, r, {color:() => `var(--${d.color || 'blue'})`, max:d.src === 'missed' ? 60 : d.src === 'stock' ? 50 : 100, lw:d.src === 'missed' && el.clientWidth > 700 ? .5 : .44, label:d.src}); },
  chain: el => hbars(el, [['T3','Pass at the end of the course'],['T5','Practise within 90 days'],['T4','Still competent at 6 months']].filter(([c]) => S.src !== 'live' || has({dataset:{viz:'gauge', code:c}})).map(([c, l]) => { const x = val(c); return {label:l, v:x ? x.v : 0, num:x ? x.n : 0, den:x ? x.d : 0, t:target(c)}; }), {max:100, track:true, valEnd:true, tip:d => d.den ? [d.label, pc(d.v) + ' (' + d.num + ' of ' + d.den + ')', 'Target ' + d.t + '%'] : [d.label, 'Not measured yet in this quarter']}),
  certq: el => { legend('cert-leg', RG.map((r, i) => [r, shades[i]])); stacked(el, QS, RG, (q, r) => { const x = val('T1', {quarter:q, region:r, only:true}); return x ? x.n : 0; }, {label:'Newly certified providers by quarter and region', color:(k, i) => shades[i], tip:d => [d.k + ', ' + d.q, nf(d.v) + ' certified', 'Click to filter by region'], click:d => pick(d.k), dim:d => !!S.region && d.k !== S.region}); },
  stack: (el, d) => { const L = ['MVA or EVA','Misoprostol','Sharp curettage'], c = ['var(--blue)','var(--teal)','var(--orange)'], M = Object.fromEntries(QS.map(q => [q, mix(d.src, q)])); legend('method-leg', L.map((l, i) => [l, c[i]])); stacked(el, QS, L, (q, k) => (M[q].find(z => z.label === k) || {v:0}).v, {pct:true, label:'Method mix by quarter', color:(k, i) => c[i], tip:z => [z.k + ', ' + z.q, z.v.toFixed(1) + '% of evacuations']}); },
  tools: el => hbars(el, tools(), {max:100, track:true, valEnd:true, label:'Progress by tool', tip:d => [d.label, nf(d.completed) + ' of ' + nf(d.target) + ' planned', nf(d.all) + ' submissions in all']}),
  published: el => hbars(el, D.pub.map(d => ({...d, label:d.place, v:d.pct})).sort((a, b) => b.v - a.v), {max:75, lw:.46, color:d => d.uganda ? 'var(--blue)' : 'var(--mut)', fmt:v => +v.toFixed(1) + '%', tip:d => [d.place, d.shown + ' of facilities with every basic PAC function', d.study, 'Click to open the paper'], click:d => window.open(d.link, '_blank', 'noopener')})
};

/* ---------- tables ---------- */
const esc = v => String(v).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const bar = (v, of = 100) => v == null ? '—' : `<div class="db"><span>${Math.round(v)}%</span><i style="--p:${Math.min(100, v / of * 100)}%"></i></div>`;
const flag = (ok, t) => `<span class="st ${ok ? 'y' : 'x'}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ok ? 'M3 8.500l3.500 3.500L13 4.500' : 'M4 4l8 8M12 4l-8 8'}"/></svg>${esc(t)}</span>`;
function table(id, cols, rows) {
  const so = S.sort[id]; if (so) rows = [...rows].sort((a, b) => d3.ascending(a[so[0]], b[so[0]]) * so[1] || (id === 'fac' ? a.standard - b.standard : 0));
  $('#' + id).innerHTML = '<thead><tr>' + cols.map(([k, t, , r]) => `<th class="${r ? 'r' : ''}" ${so && so[0] === k ? `aria-sort="${so[1] > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-k="${k}">${t}</button></th>`).join('') + '</tr></thead><tbody>' + (rows.map(d => '<tr>' + cols.map(([k, , f, r]) => `<td class="${r ? 'r' : ''}">${f ? f(d[k], d) : esc(d[k] ?? '—')}</td>`).join('') + '</tr>').join('') || `<tr><td colspan="${cols.length}">Nothing matches. Clear the search or a filter.</td></tr>`) + '</tbody>';
}
document.addEventListener('click', e => { const b = e.target.closest('th button'); if (!b) return; const id = b.closest('table').id, k = b.dataset.k, c = S.sort[id]; S.sort[id] = [k, c && c[0] === k ? -c[1] : 1]; TABLES(); });
function TABLES() {
  if (S.page === 'facilities') {
    const q = $('#fac-q').value.trim().toLowerCase();
    if (S.src === 'live') { $('#fac').innerHTML = '<tbody><tr><td>Single facilities are not shown on this public page. Study staff can see them in KoboToolbox.</td></tr></tbody>'; } else table('fac', [['code','Facility'],['district','District'],['level','Level'],['ready','Basic PAC today',(v, d) => flag(v, d.ready_word)],['missing','Missing functions'],['kits','MVA kits',null,1],['stockout_days','Stock-out days',null,1],['standard','Audit score',v => bar(v)],['accurate','Data',v => flag(v === 'Yes', v === 'Yes' ? 'Accurate' : 'Not accurate')]], facs().filter(d => !q || (d.code + ' ' + d.district).toLowerCase().includes(q)));
    if (S.src === 'live') $('#heat').innerHTML = [['Region', RG.map(r => [r, val('R1', {region:r, level:''})])], ['Level', LV.map(l => [l, val('R1', {region:'', level:l})])]].map(([h, a]) => `<tbody>${a.map(([n, x]) => `<tr><th>${n}</th><td style="height:34px;background:color-mix(in oklab,var(--s3) ${x && x.v != null ? Math.min(100, x.v * 1.35) : 0}%,var(--card))">${show(x)}</td></tr>`).join('')}</tbody>`).join('');
    else $('#heat').innerHTML = '<thead><tr><th></th>' + LV.map(l => `<th>${l}</th>`).join('') + '</tr></thead><tbody>' + RG.map(r => `<tr class="${S.region && S.region !== r ? 'dim' : ''}"><th>${r}</th>` + LV.map(l => { const x = val('R1', {region:r, level:l}), v = x && x.v; return `<td class="${S.level && S.level !== l ? 'dim' : ''}" title="${r}, ${l}: ${x ? x.n + ' of ' + x.d : 'no data'}" style="background:color-mix(in oklab,var(--s3) ${v == null ? 0 : Math.min(100, v * 1.35)}%,var(--card))">${show(x)}</td>`; }).join('') + '</tr>').join('') + '</tbody>';
  }
  if (S.page === 'fieldwork') table('dq', [['label','Tool'],['all',S.src === 'live' ? 'Real records' : 'All submissions',nf,1], ...(S.src === 'live' ? [['test','Test records',nf,1]] : []),['completed','Completed',nf,1],['target','Target',nf,1],['v','Progress',v => bar(v)],['dup','Same record ID',null,1],['nogps','No location',null,1],['fast','Too fast',null,1]], tools());
  if (S.page === 'indicators') {
    const q = $('#ind-q').value.trim().toLowerCase(), gs = [...new Set(D.ind.map(d => d.group))];
    $('#ind-g').innerHTML = ['', ...gs].map(g => `<button type="button" data-g="${esc(g)}" aria-pressed="${S.group === g}">${g ? esc(g) : 'All'}</button>`).join('');
    table('ind', [['code','Code'],['name','Indicator'],['now',S.src === 'live' ? 'Result (live)' : 'Result (sample)',(v, d) => d.x && d.x.pct && d.x.v != null ? bar(d.x.v) : show(d.x)],['target','Year 5 target'],['baseline','Known baseline'],['tool','Data from'],['often','How often'],['origin','Origin']], D.ind.filter(d => (!S.group || d.group === S.group) && (!q || (d.code + ' ' + d.name).toLowerCase().includes(q))).map(d => { const x = val(d.code); return {...d, x, now:x && x.v}; }));
  }
}
const ACT = {R1:'Check which function is missing and send supplies or a trained provider.', R2:'Send replacement kits and test the vacuum of every kit.', T3:'Add practice sessions before the next course.', T4:'Raise mentor visits to monthly.', T5:'Ask what stops first cases: kits, cadre rules or confidence.', Q2:'Run a case note audit and feedback this month.', Q7:'Move methods into the treatment room.', C1:'Meet VHTs and leaders on danger signs and transport.', D2:'Recount registers with two people before reports go.'};
function actions() {
  const o = []; Object.keys(ACT).forEach(c => { const n = val(c, {region:''}); if (!n || n.v == null) return; RG.filter(r => !S.region || r === S.region).forEach(r => { const x = val(c, {region:r}); if (x && x.v != null) o.push({c, r, v:x.v, n:n.v, g:n.v - x.v}); }); });
  const seen = {}, top = o.sort((a, b) => b.g - a.g).filter(d => d.g >= 1 && !seen[d.c] && (seen[d.c] = 1)).slice(0, 5);
  $('#acts').innerHTML = top.map((d, i) => `<li style="--i:${i}"><div class="g">−${Math.round(d.g)}<small>points</small></div><div><b>${d.r}: ${SHORT[d.c].toLowerCase().replace('mva', 'MVA')}</b><p>${pc(d.v)} against ${pc(d.n)} nationally. ${ACT[d.c]}</p></div></li>`).join('') || `<li style="grid-template-columns:1fr">${S.src === 'live' ? 'Regions can be compared once each has at least 5 records.' : 'No indicator here is below the national result.'}</li>`;
}

/* ---------- live data ---------- */
function has(el) {
  const d = el.dataset, v = c => { const x = val(c); return !!x && x.v != null; };
  switch (d.viz) {
    case 'spark': return series(d.code).length > 0;
    case 'trend': return series(S.code).length > 0;
    case 'region': return RG.some(r => { const x = val(S.code, {region:r}); return x && x.v != null; });
    case 'targets': return TEN.some(v);
    case 'chain': return ['T3','T5','T4'].some(v);
    case 'gauge': return v(d.code);
    case 'donut': return mix(d.src, S.quarter).some(x => x.n);
    case 'stack': return QS.some(q => mix(d.src, q).some(x => x.n));
    case 'certq': return QS.some(q => val('T1', {quarter:q, region:'', only:true}));
    case 'signal': return share('signal_done').length > 0;
    case 'bars': case 'columns': case 'treemap': return share(d.src).some(x => x.v != null);
    case 'days': return D.fw.some(r => r.completed && (!S.region || r.region === S.region));
    default: return true;
  }
}
const NEVER = {T5:'Needs the training register', Q1:'Comes from HMIS'};
function paint(el) {
  let m = $('.empty', el);
  if (S.src !== 'live' || has(el)) { if (m) m.remove(); VIZ[el.dataset.viz](el, el.dataset); return; }
  $$('svg', el).forEach(s => s.remove()); ['_n','_a','_m'].forEach(k => delete el[k]);
  const leg = el.previousElementSibling; if (leg && leg.id && leg.classList.contains('leg')) leg.replaceChildren();
  if (el.dataset.viz === 'trend') $('#trend-title').textContent = I[S.code].name;
  if (el.dataset.viz === 'region') $('#region-title').textContent = SHORT[S.code] + ', by region';
  if (el.dataset.viz === 'spark') return;
  if (!m) { m = document.createElement('p'); m.className = 'empty'; el.append(m); }
  m.textContent = !LIVE ? (liveErr ? 'The live data could not be reached. It will try again in a minute.' : 'Loading live data…') : 'No live data yet. This fills in once at least 5 completed records are in.';
}
function status() {
  const live = S.src === 'live', t = LIVE && LIVE.tools, sum = k => d3.sum(t || [], d => d[k]), at = LIVE && new Date(LIVE.updated), old = LIVE && Date.now() - at > 45 * 60000;
  const time = at ? d3.timeFormat(Date.now() - at > 864e5 ? '%-d %b, %H:%M' : '%H:%M')(at) : '';
  const c = $('#conn'); c.className = 'conn ' + (LIVE ? old ? 'late' : 'on' : 'off');
  c.lastElementChild.textContent = LIVE ? `Kobo ${old ? 'last read' : 'live'} ${time} · ${nf(sum('counted'))} counted, ${nf(sum('test'))} test` : liveErr ? 'Kobo link not running yet' : 'Connecting to Kobo…';
  $('#banner').className = live ? 'sample live' : 'sample';
  $('#banner').innerHTML = live ? `<b>Live data from KoboToolbox.</b> ${LIVE ? `Read at ${time}, and again every few minutes. ${nf(sum('counted'))} completed real records are counted. ${sum('test') === 1 ? '1 test record is' : nf(sum('test')) + ' test records are'} left out. Results are provisional, and groups under 5 are hidden.` : liveErr ? 'The link to Kobo is not running yet.' : 'Loading…'}` : '<b>Sample data.</b> No PAC data have been collected yet. Every result is made up, except the published studies on the Facilities page. Do not quote these figures.';
  if (!live && LIVE && sum('counted')) $('#banner').innerHTML = '<b>Sample data.</b> Every result in this view is made up, except the published studies on the Facilities page. Choose “Live from Kobo” for real records.';
}
function source() {
  const live = S.src === 'live';
  D.bd = live ? (LIVE ? LIVE.bd : []) : SAMPLE.bd; D.tr = live ? (LIVE ? LIVE.tr : []) : SAMPLE.tr; D.fw = live ? (LIVE ? LIVE.fw : []) : SAMPLE.fw;
  const now = new Date(), cal = now.getFullYear() + ' Q' + (Math.floor(now.getMonth() / 3) + 1);
  QS = live ? [...new Set([...(LIVE ? LIVE.quarters : []), cal])].sort().slice(-6) : SQ;
  if (!QS.includes(S.quarter)) S.quarter = QS[QS.length - 1];
  $('[data-seg=quarter]').innerHTML = QS.map(q => `<button type="button" data-v="${q}">${q}</button>`).join('');
}
async function poll() {
  try { const r = await fetch(liveURL(), {cache:'no-store'}); if (!r.ok) throw 0; const j = await r.json(), fresh = !LIVE || j.updated !== LIVE.updated; LIVE = j; liveErr = false; if (S.src === 'live' && fresh) { source(); update(); } else status(); }
  catch (e) { const first = !liveErr; liveErr = true; if (S.src === 'live' && !LIVE && first) update(); else status(); }
}
/* ---------- update ---------- */
let last = '';
function update() {
  const pg = $('#' + S.page), live = S.src === 'live'; tip.style.opacity = 0;
  status();
  $$('[data-seg]').forEach(g => $$('button', g).forEach(b => b.setAttribute('aria-pressed', S[g.dataset.seg] === b.dataset.v)));
  $('#ctx').textContent = [S.region ? S.region + ' region' : 'Uganda, all regions', S.level || 'all levels of care', S.quarter].join(' · ');
  const late = S.quarter !== QS[QS.length - 1];
  $$('[data-note]').forEach(n => { const k = n.dataset.note, t = []; if (S.level && (k === 'breakdown' || k === 'level')) t.push('level of care'); if (late && (k === 'breakdown' || k === 'facility')) t.push('quarter'); n.hidden = !t.length; n.textContent = 'Not changed by the ' + t.join(' or ') + ' filter'; });
  $$('[data-kpi]', pg).forEach(k => {
    const c = k.dataset.kpi, x = val(c), qi = QS.indexOf(S.quarter), p = qi ? val(c, {quarter:QS[qi - 1]}) : null, g = target(c), n = $('.n', k);
    n.classList.remove('none'); if (x && x.v != null) count(n, x.v, v => x.pct ? pc(v) : nf(v)); else { n.textContent = S.src === 'live' ? NEVER[c] || 'No data yet' : x ? 'Under 5' : 'Not yet'; n.classList.add('none'); n._v = 0; }
    $('.g', k).textContent = c === 'Q1' ? 'Goal ' + nf(g) : g ? 'Target ' + (I[c].target_pct ? g + '%' : nf(g)) : '';
    const d = $('.d', k); d.textContent = ''; d.className = 'd';
    if (x && p && x.v != null && p.v != null) { const z = Math.round(x.v) - Math.round(p.v); d.textContent = z ? (z > 0 ? '▲ ' : '▼ ') + nf(Math.abs(z)) + (x.pct ? ' pts' : '') : 'No change'; d.classList.add(z > 0 ? 'up' : z < 0 ? 'dn' : 'eq'); d.title = 'Change from ' + QS[qi - 1]; }
    if (k.classList.contains('pick')) k.setAttribute('aria-pressed', S.code === c);
  });
  if (S.page === 'overview') actions();
  if (S.page === 'fieldwork') { const t = tools(), c = d3.sum(t, d => d.completed), g = d3.sum(t, d => d.target), day = d3.greatest(D.fw, d => d.day)?.day, z = {completed:[c, nf, 'of ' + nf(g) + ' planned'], pct:[c / g * 100, pc, nf(g - c) + ' still to collect'], today:[d3.sum(D.fw.filter(r => day != null && r.day === day && (!S.region || r.region === S.region)), r => r.completed), nf, day == null ? 'No records yet' : typeof day === 'string' ? nice(day) : 'Day ' + day + ' of fieldwork'], flags:[d3.sum(t, d => d.dup + d.nogps + d.fast), nf, 'Same ID, no location or too fast']}; $$('[data-fw]').forEach(k => { const [v, f, s] = z[k.dataset.fw]; count($('.n', k), v, f); $('.g', k).textContent = s; }); }
  TABLES();
  const V = $$('[data-viz]', pg).filter(el => el.clientWidth), size = el => el.clientWidth + 'x' + el.clientHeight;
  // Legends and headings can change a card's height, so redraw any visual whose box moved.
  let todo = V.map(el => [el, '']);
  for (let i = 0; i < 3 && todo.length; i++) { todo = todo.map(([el]) => { const z = size(el); paint(el); return [el, z]; }); todo = V.filter(el => { const d = todo.find(t => t[0] === el); if (d) el._z = d[1]; return el._z !== size(el); }).map(el => [el]); }
  last = innerWidth;
}
function go(p, push) {
  if (!$('#' + p + '.page')) p = 'overview'; unfocus(); S.page = p; $$('.page').forEach(s => { s.hidden = s.id !== p; });
  $$('.nav button').forEach(b => { const on = b.dataset.page === p; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
  $$('#' + p + ' [data-viz]').forEach(el => { el.replaceChildren(); ['_n','_a','_m'].forEach(k => delete el[k]); }); $$('#' + p + ' .n').forEach(n => { n._v = 0; });
  if (push) { history.replaceState(null, '', '#' + p); scrollTo({top:0}); } update();
}

/* ---------- controls ---------- */
$$('.nav button').forEach(b => { b.onclick = () => go(b.dataset.page, true); b.onkeydown = e => { const k = {ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1}[e.key]; if (!k) return; e.preventDefault(); const a = $$('.nav button'), n = a[(a.indexOf(b) + k + a.length) % a.length]; n.focus(); go(n.dataset.page, true); }; });
$$('[data-seg]').forEach(g => { g.onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = g.dataset.seg; stop(); S[k] = b.dataset.v;
  if (k === 'src') { const u = new URL(location); S.src === 'live' ? u.searchParams.set('data', 'live') : u.searchParams.delete('data'); history.replaceState(null, '', u); source(); S.quarter = QS[QS.length - 1]; go(S.page); return; }
  if (S.src === 'live') { if (k === 'region' && S.region) S.level = ''; if (k === 'level' && S.level) S.region = ''; }
  update(); }; });
$$('.kpi.pick').forEach(k => { const f = () => { S.code = k.dataset.kpi; update(); }; k.onclick = f; k.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }; });
$('#fac-q').oninput = $('#ind-q').oninput = TABLES;
$('#ind-g').onclick = e => { const b = e.target.closest('button'); if (b) { S.group = b.dataset.g; TABLES(); } };
$('#reset').onclick = () => { stop(); Object.assign(S, {region:'', level:'', quarter:QS[QS.length - 1], code:'R1', group:''}); $('#fac-q').value = $('#ind-q').value = ''; update(); };
$('#theme').onclick = () => { const r = document.documentElement, t = r.dataset.theme === 'dark' ? 'light' : 'dark'; r.dataset.theme = t; try { localStorage.setItem('pac-theme', t); } catch (e) {} };
$('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
let timer = null; const P = $('#play'), icon = {play:'M7 4.5v15l12-7.5z', stop:'M7 5v14M17 5v14'};
function stop() { if (timer) clearInterval(timer); timer = null; $('span', P).textContent = 'Play'; $('path', P).setAttribute('d', icon.play); }
P.onclick = () => { if (timer) return stop(); let i = 0; const step = () => { S.quarter = QS[i++]; update(); if (i >= QS.length) stop(); }; timer = setInterval(step, 1500); $('span', P).textContent = 'Pause'; $('path', P).setAttribute('d', icon.stop); step(); };
let veil = null, back = null;
function unfocus() { if (!veil) return; veil.remove(); veil = null; const c = $('.focus'); c.classList.remove('focus'); $('.exp', c).title = 'Focus mode'; if (back) back.focus({preventScroll:true}); }
$$('.exp').forEach(b => { b.onclick = () => { if (veil) { unfocus(); update(); return; } back = b; veil = document.createElement('div'); veil.className = 'veil'; veil.onclick = () => { unfocus(); update(); }; $('#' + S.page).append(veil); b.closest('.card').classList.add('focus'); b.title = 'Close focus mode'; update(); }; });
addEventListener('keydown', e => { if (e.key === 'Escape' && veil) { unfocus(); update(); } });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (innerWidth !== last) update(); }, 120); });
addEventListener('hashchange', () => go(location.hash.slice(1)));
source(); go(location.hash.slice(1) || 'overview'); poll(); setInterval(poll, 120000);
})();
