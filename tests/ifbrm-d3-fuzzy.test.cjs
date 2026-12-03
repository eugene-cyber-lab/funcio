'use strict';
// D-066 / D3-A (Fuzzy sobre TODAS as atividades aplicáveis do domínio; soma só das discriminantes).
// Cenários ponta a ponta (motor + harness de produção). Execução: node --test tests/ifbrm-d3-fuzzy.test.cjs
// Revisão de redundância com ifbrm-matriz-fuzzy.test.cjs (M-01…M-13): D3-03≈M-03/M-04, D3-04≈M-06, D3-05≈M-07, D3-06≈M-08
// verificam o mesmo comportamento por vias distintas (faixa 18–59/Visual × 0–4/Físico, harness H.run × S.data direto) e foram
// mantidos; D3-01, D3-02 (efeito na classificação final), D3-07 (gatilhos), D3-08 (atividade sem resposta) e D3-09
// (invariantes em 600 cenários) não têm equivalente em M-xx.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const H = require('./ifbrm-conformance/scripts/prod_harness.cjs');
const api = H.load(path.join(__dirname, '..', 'app.html'));

const TYPE_DOMS = { FISICO: [3, 4], AUDITIVO: [2, 7], VISUAL: [3, 5], INTELECTUAL: [1, 6], MENTAL: [6, 7] };
const keyOf = id => id === 'i67' ? '6.8' : id === 'i66' ? '6.7' : id.slice(1, 2) + '.' + id.slice(2);
const ALLKEYS = api.IFBRM.flatMap(d => d.items.map(it => keyOf(it.id)));
const full = v => Object.fromEntries(ALLKEYS.map(k => [k, v]));
const idOf = k => H.toAppId(k);
const domOf = k => +k.split('.')[0];
const typeKey = t => H.TYPE_KEY[t];

function run(band, type, a1, a2, extra = {}) {
  const r = H.run(api, { band, type, answers: [a1, a2 || a1], ...extra });
  const c = api.S.scoreCache;
  // referência "sem Fuzzy": mesma régua e ponderação, mas soma bruta
  const clsRaw = api.classificarCompleto(c.rawSum, band, c.types);
  const finRaw = api.applyPonderacao(clsRaw, band, c.types, api.S.data);
  return { r, c, clsRaw: clsRaw && clsRaw.cls, finRaw: finRaw && finRaw.cls };
}

test('D3-01 atividade NÃO discriminante altera a soma, a classe e a classificação final via Fuzzy (18–59, Visual, 5.4=25)', () => {
  assert.equal(api.isDisc('i54', '18-59'), false, '5.4 deve ser não discriminante na faixa 18–59');
  const a = { ...full(100), '5.4': 25 };
  const x = run('18-59', 'VISUAL', a);
  const ctrl = run('18-59', 'VISUAL', full(100));
  assert.equal(x.r.rawSum, ctrl.r.rawSum, 'a nota 25 em atividade não discriminante não entra na soma bruta');
  assert.equal(x.r.rawSum, 5000);
  assert.equal(x.r.fuzzySum, 4100, 'o Fuzzy revaloriza as discriminantes de D5 para 25 (2 avaliadores)');
  assert.equal(ctrl.r.fuzzySum, 5000, 'controle: sem nota baixa não há gatilho');
  assert.equal(x.clsRaw, 'Insuficiente');
  assert.equal(x.r.cls, 'Moderado');
  assert.equal(x.finRaw, 'Insuficiente');
  assert.equal(x.r.final, 'Leve', 'classificação final muda por causa de uma atividade não discriminante');
});

test('D3-02 idem na faixa 60+ (Visual, 5.4=25): Insuficiente → Moderado', () => {
  assert.equal(api.isDisc('i54', '60+'), false);
  const x = run('60+', 'VISUAL', { ...full(100), '5.4': 25 });
  assert.equal(x.r.rawSum, 2400);
  assert.equal(x.r.fuzzySum, 1500);
  assert.equal(x.finRaw, 'Insuficiente');
  assert.equal(x.r.final, 'Moderado');
});

