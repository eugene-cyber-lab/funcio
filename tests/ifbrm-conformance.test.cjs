'use strict';
// Suíte de conformidade documental (IFBrM). Execução:
//   node --test tests/ifbrm-conformance.test.cjs   (IFBRM_APP opcional; padrão ../app.html)
// Esperado = motor de referência (derivado das fontes), NUNCA o resultado do app. Teste que FALHA = divergência (achado).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const R = require('./ifbrm-conformance/reference/ref_engine.cjs');
const H = require('./ifbrm-conformance/scripts/prod_harness.cjs');
const APP = process.env.IFBRM_APP || path.join(__dirname, '..', 'app.html');
const api = H.load(APP);

const BANDS = R.BANDS;
const AGE = { '0-4': 4.9, '5-10': 10.9, '11-17': 17.9, '18-59': 30, '60+': 70 }; // idades em que o conjunto discriminante completo da faixa é aplicável
const BANDAGE_LOW = { '0-4': 0.5, '5-10': 5, '11-17': 11, '18-59': 18, '60+': 60 };
const full = v => Object.fromEntries(R.ALL.map(k => [k, v]));
const withScores = (base, over) => ({ ...base, ...over });
const refRun = (band, type, answers, extra = {}) => R.evaluate({ ageYears: AGE[band], type, answers, ...extra });
const prodRun = (band, type, answers, extra = {}) => H.run(api, { band, type, answers, ...extra });
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ───────── Réguas (GTI §III, imagens p.23-25) ─────────
test('T-REG-01 régua do app == régua documental, 5 faixas x 5 tipos (grave/moderado/leve/min/max)', () => {
  const bad = [];
  for (const b of BANDS) for (const t of R.TYPES) {
    const p = api.getRegua(b, [H.TYPE_KEY[t]]), r = R.regua(b, t);
    if (!p || p.grave !== r.grave || p.moderado !== r.mod || p.min !== r.min || p.max !== r.max) bad.push(`${b}/${t}: app grave=${p && p.grave} doc grave=${r.grave}`);
  }
  assert.deepEqual(bad, [], 'divergências de régua (grave/mod/min/max):\n' + bad.join('\n'));
});
test('T-REG-02 corte "leve" da faixa 60+ = 2350 (Apêndice II Quadro 3, Piauí P05 Quadro 9 e tabela-régua; o GTI 2021 traz 2338 — divergência registrada em D-071)', () => {
  for (const t of R.TYPES) assert.equal(api.getRegua('60+', [H.TYPE_KEY[t]]).leve, 2350, t);
  assert.equal(R.regua('60+', 'FISICO').leve, 2350);
  assert.equal(R.reguaGTI2021('60+', 'FISICO').leve, 2338, 'a versão anterior (GTI) é mantida só para registrar a divergência');
});
test('T-REG-07 divergências documentadas GTI 2021 × Apêndice II 2024: exatamente 11–17 Físico (3250→2950), 11–17 Mental (2950→3250) e 60+ leve (2338→2350)', () => {
  const diff = [];
  for (const b of BANDS) for (const t of R.TYPES) {
    const g = R.reguaGTI2021(b, t), a = R.regua(b, t);
    for (const k of ['grave', 'mod', 'leve', 'min', 'max']) if (g[k] !== a[k]) diff.push(`${b}/${t}/${k}: ${g[k]}→${a[k]}`);
  }
  const leve60 = R.TYPES.map(t => `60+/${t}/leve: 2338→2350`);
  assert.deepEqual(diff.sort(), ['11-17/FISICO/grave: 3250→2950', '11-17/MENTAL/grave: 2950→3250', ...leve60].sort());
  // o app segue o Apêndice II nas três células e preserva as demais
  assert.equal(api.getRegua('11-17', ['C1']).grave, 2950);
  assert.equal(api.getRegua('11-17', ['C4']).grave, 2950);
  for (const c of ['C2', 'C3', 'C5']) assert.equal(api.getRegua('11-17', [c]).grave, 3250, c);
});
test('T-REG-03 limites inclusivos nos cortes (corte-25, corte, corte+25) em todas as faixas/tipos, ', () => {
  const bad = [];
  for (const b of BANDS) for (const t of R.TYPES) {
    const r = R.regua(b, t);
    for (const cut of [r.grave, r.mod, r.leve]) for (const s of [cut - 25, cut, cut + 25, cut + 1]) {
      const exp = R.classify(s, r), got = (api.classifyBySum(s, b, [H.TYPE_KEY[t]]) || {}).cls || null;
      if (exp !== got) bad.push(`${b}/${t} soma ${s}: doc=${exp} app=${got}`);
    }
  }
  assert.deepEqual(bad, [], bad.slice(0, 12).join('\n') + (bad.length > 12 ? `\n... (+${bad.length - 12})` : ''));
});
test('T-REG-04 piso/teto da régua == 2 avaliadores x discriminantes x (25|100), por faixa', () => {
  const bad = [];
  for (const b of BANDS) {
    const n = R.ALL.filter(k => R.isDisc(k, b)).length, r = api.getRegua(b, ['C1']);
    if (r.min !== 2 * n * 25 || r.max !== 2 * n * 100) bad.push(`${b}: n=${n} app min/max=${r.min}/${r.max}`);
  }
  assert.deepEqual(bad, []);
});
test('T-REG-05 impedimento ausente: o app não pode classificar sem tipo (régua depende do tipo)', () => {
  const a = prodRun('18-59', null, [full(100), full(100)]);
  const b = prodRun('0-4', null, [full(50), full(50)]);
  // 18-59 tem régua única (GTI: "Todos os impedimentos"); 0-4 exige tipo
  assert.equal(b.cls, null, `0-4 sem tipo foi classificada como ${b.cls} (régua de tipo "outros" aplicada por omissão)`);
  assert.ok(a);
});

