'use strict';
// Estatísticas de impacto (cenários sintéticos determinísticos; NÃO são dados reais): quantos resultados mudam por divergência.
const R = require('../reference/ref_engine.cjs'), H = require('./prod_harness.cjs');
const api = H.load(process.env.IFBRM_APP || process.env.HOME + '/dev/funcio/app.html');
const AGE = { '0-4': 4.9, '5-10': 10.9, '11-17': 17.9, '18-59': 30, '60+': 70 };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const r = rng(4242), N = 3000, out = {};
const mk = w => () => Object.fromEntries(R.ALL.map(k => { const x = r(); return [k, x < w[0] ? 100 : x < w[1] ? 75 : x < w[2] ? 50 : 25]; }));
for (const [label, w] of [['perfil_leve(55/20/15/10)', [.55, .75, .9]], ['perfil_grave(15/20/30/35)', [.15, .35, .65]]]) {
  const gen = mk(w);
  for (const band of R.BANDS) for (const t of R.TYPES) {
    let nC = 0, nF = 0, n = 0, nSoma = 0, n2338 = 0;
    for (let i = 0; i < N / 25; i++) {
      const a = [gen(), gen()];
      const ref = R.evaluate({ ageYears: AGE[band], type: t, answers: a, leve60: 2350 });
      const refG = R.evaluate({ ageYears: AGE[band], type: t, answers: a });
      const p = H.run(api, { band, type: t, answers: a }); n++;
      if (ref.total !== p.fuzzySum) nSoma++;
      if (ref.inicial !== p.cls) nC++;
      if (ref.final !== p.final) nF++;
      if (band === '60+' && refG.final !== ref.final) n2338++;
    }
    out[label + '|' + band + '|' + t] = { n, soma_difere: nSoma, classe_inicial_difere: nC, classe_final_difere: nF, final_difere_2338_vs_2350: band === '60+' ? n2338 : undefined };
  }
}
const rows = Object.entries(out).filter(([, v]) => v.classe_inicial_difere || v.classe_final_difere || v.soma_difere || v.final_difere_2338_vs_2350);
console.log(JSON.stringify(rows, null, 0).replace(/\],\[/g, '],\n['));
console.log('combinações sem nenhuma diferença:', Object.keys(out).length - rows.length, 'de', Object.keys(out).length);