test('D3-03 matriz: Pontuação Original preservada; Pontuação Fuzzy revaloriza TODAS as aplicáveis do domínio (inclusive não discriminantes)', () => {
  const x = run('18-59', 'VISUAL', { ...full(100), '5.4': 25 });
  for (const n of [1, 2]) {
    const m = x.c.av[n].matriz;
    assert.ok(m.length > 0);
    for (const row of m) {
      const k = keyOf(row.id);
      assert.equal(row.original, k === '5.4' ? 25 : 100, `original de ${k} deve ser a nota dada`);
      assert.equal(row.fuzzy, row.dominio === 5 ? 25 : 100, `fuzzy de ${k} (D${row.dominio})`);
    }
    assert.ok(m.some(r => r.dominio === 5 && !r.discriminante && r.fuzzy === 25), 'não discriminante de D5 revalorizada');
    const sumFz = m.filter(r => r.discriminante).reduce((a, r) => a + r.fuzzy, 0);
    const sumOr = m.filter(r => r.discriminante).reduce((a, r) => a + r.original, 0);
    assert.equal(sumFz, x.c.av[n].fuzzySum, 'soma final = só discriminantes, com pontuação Fuzzy');
    assert.equal(sumOr, x.c.av[n].rawSum, 'soma original = só discriminantes, com pontuação original');
  }
});

test('D3-04 mínimo por domínio, nunca o menor global dos dois domínios relevantes (Visual: D3 e D5)', () => {
  // D5 tem 25 (gatilho); D3 tem 50 em 3.6. Cada domínio recebe o SEU mínimo: D3→50, D5→25.
  const a = { ...full(100), '5.4': 25, '3.6': 50 };
  const m = run('18-59', 'VISUAL', a).c.av[1].matriz;
  for (const row of m) {
    if (row.dominio === 3) assert.equal(row.fuzzy, 50, 'D3 usa o mínimo de D3 (50), não o global (25)');
    if (row.dominio === 5) assert.equal(row.fuzzy, 25);
    if (row.dominio !== 3 && row.dominio !== 5) assert.equal(row.fuzzy, row.original, 'domínio não relevante intocado');
  }
  // domínio relevante sem nota baixa permanece 100 quando o gatilho está só no outro
  const m2 = run('18-59', 'VISUAL', { ...full(100), '5.4': 25 }).c.av[1].matriz;
  assert.ok(m2.filter(r => r.dominio === 3).every(r => r.fuzzy === 100), 'D3 (mínimo 100) não é rebaixado ao 25 de D5');
});

test('D3-05 atividade NÃO aplicável à faixa não participa do mínimo nem da revalorização', () => {
  let hit = null;
  outer: for (const band of ['0-4', '5-10', '11-17', '18-59', '60+']) for (const type of Object.keys(TYPE_DOMS)) {
    for (const d of api.IFBRM.map((x, i) => [x, i + 1])) {
      if (!TYPE_DOMS[type].includes(d[1])) continue;
      const it = d[0].items.find(i => !api.itemApplies(i.id, band));
      if (it) { hit = { band, type, k: keyOf(it.id), dom: d[1] }; break outer; }
    }
  }
  assert.ok(hit, 'precisa existir ao menos uma atividade não aplicável em domínio relevante');
  const ctrl = run(hit.band, hit.type, full(100));
  const x = run(hit.band, hit.type, { ...full(100), [hit.k]: 25 }); // 25 só na não aplicável
  assert.equal(x.r.fuzzySum, ctrl.r.fuzzySum, `${hit.k} não aplicável em ${hit.band} não aciona nem rebaixa o domínio`);
  assert.ok(!x.c.av[1].matriz.some(r => keyOf(r.id) === hit.k), 'não aplicável fora da matriz');
});

test('D3-06 cada avaliador processado independentemente', () => {
  const a1 = { ...full(100), '5.4': 25 }, a2 = full(100);
  const x = run('18-59', 'VISUAL', a1, a2);
  assert.equal(x.c.av[1].fuzzySum, 2050);
  assert.equal(x.c.av[2].fuzzySum, 2500);
  assert.equal(x.r.fuzzySum, 4550);
  assert.ok(x.c.av[2].matriz.every(r => r.fuzzy === r.original), 'avaliador 2 sem gatilho: sem revalorização');
  // o 25 do avaliador 1 não contamina o mínimo do avaliador 2 e vice-versa
  const y = run('18-59', 'VISUAL', full(100), a1);
  assert.equal(y.c.av[1].fuzzySum, 2500);
  assert.equal(y.c.av[2].fuzzySum, 2050);
});

