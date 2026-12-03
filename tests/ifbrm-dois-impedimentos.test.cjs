'use strict';
// Fase 4, etapa B (D-073): principal + segundo impedimento no Fuzzy, escolhidos pelo avaliador. Esperado = motor de referência
// independente (ref_engine.cjs, que processa cada impedimento a partir das pontuações ORIGINAIS). Execução: node --test tests/ifbrm-dois-impedimentos.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const R = require('./ifbrm-conformance/reference/ref_engine.cjs');
const H = require('./ifbrm-conformance/scripts/prod_harness.cjs');
const api = H.load(path.join(__dirname, '..', 'app.html'));
const J = x => JSON.parse(JSON.stringify(x));
const AGE = { '0-4': 4.9, '5-10': 10.9, '11-17': 17.9, '18-59': 30, '60+': 70 };
const full = v => Object.fromEntries(R.ALL.map(k => [k, v]));
const run = (band, type, secondary, answers, extra = {}) => H.run(api, { band, type, secondary, answers, ...extra });
const ref = (band, type, secondary, answers, extra = {}) => R.evaluate({ ageYears: AGE[band], type, secondary, answers, ...extra });
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

test('B-01 o segundo impedimento é escolha do avaliador: tipos marcados, CID ou pontuação não o inferem', () => {
  const a = { ...full(100), '5.6': 50 }; // só D5 (Visual) reage
  const sem = H.run(api, { band: '18-59', type: 'FISICO', extraTypes: ['VISUAL'], primary: 'FISICO', answers: [a, a] });
  assert.equal(sem.segundo, null);
  assert.deepEqual(J(sem.fuzzyTypes), ['C1']);
  assert.equal(sem.fuzzySum, ref('18-59', 'FISICO', undefined, [a, a]).total);
  // CID e pontuação não selecionam o segundo
  api.S.data.cid = JSON.stringify(['H54']); api.S.scoreCache = null;
  assert.equal(api.calcScores().segundo, null);
  // segundo escolhido: entra no Fuzzy
  const com = run('18-59', 'FISICO', 'VISUAL', [a, a]);
  assert.deepEqual(J(com.fuzzyTypes), ['C1', 'C3']);
  assert.ok(com.fuzzySum < sem.fuzzySum);
  // segundo igual ao principal ou não marcado é ignorado
  api.S.data = { faixa: '18-59', C1: true, C3: true, tipo_prim: 'C1', tipo_seg: 'C1' }; api.S.scoreCache = null;
  assert.equal(api.calcScores().segundo, null);
  api.S.data = { faixa: '18-59', C1: true, tipo_prim: 'C1', tipo_seg: 'C3' }; api.S.scoreCache = null;
  assert.equal(api.calcScores().segundo, null, 'segundo não marcado entre os tipos');
});

test('B-02 régua e ponderação permanecem vinculadas ao impedimento PRINCIPAL (interpretação provisória)', () => {
  const a = { ...full(100), '5.6': 50 };
  const r = run('0-4', 'FISICO', 'AUDITIVO', [full(50), full(50)]);
  assert.deepEqual(J(r.types), ['C1']);
  assert.equal(r.regua.grave, 850, 'régua do Físico (0–4), não a do Auditivo (1.200)');
  const p = run('18-59', 'FISICO', 'VISUAL', [a, a]);
  assert.deepEqual(J(api.PONDERACAO['18-59'].C1), ['i51', 'i53', 'i56', 'i64', 'i77']);
  assert.equal(p.regua.grave, 3050);
});

test('B-03 conformidade em massa (3.000 cenários com segundo impedimento, flags de cada impedimento): somas, classe inicial e final == referência', () => {
  const r = rng(20261203), bad = []; let n = 0;
  const pick = () => { const x = r(); return x < 0.55 ? 100 : x < 0.75 ? 75 : x < 0.9 ? 50 : 25; };
  for (let i = 0; i < 3000; i++) {
    const band = R.BANDS[i % 5], t1 = R.TYPES[Math.floor(r() * 5)];
    let t2 = R.TYPES[Math.floor(r() * 5)]; while (t2 === t1) t2 = R.TYPES[Math.floor(r() * 5)];
    const mk = () => Object.fromEntries(R.ALL.map(k => [k, pick()]));
    const ans = [mk(), mk()], f = { emblematic: r() < 0.1, noHelp: r() < 0.1, secondaryEmblematic: r() < 0.1, secondaryNoHelp: r() < 0.1 };
    const e = ref(band, t1, t2, ans, f), p = run(band, t1, t2, ans, { emblematic: f.emblematic, noHelp: f.noHelp, secondaryEmblematic: f.secondaryEmblematic, secondaryNoHelp: f.secondaryNoHelp });
    n++;
    if (e.status !== 'OK') continue;
    if (e.rawTotal !== p.rawSum || e.total !== p.fuzzySum || e.inicial !== p.cls || e.final !== p.final) bad.push(`${band}/${t1}+${t2}: ref ${e.total}/${e.inicial}/${e.final} app ${p.fuzzySum}/${p.cls}/${p.final}`);
  }
  assert.deepEqual(bad, [], `${bad.length}/${n} divergências:\n` + bad.slice(0, 8).join('\n'));
});