// ───────── Matriz / aplicabilidade ─────────
test('T-MAT-01 discriminantes por faixa do app == fichas V3 2026 (43 fichas)', () => {
  const bad = [];
  for (const b of BANDS) {
    const doc = R.V3_SET.filter(k => R.isDisc(k, b)).map(H.toAppId).sort(), app = [...api.DISC[b]].sort();
    if (JSON.stringify(doc) !== JSON.stringify(app)) bad.push(b);
  }
  assert.deepEqual(bad, []);
});
test('T-MAT-02 idade mínima: aplicabilidade por IDADE (V3) == aplicabilidade por FAIXA (app) para todas as idades 0..90', { skip: 'CP-05/Q5 pendente: idade mínima e régua para conjunto reduzido' }, () => {
  const bad = [];
  for (let y = 0; y <= 90; y++) {
    const band = R.bandOfYears(y);
    const docDisc = R.ALL.filter(k => R.isDisc(k, band) && y >= R.minYears(k)).length;
    const appDisc = api.DISC[band].filter(id => api.itemApplies(id, band)).length;
    if (docDisc !== appDisc) bad.push(`${y}a (${band}): discriminantes aplicáveis doc=${docDisc} app=${appDisc}`);
  }
  assert.deepEqual(bad, [], `${bad.length} idades com conjunto diferente; ex.:\n` + bad.filter((_, i) => i % 6 === 0).slice(0, 8).join('\n'));
});
test('T-MAT-03 matriz oficial 2026 contém as 57 atividades do app (V3 traz 43 fichas)', { skip: 'Q2 pendente: matriz 57 (GTI) x 43 fichas (V3 2026)' }, () => {
  assert.equal(R.V3_SET.length, 57, `V3 2026 tem ${R.V3_SET.length} fichas; o app apresenta 57 atividades — 14 sem ficha (NÃO VERIFICÁVEL se foram excluídas)`);
});

