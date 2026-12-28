// Small data layer: loads the files in data/, works out derived tables, and redraws on filter or size changes.
(() => {
  const files = {quarterly:'quarterly', facilities_list:'facilities', breakdowns:'breakdowns', trends:'trends', fieldwork_days:'fieldwork', tool_targets:'targets', indicators:'indicators', published:'published', uganda_map:'map'};
  const store = {}, calcs = {}, draws = [];
  let params = {region:'', level:''}, cache = {}, queued = false;
  const dash = window.dash = {
    colors: ['var(--c1)','var(--c2)','var(--c3)'],
    params: () => params,
    setParams(o) { params = {...params, ...o}; cache = {}; redraw(); },
    setLink(id) { history.replaceState(null, '', '#' + id); redraw(); },
    calc(id, o) { calcs[id] = o; },
    data(id) {
      if (store[id]) return store[id];
      if (cache[id]) return cache[id];
      const c = calcs[id];
      if (!c) return {status:'loading', data:[]};
      const g = c.inputs.map(dash.data), bad = g.find(x => x.status !== 'ok');
      return cache[id] = bad ? {status:bad.status, data:[]} : {status:'ok', data:c.fn(...g.map(x => x.data))};
    },
    draw(name, fn) { draws.push([name, fn]); redraw(); }
  };
  function redraw() {
    if (queued) return; queued = true;
    requestAnimationFrame(() => { queued = false; draws.forEach(([n, fn]) => document.querySelectorAll('[data-draw="' + n + '"]').forEach(el => { if (!el.closest('[hidden]')) fn(el); })); });
  }
  Object.entries(files).forEach(([id, f]) => fetch('data/' + f + '.json').then(r => { if (!r.ok) throw r.status; return r.json(); })
    .then(j => { store[id] = {status:'ok', data:j.rows}; }).catch(() => { store[id] = {status:'error', data:[]}; }).then(() => { cache = {}; redraw(); }));
  addEventListener('resize', redraw);
  addEventListener('beforeprint', () => { document.querySelectorAll('.pac section').forEach(s => { s.hidden = false; }); draws.forEach(([n, fn]) => document.querySelectorAll('[data-draw="' + n + '"]').forEach(fn)); });
  addEventListener('afterprint', () => { const t = document.querySelector('.pac .tab[aria-selected=true]'); if (t) t.click(); });
})();
