'use strict';
// Fase 4, etapa C (D-077, D-078): idade efetiva (anos e meses), aplicabilidade por idade mínima documentada, conjunto discriminante × régua e completude.
// Esperado = motor de referência independente (ref_engine.cjs). Execução: node --test tests/ifbrm-idade-completude.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const R = require('./ifbrm-conformance/reference/ref_engine.cjs');
const H = require('./ifbrm-conformance/scripts/prod_harness.cjs');
const api = H.load(path.join(__dirname, '..', 'app.html'));
const J = x => JSON.parse(JSON.stringify(x));
const full = v => Object.fromEntries(R.ALL.map(k => [k, v]));
const idade = m => ({ anos: Math.floor(m / 12), meses: m % 12 });
const keyOf = id => id === 'i67' ? '6.8' : id === 'i66' ? '6.7' : id[1] + '.' + id.slice(2);
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// respostas válidas só para as atividades aplicáveis à idade (m meses)
const answersFor = (m, v) => Object.fromEntries(R.ALL.filter(k => m / 12 >= R.minYears(k)).map(k => [k, typeof v === 'function' ? v() : v]));

test('C-01 idades mínimas do app (meses) == V3 (fichas) com GTI para as 14 sem ficha, nas 57 atividades', () => {
  const bad = [];
  for (const k of R.ALL) { const exp = Math.round(R.minYears(k) * 12), got = api.ITEM_MIN_MONTHS[H.toAppId(k)]; if (exp !== got) bad.push(`${k}: doc=${exp}m app=${got}`); }
  assert.deepEqual(bad, []);
  assert.equal(Object.keys(api.ITEM_MIN_MONTHS).length, 57);
});

test('C-02 faixa da régua derivada da idade efetiva: fronteiras 4a11m/5a0m, 10a11m/11a0m, 17a11m/18a0m, 59a11m/60a0m; idade inválida = sem idade', () => {
  const f = m => api.faixaDeIdade(m);
  assert.deepEqual([f(0), f(59), f(60), f(131), f(132), f(215), f(216), f(719), f(720)], ['0-4', '0-4', '5-10', '5-10', '11-17', '11-17', '18-59', '18-59', '60+']);
  for (const [a, m] of [[-1, 0], [121, 0], [3.5, 0], ['x', 0], [5, 12], [5, -1], ['', 0], [undefined, 0]]) {
    api.S.data = { idade_anos: a, idade_meses: m }; assert.equal(api.idadeEfetiva(), null, JSON.stringify([a, m]));
  }
  api.S.data = { idade_anos: 7 }; assert.deepEqual(J(api.idadeEfetiva()), { anos: 7, meses: 0, total: 84 }, 'meses em branco = 0');
});

test('C-03 não exige data de nascimento (nem campo de nascimento na interface)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'app.html'), 'utf8');
  assert.doesNotMatch(html, /<input[^>]*type="date"|dt_nasc|data_nasc|\bnasc_|birthdate/i);
  assert.ok(!Object.keys(api.S.data).some(k => /nasc/i.test(k)));
  api.S.data = { idade_anos: 30 }; api.S.scoreCache = null;
  assert.equal(api.calcScores().faixa, '18-59');
});

test('C-04 o app == referência em 0a0m..90a11m (aplicáveis, discriminantes aplicáveis, conjunto validado, faixa)', () => {
  const bad = [];
  for (let m = 0; m < 91 * 12; m += 1) {
    api.S.data = { idade_anos: Math.floor(m / 12), idade_meses: m % 12 }; api.S.scoreCache = null;
    const c = api.calcScores(), band = R.bandOfYears(m / 12);
    const aplic = R.ALL.filter(k => m / 12 >= R.minYears(k)).length;
    const discFull = R.ALL.filter(k => R.isDisc(k, band)).length, discApl = R.ALL.filter(k => R.isDisc(k, band) && m / 12 >= R.minYears(k)).length;
    if (c.faixa !== band || c.completude.aplicaveis !== aplic || c.conjunto.validados !== discFull || c.conjunto.aplicaveis !== discApl || c.conjunto.validado !== (discApl === discFull))
      bad.push(`${m}m: faixa ${c.faixa}/${band} aplic ${c.completude.aplicaveis}/${aplic} disc ${c.conjunto.aplicaveis}/${discApl} de ${c.conjunto.validados}/${discFull}`);
  }
  assert.deepEqual(bad, [], bad.slice(0, 6).join('\n'));
});