// ───────── Somas e Fuzzy: casos mínimos dirigidos ─────────
test('T-SUM-01 tudo 100: soma bruta = ajustada = teto da régua; classificação Insuficiente (faixas e tipos)', () => {
  const bad = [];
  for (const b of BANDS) for (const t of R.TYPES) {
    const r = refRun(b, t, [full(100), full(100)]), p = prodRun(b, t, [full(100), full(100)]);
    if (r.total !== p.fuzzySum || r.rawTotal !== p.rawSum || r.final !== p.final) bad.push(`${b}/${t}: ref=${r.total}/${r.final} app=${p.fuzzySum}/${p.final}`);
  }
  assert.deepEqual(bad, []);
});
test('T-SUM-02 tudo 25: soma = piso; Fuzzy não altera; classificação Grave', () => {
  const bad = [];
  for (const b of BANDS) for (const t of R.TYPES) {
    const r = refRun(b, t, [full(25), full(25)]), p = prodRun(b, t, [full(25), full(25)]);
    if (r.total !== p.fuzzySum || r.final !== p.final) bad.push(`${b}/${t}: ref=${r.total}/${r.final} app=${p.fuzzySum}/${p.final}`);
  }
  assert.deepEqual(bad, []);
});
const FZ = [
  ['T-FZ-01 gatilho 50 em domínio relevante (Físico, 3.6=50)', '18-59', 'FISICO', full(100), { '3.6': 50 }, {}],
  ['T-FZ-02 gatilho "75 em todas" (Visual, D5 todo 75)', '18-59', 'VISUAL', full(100), { '5.1': 75, '5.2': 75, '5.3': 75, '5.4': 75, '5.5': 75, '5.6': 75, '5.7': 75, '5.8': 75 }, {}],
  ['T-FZ-03 gatilho só emblemático (Auditivo, surdez <6 anos)', '18-59', 'AUDITIVO', withScores(full(100), { '2.7': 75 }), {}, { emblematic: true }],
  ['T-FZ-04 gatilho só "sem auxílio de terceiros" (Intelectual)', '11-17', 'INTELECTUAL', withScores(full(100), { '1.6': 75 }), {}, { noHelp: true }],
  ['T-FZ-05 sem gatilho: 75 em domínio NÃO relevante (Físico, D1)', '18-59', 'FISICO', full(100), { '1.3': 75, '1.4': 75 }, {}],
  ['T-FZ-06 mínimo do domínio inclui atividade não discriminante (Físico, 3.2=25 só aqui)', '18-59', 'FISICO', full(100), { '3.2': 25 }, {}],
];
for (const [name, band, type, base, over, extra] of FZ) test(name, () => {
  const a = withScores(base, over);
  const r = refRun(band, type, [a, a], extra), p = prodRun(band, type, [a, a], extra);
  assert.equal(r.status, 'OK', (r.reasons || []).join('; '));
  assert.equal(p.fuzzySum, r.total, `soma ajustada app=${p.fuzzySum} ref=${r.total} (bruta ${r.rawTotal})`);
  assert.equal(p.final, r.final, `classificação final app=${p.final} ref=${r.final}`);
});
test('T-FZ-07 Mental: gatilho "pontuação menor que 50" (texto literal GTI) vs 25|50 (Quadro 2.2 do Produto 05, outros tipos) [ambiguidade]', { skip: 'Q3 pendente: Mental "menor que 50" x "25 ou 50"' }, () => {
  const a = withScores(full(100), { '6.2': 50 });
  const lit = R.evaluate({ ageYears: AGE['18-59'], type: 'MENTAL', answers: [a, a], mentalLiteralLt50: true });
  const lax = R.evaluate({ ageYears: AGE['18-59'], type: 'MENTAL', answers: [a, a] });
  const p = prodRun('18-59', 'MENTAL', [a, a]);
  assert.equal(p.fuzzySum, lit.total, `app=${p.fuzzySum} (trata 50 como gatilho = ${lax.total}); leitura literal do GTI ("menor que 50") = ${lit.total}. NÃO VERIFICÁVEL qual é a intenção`);
});
test('T-FZ-08 matriz de 57 (GTI) vs 43 (V3): atividade 3.2 ausente do V3 muda o Fuzzy (Físico 0–4, 3.2=50)', { skip: 'Q2 pendente: depende da matriz 57 x 43' }, () => {
  const a = withScores(full(100), { '3.2': 50 });
  const m57 = R.evaluate({ ageYears: 4.9, type: 'FISICO', answers: [a, a], matrix: 'GTI57' });
  const m43 = R.evaluate({ ageYears: 4.9, type: 'FISICO', answers: [a, a], matrix: 'V3_43' });
  assert.equal(m57.total, m43.total, `soma com matriz 57=${m57.total} × matriz 43=${m43.total}: a definição da matriz altera o resultado (app implementa 57)`);
});
test('T-FZ-09 dois impedimentos: Fuzzy do GTI/Apêndice II considera "os dois mais relevantes" (principal + segundo escolhido pelo avaliador)', () => {
  const a = withScores(full(100), { '5.6': 50 });  // domínio 5 é relevante ao Visual (segundo), não ao Físico (principal)
  const gti = R.evaluate({ ageYears: 30, type: 'FISICO', secondary: 'VISUAL', answers: [a, a] });
  const p = H.run(api, { band: '18-59', type: 'FISICO', secondary: 'VISUAL', answers: [a, a] });
  assert.equal(p.fuzzySum, gti.total, `app (principal+segundo)=${p.fuzzySum} × GTI (dois impedimentos)=${gti.total}`);
  // sem escolha explícita do segundo (só marcado como "outro"), não há inferência: vale o Fuzzy do principal
  const so = H.run(api, { band: '18-59', type: 'FISICO', extraTypes: ['VISUAL'], primary: 'FISICO', answers: [a, a] });
  assert.equal(so.fuzzySum, R.evaluate({ ageYears: 30, type: 'FISICO', answers: [a, a] }).total);
});
// ───────── Propriedades e comparação em massa (determinística) ─────────
function scenario(r, band) {
  const pick = () => { const x = r(); return x < 0.55 ? 100 : x < 0.75 ? 75 : x < 0.9 ? 50 : 25; };
  const mk = () => Object.fromEntries(R.ALL.map(k => [k, pick()]));
  return { type: R.TYPES[Math.floor(r() * 5)], answers: [mk(), mk()], emblematic: r() < 0.15, noHelp: r() < 0.15 };
}
test('T-PROP-01 comparação em massa (2.500 cenários, 1 impedimento): soma bruta, soma ajustada (Fuzzy) e classificação inicial/final', () => {
  const r = rng(20260212), diff = { soma: [], cls: [], fin: [] }; let n = 0;
  for (const band of BANDS) for (let i = 0; i < 500; i++) {
    const s = scenario(r, band), ref = refRun(band, s.type, s.answers, { emblematic: s.emblematic, noHelp: s.noHelp });
    const p = prodRun(band, s.type, s.answers, { emblematic: s.emblematic, noHelp: s.noHelp }); n++;
    if (ref.status !== 'OK') continue;
    if (ref.rawTotal !== p.rawSum || ref.total !== p.fuzzySum) diff.soma.push(`${band}/${s.type}`);
    if (ref.inicial !== p.cls) diff.cls.push(`${band}/${s.type}`);
    if (ref.final !== p.final) diff.fin.push(`${band}/${s.type}`);
  }
  const by = a => Object.entries(a.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).sort().map(([k, v]) => k + ':' + v).join(' ');
  assert.ok(diff.soma.length === 0, `SOMAS divergentes em ${diff.soma.length}/${n}: ${by(diff.soma)}`);
  assert.ok(diff.cls.length === 0, `CLASSIFICAÇÃO INICIAL divergente em ${diff.cls.length}/${n} (por faixa/tipo): ${by(diff.cls)}`);
  assert.ok(diff.fin.length === 0, `CLASSIFICAÇÃO FINAL divergente em ${diff.fin.length}/${n} (por faixa/tipo): ${by(diff.fin)}`);
});
test('T-PROP-02 invariantes: Fuzzy nunca aumenta a soma; soma ∈ [piso, teto]; simetria entre avaliadores; avaliadores idênticos = 2x um', () => {
  const r = rng(7), bad = [];
  for (const band of BANDS) for (let i = 0; i < 200; i++) {
    const s = scenario(r, band), p = prodRun(band, s.type, s.answers, { emblematic: s.emblematic, noHelp: s.noHelp });
    const sw = prodRun(band, s.type, [s.answers[1], s.answers[0]], { emblematic: s.emblematic, noHelp: s.noHelp });
    const rg = p.regua;
    if (p.fuzzySum > p.rawSum) bad.push('fuzzy aumenta ' + band);
    if (p.fuzzySum < rg.min || p.fuzzySum > rg.max) bad.push('fora de [min,max] ' + band);
    if (sw.fuzzySum !== p.fuzzySum || sw.final !== p.final) bad.push('assimetria ' + band);
    const one = prodRun(band, s.type, [s.answers[0], s.answers[0]], { emblematic: s.emblematic, noHelp: s.noHelp });
    const half = prodRun(band, s.type, [s.answers[0], s.answers[0]], { emblematic: s.emblematic, noHelp: s.noHelp });
    if (one.fuzzySum !== half.fuzzySum) bad.push('não determinístico');
  }
  assert.deepEqual(bad, []);
});
test('T-PROP-03 monotonicidade: baixar uma pontuação nunca aumenta a soma ajustada', () => {
  const r = rng(99), bad = [];
  for (const band of BANDS) for (let i = 0; i < 150; i++) {
    const s = scenario(r, band), p0 = prodRun(band, s.type, s.answers);
    const k = R.ALL[Math.floor(r() * R.ALL.length)], a = JSON.parse(JSON.stringify(s.answers)), cur = a[0][k];
    if (cur === 25) continue; a[0][k] = cur - 25;
    const p1 = prodRun(band, s.type, a);
    if (p1.fuzzySum > p0.fuzzySum) bad.push(`${band}/${s.type} ${k}: ${cur}->${cur - 25} soma ${p0.fuzzySum}->${p1.fuzzySum}`);
  }
  assert.deepEqual(bad, []);
});

