'use strict';
// Matriz Original × Fuzzy (D3-A): a matriz é só apresentação do que o MOTOR devolve; aqui se verifica o motor
// (av[n].matriz / subtotais / fuzzyInfo) e o modelo de apresentação, sem DOM. Execução: node --test tests/ifbrm-matriz-fuzzy.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const H = require('./ifbrm-conformance/scripts/prod_harness.cjs');
const api = H.load(path.join(__dirname, '..', 'app.html'));
const { S } = api;

// Faixa 0–4: D3 e D4 (relevantes do tipo Físico) têm atividades discriminantes E não discriminantes, e D3 tem atividades não aplicáveis.
const BAND = '0-4';
const J = x => JSON.parse(JSON.stringify(x)); // objetos do contexto vm não são reference-equal
const itemsOf = (band, dom) => api.IFBRM[dom - 1].items.filter(it => api.itemApplies(it.id, band)); // dom 1..7
const discOf = (band, dom) => itemsOf(band, dom).filter(it => api.isDisc(it.id, band));
const ndOf = (band, dom) => itemsOf(band, dom).filter(it => !api.isDisc(it.id, band));

// Monta S.data: todas as atividades APLICÁVEIS recebem `base` nos dois avaliadores; `ov1`/`ov2` sobrescrevem por id.
function setup({ band = BAND, tipo = 'C1', base = 100, ov1 = {}, ov2 = {}, flags = {}, b1 = base, b2 = base } = {}) {
  S.data = { faixa: band }; S.scoreCache = null;
  if (tipo) S.data[tipo] = true;
  Object.assign(S.data, flags);
  api.IFBRM.forEach(d => d.items.forEach(it => {
    if (!api.itemApplies(it.id, band)) return;
    S.data[it.id] = it.id in ov1 ? ov1[it.id] : b1;
    S.data['av2_' + it.id] = it.id in ov2 ? ov2[it.id] : b2;
  }));
  const c = api.calcScores();
  return { c, m: api.matrizFuzzyModel() };
}
const rows = m => m.dominios.flatMap(d => d.linhas);
const rowsOf = (m, dom) => m.dominios.find(d => d.dominio === dom).linhas;
// Tipo físico (C1) => domínios relevantes D3 e D4.

test('M-01 100, 75 e 50 são efetivamente revalorizados para 25 (não basta 25 permanecer 25)', () => {
  for (const v of [100, 75, 50]) {
    const alvo = discOf(BAND, 3)[0].id;
    const { m } = setup({ base: v, ov1: { [alvo]: 25 } });
    const outras = rowsOf(m, 3).filter(r => r.id !== alvo && r.o1 !== null);
    assert.ok(outras.length >= 3);
    for (const r of outras) {
      assert.equal(r.o1, v, `original preservado (${r.oficial})`);
      assert.equal(r.f1, 25, `fuzzy de ${r.oficial} (original ${v}) deve ser 25`);
      assert.equal(r.rev1, true, `${r.oficial} marcado como revalorizado`);
    }
    const a = rowsOf(m, 3).find(r => r.id === alvo);
    assert.equal(a.o1, 25); assert.equal(a.f1, 25); assert.equal(a.rev1, false, '25→25 não é revalorização');
  }
});

test('M-02 atividade NÃO discriminante determina o mínimo do domínio', () => {
  const nd = ndOf(BAND, 3); assert.ok(nd.length > 0, 'D3 tem atividade não discriminante em 18–59');
  const { m, c } = setup({ base: 100, ov1: { [nd[0].id]: 25 } });
  const disc = rowsOf(m, 3).filter(r => r.discriminante);
  assert.ok(disc.length > 0);
  disc.forEach(r => { assert.equal(r.o1, 100); assert.equal(r.f1, 25); assert.equal(r.rev1, true); });
  const sub = rowsOf(m, 3).length && m.dominios.find(d => d.dominio === 3).sub[1];
  assert.equal(sub.discFuzzy, 25 * sub.nDisc);
  assert.equal(sub.discOriginal, 100 * sub.nDisc, 'a nota 25 não discriminante não entra na soma original');
  assert.equal(c.av[1].minScore[2], 25);
});