test('C-05 conjunto reduzido: avalia, apresenta a pontuação e NÃO emite classificação (sem régua própria, normalização ou extrapolação)', () => {
  // 2 anos (0–4): 14 discriminantes na régua, só 8 aplicáveis (V3/GTI)
  for (const v of [25, 50, 75, 100]) {
    const r = H.run(api, { band: '0-4', idade: idade(24), type: 'FISICO', answers: [answersFor(24, v), answersFor(24, v)] });
    assert.equal(r.faixa, '0-4');
    assert.equal(r.completo, true, 'avaliação completa (todas as aplicáveis pontuadas)');
    assert.equal(r.conjunto.validado, false);
    assert.equal(r.conjunto.aplicaveis, 8);
    assert.equal(r.conjunto.validados, 14);
    assert.equal(r.classificavel, false);
    assert.equal(r.cls, null); assert.equal(r.final, null);
    assert.ok(Number.isFinite(r.fuzzySum) && r.fuzzySum > 0 && Number.isFinite(r.rawSum), 'pontuação apresentada');
  }
  assert.deepEqual(J(api.calcScores().conjunto.ausentes).sort(), J(api.DISC['0-4'].filter(id => 24 < api.ITEM_MIN_MONTHS[id])).sort());
});

test('C-06 conjunto completo aplicável (ex.: 4a11m, 30a, 70a): classifica exatamente como a referência, mesmo valor da régua da faixa', () => {
  for (const m of [59, 131, 215, 360, 840]) {
    const a = { ...answersFor(m, 100) }; const ks = Object.keys(a); a[ks[3]] = 50; a[ks[10]] = 25;
    const r = H.run(api, { band: R.bandOfYears(m / 12), idade: idade(m), type: 'FISICO', answers: [a, a] });
    const e = R.evaluate({ ageYears: m / 12, type: 'FISICO', answers: [a, a] });
    if (e.status !== 'OK') { assert.equal(r.classificavel, false, `${m}m`); continue; }
    assert.equal(r.classificavel, true, `${m}m`); assert.equal(r.fuzzySum, e.total); assert.equal(r.cls, e.inicial); assert.equal(r.final, e.final);
  }
});

test('C-07 conformidade em massa por idade efetiva (4.000 cenários, idades aleatórias em meses): classificável ⇔ referência OK; somas e classes iguais', () => {
  const r = rng(20261204), bad = []; let ok = 0, recusados = 0;
  const pick = () => { const x = r(); return x < 0.55 ? 100 : x < 0.75 ? 75 : x < 0.9 ? 50 : 25; };
  for (let i = 0; i < 4000; i++) {
    const m = Math.floor(r() * 91 * 12), type = R.TYPES[Math.floor(r() * 5)];
    const ans = [answersFor(m, pick), answersFor(m, pick)];
    const e = R.evaluate({ ageYears: m / 12, type, answers: ans });
    const p = H.run(api, { band: R.bandOfYears(m / 12), idade: idade(m), type, answers: ans });
    if (e.status === 'OK') { ok++; if (!p.classificavel || e.total !== p.fuzzySum || e.inicial !== p.cls || e.final !== p.final) bad.push(`${m}m/${type}: ref ${e.total}/${e.inicial}/${e.final} app ${p.fuzzySum}/${p.cls}/${p.final}/${p.classificavel}`); }
    else { recusados++; if (p.classificavel || p.cls !== null) bad.push(`${m}m/${type}: ref RECUSADO (${e.reasons[0]}) app classificou ${p.cls}`); }
  }
  assert.ok(ok > 500 && recusados > 500, `cobertura: ${ok} OK / ${recusados} recusados`);
  assert.deepEqual(bad, [], bad.slice(0, 6).join('\n'));
});