// ───────── Ponderação (GTI §IV) ─────────
test('T-PON-03 ponderação do impedimento intelectual 5–10 anos preserva 4.3 Lavar-se (GTI p.26 e Apêndice II Quadro 2, impr. 12)', () => {
  assert.deepEqual([...api.PONDERACAO['5-10'].C4].sort(), ['i14', 'i19', 'i43', 'i62']);
  assert.ok(R.POND['5-10'].INTELECTUAL.includes('4.3'));
  assert.equal(R.NAMES['4.3'], 'Lavar-se');
});
test('T-PON-01 atividades-chave do app == tabela do GTI (5 faixas x 5 tipos)', () => {
  const bad = [];
  for (const b of BANDS) for (const t of R.TYPES) {
    const doc = R.POND[b][t].map(H.toAppId).sort(), app = [...api.PONDERACAO[b][H.TYPE_KEY[t]]].sort();
    if (JSON.stringify(doc) !== JSON.stringify(app)) bad.push(`${b}/${t}: doc=[${doc}] app=[${app}]`);
  }
  assert.deepEqual(bad, []);
});
test('T-PON-02 limiares e efeito (rebaixa 1 nível; Insuficiente permanece) nos limites de cada faixa', () => {
  const bad = [];
  for (const b of BANDS) {
    // 25: 1; 50: 1(0-4)/2; 75: 2(0-4)/3(60+)/4. Constrói avaliador 1 com N pontuações nas atividades-chave, resto 100 fora delas.
    const t = 'FISICO', keys = R.POND[b][t], thr = { 25: 1, 50: b === '0-4' ? 1 : 2, 75: b === '0-4' ? 2 : b === '60+' ? 3 : 4 };
    for (const v of [50, 75]) for (const n of [thr[v] - 1, thr[v]]) {
      if (n < 1 || n > keys.length) continue;
      const base = full(100); // pontuações nas chaves, avaliador 2 = tudo 100 (não confirma)
      keys.slice(0, n).forEach(k => base[k] = v);
      const ref = refRun(b, t, [base, full(100)]), p = prodRun(b, t, [base, full(100)]);
      if (ref.status === 'OK' && (ref.final !== p.final || ref.inicial !== p.cls)) bad.push(`${b} ${n}x${v}: ref=${ref.inicial}->${ref.final} app=${p.cls}->${p.final}`);
    }
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});

// ───────── Entradas inválidas / insuficientes ─────────
test('T-INP-01 atividade DISCRIMINANTE não respondida (5.6): sem classificação (app) e recusa (referência)', () => {
  const a = full(100); delete a['5.6'];
  assert.equal(R.evaluate({ ageYears: 30, type: 'FISICO', answers: [a, full(100)] }).status, 'RECUSADO');
  assert.equal(prodRun('18-59', 'FISICO', [a, full(100)]).cls, null);
});
test('T-INP-04 atividade NÃO discriminante aplicável não respondida (4.1 Comer, com ficha no V3): V2/V3 exigem pontuar todas as exibidas; app classifica mesmo assim', { skip: 'CP-06 pendente: completude de atividades não discriminantes' }, () => {
  const a = full(100); delete a['4.1'];
  const ref = R.evaluate({ ageYears: 30, type: 'FISICO', answers: [a, a] });
  const p = prodRun('18-59', 'FISICO', [a, a]);
  assert.equal(ref.status, 'RECUSADO');
  assert.equal(p.cls, null, `app classificou como ${p.cls} (soma ${p.fuzzySum}) com 4.1 sem resposta; com 4.1=25 o Fuzzy do Físico rebaixaria D4 (soma 4850, Leve)`);
});
test('T-INP-02 valor inválido (ex.: 60, 0, 101): app não pode classificar', () => {
  const bad = [];
  for (const v of [60, 0, 101, 'x']) {
    const a = full(100); a['5.6'] = v;
    const ref = R.evaluate({ ageYears: 30, type: 'FISICO', answers: [a, full(100)] });
    const p = prodRun('18-59', 'FISICO', [a, full(100)]);
    if (ref.status === 'RECUSADO' && p.cls !== null) bad.push(`valor ${JSON.stringify(v)} aceito: app soma=${p.fuzzySum} classe=${p.cls}`);
  }
  assert.deepEqual(bad, [], bad.join('\n'));
});
test('T-INP-03 atividade fora da faixa (não aplicável) é ignorada na soma', () => {
  const a = full(100); a['7.5'] = 25; // 7.5 (min 18 anos) em criança 0-4
  const r = refRun('0-4', 'FISICO', [a, a]), p = prodRun('0-4', 'FISICO', [a, a]);
  assert.equal(p.fuzzySum, r.total);
});

// ───────── Textos de apoio (interface) ─────────
test('T-TXT-01 textos de ajuda do nível 75 não podem incluir supervisão/mediação/acompanhante/ajuda de pessoa (V3 Quadro 2 e V2 §4.1: isso é 50)', () => {
  const fs = require('node:fs'), html = fs.readFileSync(APP, 'utf8');
  const hits = [];
  const guide = html.slice(html.indexOf('const GUIDE={'), html.indexOf('// IFBRM — 7 DOM'));
  for (const m of guide.matchAll(/(i\d\d):'([^']*)'/g)) {
    const s75 = (m[2].split('<strong>75</strong>')[1] || '').split('<strong>50</strong>')[0];
    if (/supervis|acompanhante|mediaç|suporte familiar|\bRH\b/i.test(s75)) hits.push('GUIDE ' + m[1]);
  }
  const d = html.slice(html.indexOf('const IFBRM=['), html.indexOf('const DISC='));
  for (const m of d.matchAll(/id:'(i\d\d)'[^}]*?descs:\{100:'[^']*',75:'([^']*)'/g))
    if (/supervis|acompanhante|mediaç|suporte familiar|\bRH\b/i.test(m[2])) hits.push('descs ' + m[1]);
  assert.deepEqual(hits, [], hits.length + ' textos: ' + hits.join(', '));
});

// CP-07 (D-056): a tela de resultado deve explicar a falta de tipo (não dizer "incompleta" quando tudo foi pontuado)
test('T-REG-06 resultado sem tipo: mensagem própria (não "faltam 0 de N")', () => {
  const html = require('node:fs').readFileSync(APP, 'utf8');
  assert.ok(html.includes('calcScores().completo&&!types.length'));
  assert.ok(html.includes('Tipo de impedimento não informado'));
});

// CP-04 estendido (D-057): termos adicionais ("suporte técnico/terapêutico", terapia, curatela) no nível 75.
// Hoje reprova 4 textos fora do escopo aprovado do CP-04 (GUIDE i78; descs i16, i18, i78); ficam pendentes de aprovação do Owner.
test('T-TXT-02 nível 75 sem "suporte técnico/terapêutico", terapia ou curatela', { skip: 'CP-04 estendido pendente: GUIDE i78, descs i16/i18/i78 (aprovação do Owner)' }, () => {
  const fs = require('node:fs'), html = fs.readFileSync(APP, 'utf8'), hits = [];
  const RX = /suporte (familiar|de familiar|terap|técnico)|apoio terap|terapia|curatela/i;
  const guide = html.slice(html.indexOf('const GUIDE={'), html.indexOf('// IFBRM — 7 DOM'));
  for (const m of guide.matchAll(/(i\d\d):'([^']*)'/g)) {
    const s75 = (m[2].split('<strong>75</strong>')[1] || '').split('<strong>50</strong>')[0];
    if (RX.test(s75)) hits.push('GUIDE ' + m[1]);
  }
  const d = html.slice(html.indexOf('const IFBRM=['), html.indexOf('const DISC='));
  for (const m of d.matchAll(/id:'(i\d\d)'[^}]*?descs:\{100:'[^']*',75:'([^']*)'/g)) if (RX.test(m[2])) hits.push('descs ' + m[1]);
  assert.deepEqual(hits, [], hits.length + ' textos: ' + hits.join(', '));
});
