/* Family Office Portfolio: the calculations. Fictional family, fictional managers, values in $m. */
(function (root) {
  'use strict';
  var PM = root.PM, FAM = PM.family = {};

  /* one mix of asset classes: return before and after tax, risk, a bad year, a crisis, and what can be sold in 30 days */
  FAM.mix = function (w, a) {
    var mu = PM.dot(w, a.mu), after = PM.dot(w, a.mu.map(function (m, i) { return m - a.tax[i]; })), vol = Math.sqrt(PM.dot(w, PM.matVec(a.Sigma, w)));
    return { mu: mu, after: after, vol: vol, badYear: after - 1.645 * vol, crisis: PM.dot(w, a.shock), liquid: PM.dot(w, a.liquid) };
  };

  /* wealth after spending, in today's dollars. The same random years are used for every mix, so the mixes are compared fairly */
  FAM.simulate = function (o) {
    var rng = PM.mulberry32(o.seed), z = PM.normalGen(rng), paths = [], years = o.years, n = o.paths, p, t;
    for (p = 0; p < n; p++) {
      var W = o.wealth, path = [W];
      for (t = 1; t <= years; t++) { var r = o.after + o.vol * z(); W = Math.max(0, (W - o.spend) * (1 + r) / (1 + o.inflation)); path.push(W); }
      paths.push(path);
    }
    var at = function (t) { return paths.map(function (x) { return x[t]; }); }, q = function (k) { var out = []; for (var i = 0; i <= years; i++) out.push(PM.quantile(at(i), k)); return out; }, end = at(years);
    return { lo: q(0.05), mid: q(0.5), hi: q(0.95), keeps: end.filter(function (x) { return x >= o.wealth; }).length / n, runsOut: end.filter(function (x) { return x <= 0; }).length / n };
  };

  /* a manager against a benchmark, from monthly returns after fees */
  FAM.manager = function (r, b, m) {
    var ex = r.map(function (x, i) { return x - b[i]; }), yr = function (x) { return Math.pow(x.reduce(function (a, v) { return a * (1 + v); }, 1), 12 / x.length) - 1; }, sd = PM.std(ex);
    return { ret: yr(r), bench: yr(b), excess: yr(r) - yr(b), vol: PM.std(r) * Math.sqrt(12), beta: PM.cov(r, m) / PM.variance(m), t: sd > 0 ? PM.mean(ex) / (sd / Math.sqrt(ex.length)) : 0, ex: ex };
  };
  FAM.verdict = function (s, overlap, passive) {
    if (passive) return { v: 'Keep', why: 'A cheap index fund that does what it should' };
    if (s.excess < 0 && (s.t < -1 || overlap > 0.5)) return { v: 'Replace', why: overlap > 0.5 ? 'Behind its benchmark, and mostly a copy of another manager' : 'Clearly behind its benchmark after fees' };
    if (s.excess > 0 && s.t >= 1 && overlap <= 0.5) return { v: 'Keep', why: 'Ahead of its benchmark after fees, with returns of its own' };
    if (overlap > 0.5) return { v: 'Watch', why: 'Much of it is already owned through another manager' };
    return { v: 'Watch', why: s.excess > 0 ? 'Ahead so far, but it could still be luck' : 'Slightly behind, and it could still be bad luck' };
  };

  /* private funds from where they stand today: calls, distributions and value for the coming years (Takahashi and Alexander) */
  FAM.project = function (f, years, a) {
    var un = f.unfunded, nav = f.nav, out = { calls: [], dists: [], nav: [] };
    for (var k = 1; k <= years; k++) {
      var age = f.age + k, call = age <= a.ip ? a.rc * un : 0; un -= call; nav = (nav + call) * (1 + a.growth);
      var d = age >= a.life ? nav : Math.pow(age / a.life, a.bow) * nav; nav -= d; out.calls.push(call); out.dists.push(d); out.nav.push(nav);
    }
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