test('C-08 completude: não aplicável, não respondida, não discriminante e inválida são categorias distintas; valores válidos 25/50/75/100 preservados', () => {
  const band = '18-59', m = 30 * 12;
  const a1 = answersFor(m, 100), a2 = answersFor(m, 75);
  delete a1['4.1'];            // não respondida (4.1 é não discriminante em 18–59)
  a2['5.6'] = 60;              // inválida (discriminante)
  a2['4.2'] = 'x';             // inválida (não discriminante)
  const p = H.run(api, { band, idade: idade(m), type: 'FISICO', answers: [a1, a2] });
  const c = p.completude;
  assert.deepEqual(J(c.av[1].naoRespondidas), ['i41']);
  assert.deepEqual(J(c.av[1].invalidas), []);
  assert.deepEqual(J(c.av[2].naoRespondidas), []);
  assert.deepEqual(J(c.av[2].invalidas).sort(), ['i42', 'i56']);
  assert.equal(c.aplicaveis, 57); assert.deepEqual(J(c.naoAplicaveis), []);
  assert.ok(c.naoDiscriminantes.includes('i41') && !c.naoDiscriminantes.includes('i56'));
  assert.equal(p.completo, false); assert.equal(p.cls, null);
  // valores válidos (25/50/75/100) preservados nas notas originais
  for (const v of [25, 50, 75, 100]) {
    H.run(api, { band, idade: idade(m), type: 'FISICO', answers: [answersFor(m, v), answersFor(m, v)] });
    assert.ok(api.calcScores().av[1].matriz.every(r => r.original === v), `original ${v} preservado`);
  }
  // não aplicável por idade: não exigida e não conta (0a: sem nada aplicável além das de 3 meses)
  const kid = H.run(api, { band: '0-4', idade: idade(6), type: 'FISICO', answers: [answersFor(6, 100), answersFor(6, 100)] });
  assert.ok(kid.completude.naoAplicaveis.length > 40 && kid.completo === true);
  // valor residual em atividade não aplicável é ignorado
  const lixo = { ...answersFor(6, 100), '7.5': 25 };
  const k2 = H.run(api, { band: '0-4', idade: idade(6), type: 'FISICO', answers: [lixo, lixo] });
  assert.equal(k2.fuzzySum, kid.fuzzySum);
});

test('C-09 completa só com TODAS as aplicáveis pontuadas pelos dois avaliadores (um avaliador incompleto bloqueia)', () => {
  const m = 30 * 12, a = answersFor(m, 100), b = { ...a }; delete b['7.1'];
  assert.equal(H.run(api, { band: '18-59', idade: idade(m), type: 'FISICO', answers: [a, a] }).completo, true);
  const p = H.run(api, { band: '18-59', idade: idade(m), type: 'FISICO', answers: [a, b] });
  assert.equal(p.completo, false); assert.equal(p.cls, null);
  assert.deepEqual(J(p.completude.av[2].naoRespondidas), ['i71']);
});

test('C-10 ponderação ignora atividade-chave não aplicável à idade (sem valores residuais)', () => {
  // chave i79 (7.9, 16 anos) do Intelectual 18–59 aplicável aos 30 anos; residual em chave NÃO aplicável (i75 aos 17 anos) é ignorado
  api.S.data = { idade_anos: 17, idade_meses: 0, C1: true }; api.S.scoreCache = null;
  assert.equal(api.itemAplicaAtual('i75'), false);
  assert.equal(api.itemAplicaAtual('i79'), true);
});

test('C-11 sem idade efetiva (registros anteriores/testes): aplicabilidade pela faixa, como antes (legado preservado)', () => {
  api.S.data = { faixa: '5-10' }; api.S.scoreCache = null;
  assert.equal(api.idadeEfetiva(), null);
  assert.equal(api.faixaAtual(), '5-10');
  for (const id of Object.keys(api.ITEM_MIN_AGE)) assert.equal(api.itemAplicaAtual(id), api.itemApplies(id, '5-10'), id);
});