test('B-04 domínio sobreposto (Físico+Visual → D3): um único mínimo, sem duplicar atividades nem somatórios; ordem principal/segundo irrelevante para o Fuzzy', () => {
  const ov = full(100); ov['3.6'] = 50; // gatilho no D3 (relevante aos dois)
  const ab = run('18-59', 'FISICO', 'VISUAL', [ov, ov], { emblematic: false });
  const ba = run('18-59', 'VISUAL', 'FISICO', [ov, ov]);
  assert.equal(ab.fuzzySum, ba.fuzzySum);
  const c = api.calcScores(); // do último run (VISUAL principal)
  const m = api.matrizFuzzyModel();
  const ids = m.dominios.flatMap(d => d.linhas.map(l => l.id));
  assert.equal(new Set(ids).size, ids.length, 'nenhuma atividade duplicada na matriz');
  assert.equal(m.dominios.reduce((s, d) => s + d.sub[1].discFuzzy, 0), c.av[1].fuzzySum, 'soma dos subtotais == soma final (sem dupla contagem)');
  const d3 = m.dominios.find(d => d.dominio === 3);
  assert.ok(d3.linhas.every(l => l.f1 === 50), 'D3 revalorizado uma vez para o seu mínimo (50)');
  assert.deepEqual(J(d3.impedimentos[1].map(i => i.tipo).sort()), ['C1', 'C3'], 'D3 é relevante aos dois impedimentos');
  // 18-59: 8 atividades disc. em D5? soma Fuzzy = mínimo do domínio × nº de discriminantes (cada domínio uma vez)
  const nd = d3.sub[1].nDisc;
  assert.equal(d3.sub[1].discFuzzy, 50 * nd);
});

test('B-05 sem efeito em cascata: cada impedimento usa as pontuações ORIGINAIS (nunca as já revalorizadas pelo outro)', () => {
  // Físico principal (D3,D4) com emblemática dispara D3/D4. Visual (D3,D5) sem gatilho próprio:
  // D3 tem 100 e 75 (não é "todas 75"), D5 tem 100 e 75 (não é "todas 75"). Se D3 já revalorizado (todas 75) valesse como entrada, "todas 75" dispararia o Visual e D5 iria a 75.
  const a = full(100);
  api.IFBRM[2].items.forEach((it, i) => { const k = it.id === 'i66' ? '6.7' : it.id === 'i67' ? '6.8' : it.id[1] + '.' + it.id.slice(2); a[k] = i === 0 ? 75 : 100; });
  api.IFBRM[4].items.forEach((it, i) => { const k = it.id[1] + '.' + it.id.slice(2); a[k] = i === 0 ? 75 : 100; });
  const p = run('18-59', 'FISICO', 'VISUAL', [a, a], { emblematic: true });
  const e = ref('18-59', 'FISICO', 'VISUAL', [a, a], { emblematic: true });
  assert.equal(p.fuzzySum, e.total);
  const m = api.matrizFuzzyModel();
  const d3 = m.dominios.find(d => d.dominio === 3), d5 = m.dominios.find(d => d.dominio === 5);
  assert.ok(d3.linhas.every(l => l.f1 === 75), 'D3 revalorizado ao seu mínimo original (75) pelo Físico emblemático');
  assert.ok(d5.linhas.some(l => l.f1 === 100), 'D5 não é revalorizado: o Visual não disparou (sem cascata)');
  assert.equal(d5.acionado[1], false);
});

test('B-06 independência entre avaliadores com dois impedimentos', () => {
  const a1 = { ...full(100), '5.6': 50 }, a2 = full(100);
  const p = run('18-59', 'FISICO', 'VISUAL', [a1, a2]);
  const c = api.calcScores();
  assert.ok(c.av[1].fuzzySum < c.av[1].rawSum);
  assert.equal(c.av[2].fuzzySum, c.av[2].rawSum);
  assert.equal(p.fuzzySum, ref('18-59', 'FISICO', 'VISUAL', [a1, a2]).total);
});

test('B-07 motivos e domínios relevantes por impedimento, com papel (principal/segundo)', () => {
  const a = { ...full(100), '5.6': 50 };
  run('18-59', 'FISICO', 'VISUAL', [a, a], { secondaryNoHelp: true });
  const m = api.matrizFuzzyModel();
  assert.deepEqual(J(m.impedimentos), { principal: 'Físico', segundo: 'Visual' });
  assert.equal(m.relevantes.length, 2);
  assert.match(m.relevantes[0], /^Impedimento principal Físico: D3 Mobilidade e D4 Cuidados pessoais$/);
  assert.match(m.relevantes[1], /^Segundo impedimento Visual: D3 Mobilidade e D5 Vida doméstica$/);
  assert.match(m.motivos[1][0], /^Impedimento principal Físico .*NÃO acionado/);
  assert.match(m.motivos[1][1], /^Segundo impedimento Visual .*ACIONADO por pontuação 25 ou 50 em atividade do domínio relevante D5; indisponibilidade de auxílio de terceiros: não dispõe do auxílio de terceiros sempre que necessário\.$/);
});