test('M-03 todas as atividades aplicáveis do domínio relevante são revalorizadas (disc. e não disc.)', () => {
  const alvo = discOf(BAND, 4)[0].id;
  const { m } = setup({ base: 75, ov1: { [alvo]: 50 } });
  const dom = rowsOf(m, 4);
  assert.equal(dom.length, itemsOf(BAND, 4).length, 'matriz traz todas as aplicáveis do domínio');
  dom.forEach(r => { assert.equal(r.f1, 50); assert.equal(r.f2, 75, 'Av2 independente: sem gatilho'); });
});

test('M-04 pontuações originais preservadas, cada uma igual à nota digitada', () => {
  const ov1 = {}; itemsOf(BAND, 3).forEach((it, i) => { ov1[it.id] = [100, 75, 50, 25][i % 4]; });
  const { m } = setup({ base: 100, ov1 });
  rows(m).forEach(r => {
    assert.equal(r.o1, S.data[r.id], `Av1 original ${r.oficial}`);
    assert.equal(r.o2, S.data['av2_' + r.id], `Av2 original ${r.oficial}`);
  });
});

test('M-05 domínios não relevantes permanecem inalterados (C1 só atua em D3 e D4)', () => {
  const alvo = discOf(BAND, 3)[0].id;
  const ov = {}; itemsOf(BAND, 1).forEach((it, i) => { ov[it.id] = i === 0 ? 25 : 100; });
  const { m } = setup({ base: 100, ov1: { ...ov, [alvo]: 25 } });
  [1, 2, 5, 6, 7].forEach(d => rowsOf(m, d).forEach(r => { assert.equal(r.f1, r.o1, `D${d} ${r.oficial}`); assert.equal(r.rev1, false); }));
  // D1 tem nota 25 mas não é domínio relevante de C1: não é revalorizado
  assert.equal(rowsOf(m, 1).filter(r => r.o1 === 100).every(r => r.f1 === 100), true);
});

test('M-06 dois domínios relevantes com mínimos diferentes (D3→25, D4→50)', () => {
  const a3 = discOf(BAND, 3)[0].id, a4 = discOf(BAND, 4)[0].id;
  const { m, c } = setup({ base: 100, ov1: { [a3]: 25, [a4]: 50 } });
  rowsOf(m, 3).forEach(r => assert.equal(r.f1, 25));
  rowsOf(m, 4).forEach(r => assert.equal(r.f1, 50));
  assert.deepEqual(J(c.av[1].minScore), { 2: 25, 3: 50 });
});

test('M-07 atividades NÃO aplicáveis à faixa ficam fora da matriz e do cálculo do mínimo', () => {
  const band = '0-4';
  const nao = api.IFBRM[2].items.filter(it => !api.itemApplies(it.id, band)); // D3 na faixa 0–4
  assert.ok(nao.length > 0, 'D3 tem atividades não aplicáveis aos 0–4');
  const ov = Object.fromEntries(nao.map(it => [it.id, 25]));
  S.data = { faixa: band, C1: true }; S.scoreCache = null;
  api.IFBRM.forEach(d => d.items.forEach(it => { if (api.itemApplies(it.id, band)) { S.data[it.id] = 100; S.data['av2_' + it.id] = 100; } }));
  nao.forEach(it => { S.data[it.id] = 25; S.data['av2_' + it.id] = 25; }); // lixo em atividade não aplicável
  const c = api.calcScores(), m = api.matrizFuzzyModel();
  nao.forEach(it => assert.equal(rows(m).some(r => r.id === it.id), false, `${it.label} não aparece na matriz`));
  assert.deepEqual(J(c.av[1].minScore), {}, 'sem gatilho: 25 em atividade não aplicável é ignorado');
  assert.equal(c.fuzzySum, c.rawSum);
  assert.equal(c.av[1].fuzzyInfo[0].ativado, false);
  void ov;
});

test('M-08 independência entre avaliadores (Fuzzy de um não contamina o outro)', () => {
  const a = discOf(BAND, 3)[0].id;
  let { m, c } = setup({ base: 100, ov1: { [a]: 25 } });
  rowsOf(m, 3).forEach(r => { assert.equal(r.f1, 25); assert.equal(r.o2, 100); assert.equal(r.f2, 100); assert.equal(r.rev2, false); });
  assert.deepEqual(J(c.av[2].minScore), {});
  // inverso: baixa só no Av2
  ({ m, c } = setup({ base: 100, ov2: { [a]: 50 } }));
  rowsOf(m, 3).forEach(r => { assert.equal(r.f1, 100); assert.equal(r.rev1, false); assert.equal(r.f2, 50); });
  // mínimos diferentes por avaliador no mesmo domínio
  ({ m } = setup({ base: 100, ov1: { [a]: 25 }, ov2: { [a]: 50 } }));
  rowsOf(m, 3).forEach(r => { assert.equal(r.f1, 25); assert.equal(r.f2, 50); });
});