test('D3-07 gatilhos documentados preservados (não só emblemáticas): emblemática/sem auxílio, "75 em todas" e 25|50', () => {
  // emblemática isolada, nota 75 numa atividade (sem 25/50 e sem "todas 75")
  const e = run('18-59', 'VISUAL', { ...full(100), '5.4': 75 }, null, { emblematic: true });
  assert.ok(e.r.fuzzySum < e.r.rawSum, 'emblemática aciona o Fuzzy mesmo sem 25/50');
  const e0 = run('18-59', 'VISUAL', { ...full(100), '5.4': 75 });
  assert.equal(e0.r.fuzzySum, e0.r.rawSum, 'sem emblemática e sem nota 25/50, não aciona');
  // "75 em todas" de D5 aciona; D3 (100 e 75, sem 25/50) é revalorizado ao seu mínimo 75
  const a = full(100);
  api.IFBRM[4].items.forEach(it => { a[keyOf(it.id)] = 75; });
  a['3.6'] = 75;
  const t = run('18-59', 'VISUAL', a);
  assert.ok(t.c.av[1].matriz.filter(r => r.dominio === 3).every(r => r.fuzzy === 75), 'D3 recebe o próprio mínimo (75) por gatilho "todas 75" em D5');
  // gatilho 25|50 em atividade não discriminante já coberto por D3-01
});

test('D3-08 atividade aplicável sem resposta não entra no mínimo (fica null na matriz)', () => {
  const a = full(100); delete a['5.4'];
  const x = run('18-59', 'VISUAL', a);
  const row = x.c.av[1].matriz.find(r => keyOf(r.id) === '5.4');
  assert.equal(row.original, null);
  assert.equal(row.fuzzy, null);
  assert.equal(x.r.fuzzySum, x.r.rawSum);
});

test('D3-09 invariantes em 600 cenários (seed fixa): original intacto, fuzzy ≤ original, somas conferem, Fuzzy só reduz', () => {
  let s = 777; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const bands = ['0-4', '5-10', '11-17', '18-59', '60+'], types = Object.keys(TYPE_DOMS);
  const pick = () => { const x = rnd(); return x < 0.55 ? 100 : x < 0.75 ? 75 : x < 0.9 ? 50 : 25; };
  let nonDiscEffect = 0;
  for (let i = 0; i < 600; i++) {
    const band = bands[i % 5], type = types[Math.floor(rnd() * 5)];
    const a1 = Object.fromEntries(ALLKEYS.map(k => [k, pick()])), a2 = Object.fromEntries(ALLKEYS.map(k => [k, pick()]));
    const x = run(band, type, a1, a2, { emblematic: rnd() < 0.15 });
    for (const [n, a] of [[1, a1], [2, a2]]) {
      const m = x.c.av[n].matriz;
      for (const row of m) {
        assert.equal(row.original, a[keyOf(row.id)], 'original preservado');
        assert.ok(row.fuzzy <= row.original, 'Fuzzy nunca aumenta');
      }
      assert.equal(m.filter(r => r.discriminante).reduce((s2, r) => s2 + r.fuzzy, 0), x.c.av[n].fuzzySum);
      assert.equal(m.filter(r => r.discriminante).reduce((s2, r) => s2 + r.original, 0), x.c.av[n].rawSum);
      for (const dm of new Set(m.map(r => r.dominio))) { // dentro do domínio, todas as aplicáveis recebem o mesmo mínimo (ou ficam originais)
        const rows = m.filter(r => r.dominio === dm), mn = Math.min(...rows.map(r => r.original));
        assert.ok(rows.every(r => r.fuzzy === r.original) || rows.every(r => r.fuzzy === mn), `D${dm}: revalorização uniforme pelo mínimo do domínio`);
      }
    }
    // a nota de atividade não discriminante pode alterar o resultado: conta quantas vezes
    const noNd = (a) => { const b = { ...a }; for (const k of ALLKEYS) if (!api.isDisc(idOf(k), band) && api.itemApplies(idOf(k), band)) b[k] = 100; return b; };
    const y = run(band, type, noNd(a1), noNd(a2));
    if (y.r.rawSum === x.r.rawSum && y.r.fuzzySum !== x.r.fuzzySum) nonDiscEffect++;
  }
  assert.ok(nonDiscEffect > 0, 'em algum cenário aleatório só as não discriminantes mudaram a soma final');
});