test('M-09 Fuzzy acionado SÓ por situação emblemática (sem nota 25/50 e sem "todas 75")', () => {
  const d3 = itemsOf(BAND, 3);
  const ov = { [d3[0].id]: 75 }; // mistura 100 e 75: nenhum gatilho automático
  let { m, c } = setup({ base: 100, ov1: ov, ov2: ov });
  assert.equal(c.av[1].fuzzyInfo[0].ativado, false);
  assert.deepEqual(J(c.av[1].minScore), {}, 'controle: sem emblemática não há revalorização');
  rowsOf(m, 3).forEach(r => assert.equal(r.f1, r.o1));
  ({ m, c } = setup({ base: 100, ov1: ov, ov2: ov, flags: { fz_C1_cad: true } }));
  const fi = c.av[1].fuzzyInfo[0];
  assert.equal(fi.ativado, true); assert.equal(fi.emblematico, true); assert.deepEqual(J(fi.motivosAuto), []);
  assert.deepEqual(J(fi.condicoes), ['fz_C1_cad']);
  rowsOf(m, 3).forEach(r => assert.equal(r.f1, 75, `${r.oficial} revalorizado 100→75 pela emblemática`));
  assert.ok(rowsOf(m, 3).some(r => r.o1 === 100 && r.rev1 === true));
  assert.match(m.motivos[1][0], /^Impedimento principal Físico/);
  assert.match(m.motivos[1][0], /situação emblemática: desloca-se exclusivamente em cadeira de rodas/);
  assert.match(m.motivos[1][0], /D3 e D4/);
});

test('M-10 Fuzzy NÃO acionado sem nenhuma condição de ativação', () => {
  const { m, c } = setup({ base: 100 });
  [1, 2].forEach(n => {
    assert.equal(c.av[n].fuzzyInfo[0].ativado, false);
    assert.match(m.motivos[n][0], /NÃO acionado/);
  });
  rows(m).forEach(r => { assert.equal(r.f1, r.o1); assert.equal(r.f2, r.o2); assert.equal(r.rev1, false); });
  assert.equal(c.fuzzySum, c.rawSum);
  // "todas 75" aciona automaticamente
  const r75 = setup({ base: 75 });
  assert.equal(r75.c.av[1].fuzzyInfo[0].ativado, true);
  assert.deepEqual(J(r75.c.av[1].fuzzyInfo[0].motivosAuto.map(x => x.motivo)), ['todas75', 'todas75']);
});

test('M-11 matriz consistente com o somatório das atividades discriminantes (motor × linhas × subtotais)', () => {
  const ov1 = {}, ov2 = {};
  itemsOf(BAND, 3).forEach((it, i) => { ov1[it.id] = [100, 50, 75][i % 3]; ov2[it.id] = [75, 100, 25][i % 3]; });
  itemsOf(BAND, 4).forEach((it, i) => { ov1[it.id] = [100, 75][i % 2]; });
  itemsOf(BAND, 6).forEach((it, i) => { ov2[it.id] = [50, 100][i % 2]; });
  const { m, c } = setup({ base: 100, ov1, ov2 });
  for (const n of [1, 2]) {
    const k = n === 1 ? ['o1', 'f1'] : ['o2', 'f2'];
    const linhasDisc = rows(m).filter(r => r.discriminante && r[k[0]] !== null);
    assert.equal(linhasDisc.reduce((a, r) => a + r[k[1]], 0), c.av[n].fuzzySum, `Σ linhas disc. Fuzzy = fuzzySum Av${n}`);
    assert.equal(linhasDisc.reduce((a, r) => a + r[k[0]], 0), c.av[n].rawSum, `Σ linhas disc. Original = rawSum Av${n}`);
    assert.equal(m.dominios.reduce((a, d) => a + d.sub[n].discFuzzy, 0), c.av[n].fuzzySum);
    assert.equal(m.dominios.reduce((a, d) => a + d.sub[n].discOriginal, 0), c.av[n].rawSum);
    assert.equal(m.totais[n].fuzzy, c.av[n].fuzzySum); assert.equal(m.totais[n].original, c.av[n].rawSum);
    // informativa nunca entra no somatório final
    const inf = rows(m).filter(r => !r.discriminante && r[k[0]] !== null).reduce((a, r) => a + r[k[1]], 0);
    assert.equal(m.dominios.reduce((a, d) => a + d.sub[n].infFuzzy, 0), inf);
    // cada subtotal por domínio bate com as linhas do domínio
    m.dominios.forEach(d => {
      const ld = d.linhas.filter(r => r.discriminante && r[k[0]] !== null);
      assert.equal(d.sub[n].discFuzzy, ld.reduce((a, r) => a + r[k[1]], 0));
      assert.equal(d.sub[n].nDisc, ld.length);
    });
  }
  assert.equal(c.fuzzySum, c.av[1].fuzzySum + c.av[2].fuzzySum);
});

test('M-12 legenda metodológica e versão no modelo', () => {
  const { m } = setup({ base: 100 });
  assert.equal(m.txt.legendaND, 'Atividade não discriminante: não integra diretamente o somatório final, mas pode influenciar a revalorização pelo Fuzzy.');
  assert.equal(m.metodo.versao, 'funcio_v3_2av_r1');
  assert.doesNotMatch(JSON.stringify(m.txt), /\(informativa\)/);
});

test('M-13 identificador oficial = numeração do instrumento (6.7/6.8 e não o id interno)', () => {
  const { m } = setup({ base: 100, band: '18-59' });
  const ids = rows(m).map(r => r.oficial);
  assert.ok(ids.includes('6.7') && ids.includes('6.8'));
  assert.ok(!ids.includes('i66'));
  assert.equal(rows(m).find(r => r.id === 'i11').oficial, '1.1');
  assert.equal(rows(m).find(r => r.id === 'i11').nome, 'Observar');
});

test('M-14 motivos rastreáveis: 25|50, todas 75, emblemática e auxílio de terceiros são distintos; sem inferência extra', () => {
  const alvo = discOf(BAND, 3)[0].id;
  let { m } = setup({ base: 100, ov1: { [alvo]: 50 } });
  assert.match(m.motivos[1][0], /pontuação 25 ou 50 em atividade do domínio relevante D3/);
  assert.doesNotMatch(m.motivos[1][0], /emblemática|auxílio de terceiros/);
  ({ m } = setup({ base: 75 }));
  assert.match(m.motivos[1][0], /todas as atividades aplicáveis do domínio relevante D3 pontuadas com 75/);
  assert.match(m.motivos[1][0], /todas as atividades aplicáveis do domínio relevante D4 pontuadas com 75/);
  ({ m } = setup({ base: 100, flags: { fz_C1_nohelp: true } }));
  assert.match(m.motivos[1][0], /indisponibilidade de auxílio de terceiros: não dispõe do auxílio de terceiros sempre que necessário/);
  assert.doesNotMatch(m.motivos[1][0], /situação emblemática/, 'auxílio de terceiros não é rotulado como emblemática');
  ({ m } = setup({ base: 100, flags: { fz_C1_cad: true, fz_C1_nohelp: true } }));
  assert.match(m.motivos[1][0], /situação emblemática: desloca-se exclusivamente em cadeira de rodas; indisponibilidade de auxílio de terceiros/);
  ({ m } = setup({ base: 100 }));
  assert.match(m.motivos[1][0], /NÃO acionado/);
  assert.doesNotMatch(JSON.stringify(m.motivos), /grave|incapaz|dependente/i);
});

test('M-15 nomenclatura oficial dos 7 domínios e terminologia única das não discriminantes', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(path.join(__dirname, '..', 'app.html'), 'utf8');
  const oficial = api.IFBRM.map(d => d.dom.replace(/^\d+\.\s*/, ''));
  assert.deepEqual(J(api.DOM_OFICIAL), J(oficial));
  assert.equal(oficial.length, 7);
  for (const velho of ['Aprendizagem e Conhecimento', 'Educação e Trabalho', 'Relações e Vida Social', 'Relações Sociais', 'Cuidados Pessoais', 'Vida Doméstica'])
    assert.ok(!html.includes(velho), `nome não oficial removido: ${velho}`);
  for (const frase of ['(informativa)', 'meramente informativa', 'Informativa nesta faixa', 'não entra na pontuação'])
    assert.ok(!html.includes(frase), `afirmação removida: ${frase}`);
});
