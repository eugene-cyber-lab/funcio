'use strict';
// CP-04 rodada 3 (bloco B, D-088): 32 textos (i12, i15, i66, i72 × 4 níveis × GUIDE e descs) aprovados pelo responsável
// médico-pericial. Garante: literalidade dos 32; preservação dos 424 demais (inclui os 30 da rodada 2); 228 combinações;
// identificadores; equivalência numérica do motor (6.000 cenários) e hash das estruturas/funções do motor.
// Execução: node --test tests/ifbrm-cp04c-textos.test.cjs   (não precisa de Playwright)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const APP = process.env.IFBRM_APP || path.join(__dirname, '..', 'app.html');
const html = fs.readFileSync(APP, 'utf8');
const SH = s => crypto.createHash('sha256').update(s).digest('hex');
const L = [100, 75, 50, 25], NOTE = ' ⚠️', NOTA_I12 = ' Quando a utilização funcional da audição', NOTA_I11 = ' Quando a utilização funcional da visão';

// Extrai os 456 campos; a nota editorial "⚠️ …" que algumas strings de GUIDE trazem após o nível 25 é separada (não é critério).
function extrair() {
  const o = {}, notas = {};
  const g = html.slice(html.indexOf('const GUIDE={'), html.indexOf('// IFBRM — 7 DOM'));
  for (const m of g.matchAll(/^  (i\d\d):'([^'\n]*)'/gm)) {
    const s = m[2];
    for (const n of L) {
      const mk = '<strong>' + n + '</strong> → ', a = s.indexOf(mk); if (a < 0) continue;
      const b = L.filter(x => x < n).map(x => s.indexOf(' <strong>' + x + '</strong>', a)).find(x => x > 0);
      let v = s.slice(a + mk.length, b > 0 ? b : undefined); let w = v.indexOf(NOTE); if (w < 0) w = v.indexOf(NOTA_I12); if (w < 0) w = v.indexOf(NOTA_I11);
      if (w >= 0) { notas[`${m[1]}.GUIDE.${n}`] = v.slice(w + 1); v = v.slice(0, w); }
      o[`${m[1]}.GUIDE.${n}`] = v;
    }
  }
  const d = html.slice(html.indexOf('const IFBRM=['), html.indexOf('const DISC='));
  for (const m of d.matchAll(/\{id:'(i\d\d)',label:[^\n]*?descs:\{([^\n]*?)\}\}/g))
    for (const x of m[2].matchAll(/(?:^|,)(\d+):'([^']*)'/g)) o[`${m[1]}.descs.${x[1]}`] = x[2];
  return { T: o, notas };
}
const { T, notas } = extrair();

const B = {
  i12: {
    G: { 100: 'Percebe e reconhece sons de forma independente.', 75: 'Utiliza recursos ou adaptações para ouvir sem auxílio de terceiros.', 50: 'Percebe sons com auxílio de terceiros.', 25: 'Não utiliza a audição de forma funcional.' },
    D: { 100: 'Percebe, discrimina e reconhece estímulos sonoros de forma independente, sem necessidade de auxílio ou adaptação relevante.', 75: 'Percebe e reconhece estímulos sonoros sem auxílio de terceiros, utilizando tecnologia assistiva, adaptações ambientais ou estratégias compensatórias necessárias.', 50: 'Percebe e reconhece estímulos sonoros, necessitando de intervenção de terceiros para tornar funcional a utilização da audição.', 25: 'Não apresenta utilização funcional da audição, ou apresenta percepção sonora mínima ou não funcional, mesmo com auxílio ou recursos disponíveis.' },
  },
  i15: {
    G: { 100: 'Mantém a atenção de forma independente.', 75: 'Mantém a atenção com estratégias próprias ou adaptações.', 50: 'Mantém a atenção, necessitando de direcionamento, supervisão ou redirecionamento de terceiros.', 25: 'Não consegue direcionar ou manter a atenção de forma funcional.' },
    D: { 100: 'Direciona e mantém a atenção em estímulos específicos, desligando-se de fatores que distraem, de forma independente e compatível com a faixa etária.', 75: 'Direciona e mantém a atenção sem auxílio de terceiros, utilizando recursos, adaptações ambientais, pausas ou estratégias compensatórias necessárias.', 50: 'Concentra a atenção em estímulos específicos, necessitando de direcionamento, supervisão ou redirecionamento de terceiros para iniciar ou manter o foco e desligar-se de fatores que distraem.', 25: 'Não direciona ou mantém a atenção de forma funcional, ou apresenta desempenho mínimo, mesmo com orientação, supervisão ou redirecionamento de terceiros.' },
  },
  i66: {
    G: { 100: 'Mantém-se e progride no trabalho remunerado de forma independente.', 75: 'Mantém-se no trabalho com recursos ou adaptações funcionais.', 50: 'Mantém-se no trabalho remunerado, necessitando de auxílio, orientação, supervisão ou mediação de terceiros.', 25: 'Não realiza funcionalmente as atividades necessárias à manutenção do trabalho remunerado.' },
    D: { 100: 'Planeja e realiza as tarefas demandadas, cumpre prazos e metas e conduz sua trajetória profissional de forma independente.', 75: 'Realiza as atividades necessárias à manutenção e progressão no trabalho remunerado sem auxílio de terceiros, utilizando recursos, adaptações ou estratégias compensatórias necessárias.', 50: 'Executa etapas das tarefas, necessitando de auxílio, orientação, supervisão ou mediação de terceiros para planejar, cumprir prazos e metas ou manter-se e progredir no trabalho remunerado.', 25: 'Não realiza funcionalmente as atividades necessárias à manutenção ou progressão no trabalho remunerado, ou apresenta participação mínima, dependendo essencialmente de terceiros.' },
  },
  i72: {
    G: { 100: 'Estabelece e mantém relações familiares de forma independente.', 75: 'Mantém relações familiares utilizando estratégias próprias.', 50: 'Participa das relações familiares, necessitando de orientação, supervisão ou mediação de terceiros.', 25: 'Não participa funcionalmente das relações familiares ou apresenta participação mínima.' },
    D: { 100: 'Estabelece e mantém relações com familiares ou pessoas próximas e participa da rotina familiar de forma independente, compatível com a faixa etária.', 75: 'Participa das relações e da rotina familiar sem auxílio de terceiros, utilizando estratégias compensatórias ou necessitando de maior esforço funcional.', 50: 'Participa da rotina e das relações familiares, necessitando de auxílio, orientação ou mediação de terceiros para estabelecer ou manter vínculos e a convivência.', 25: 'Apresenta participação ausente, mínima ou não funcional nas relações e na rotina familiar, dependendo essencialmente da intervenção de terceiros.' },
  },
};
const APROVADOS = {};
for (const [id, v] of Object.entries(B)) for (const n of L) { APROVADOS[`${id}.GUIDE.${n}`] = v.G[n]; APROVADOS[`${id}.descs.${n}`] = v.D[n]; }

// Os 30 textos da rodada 2 são lidos do teste dessa rodada (fonte única).
const R2 = {};
for (const m of fs.readFileSync(path.join(__dirname, 'ifbrm-cp04b-textos.test.cjs'), 'utf8').matchAll(/^  '(i\d\d\.(?:GUIDE|descs)\.\d+)': '(.*)',$/gm)) R2[m[1]] = m[2];

// Constantes congeladas na baseline 7119ab7 (app.html 92bfaaf3…)
const HASH_424_FORA_DO_ESCOPO = 'dac10fd1e09b6178a000b0dbd7b78eaa05bc0a2636971e614cd27395ba0619c4'; // rebase: i13/i19 nível 75 (tempo muito superior; esforço aumentado), conferido nas fichas V3
const HASH_NOTAS_EDITORIAIS = '144a5e4d2fa432a21599a891b9044d18a8b498cb5e74059750a69370d4e0e104';
const HASH_IDS = '7f5d23e884067b6b6ecd784b15ad49abdb00e94cbeb0423cf1c07c9e796373f0';
const HASH_MOTOR = 'fc334b4d656118dad9d995b9cc3012e7526b675de9290b596fc8e2e3f9a8cc62';
const HASH_6000 = '3561859657583187c0729565fcb8c18c2f0963f53c42883e3b77e3ad989a79d3';

test('CP04c-01 os 32 textos aprovados estão no app, literais', () => {
  assert.equal(Object.keys(APROVADOS).length, 32);
  for (const [k, v] of Object.entries(APROVADOS)) assert.equal(T[k], v, k);
});
test('CP04c-02 preservação: 424 campos fora do escopo (hash) e os 30 da rodada 2 literais', () => {
  const rest = Object.keys(T).filter(k => !(k in APROVADOS)).sort();
  assert.equal(rest.length, 424);
  assert.equal(SH(rest.map(k => k + '=' + T[k]).join('\n')), HASH_424_FORA_DO_ESCOPO);
  assert.equal(Object.keys(R2).length, 30);
  for (const [k, v] of Object.entries(R2)) { assert.ok(!(k in APROVADOS), k); assert.equal(T[k], v, k); }
});
test('CP04c-03 228 combinações (57 atividades × 4 níveis) e 456 campos GUIDE/descs', () => {
  assert.equal(Object.keys(T).length, 456);
  const ids = new Set(Object.keys(T).map(k => k.split('.')[0]));
  assert.equal(ids.size, 57);
  let comb = 0;
  for (const id of ids) for (const n of L) { assert.ok(T[`${id}.GUIDE.${n}`] && T[`${id}.descs.${n}`], `${id}.${n}`); comb++; }
  assert.equal(comb, 228);
});
test('CP04c-04 identificadores internos (id|rótulo|código CIF das 57 atividades) inalterados; i66 mantém numeração 6.7', () => {
  const { load } = require('./ifbrm-conformance/scripts/prod_harness.cjs');
  const api = load(APP), ids = api.IFBRM.flatMap(d => d.items.map(i => i.id + '|' + i.label + '|' + i.code));
  assert.equal(ids.length, 57);
  assert.equal(SH(ids.join('\n')), HASH_IDS);
  for (const x of ['i12|1.2 Ouvir|d115', 'i15|1.5 Concentrar atenção|d160', 'i66|6.7 Manter / progredir|d845', 'i72|7.2 Relações familiares|d760']) assert.ok(ids.includes(x), x);
});
test('CP04c-05 notas após o nível 25: i64 preservada; i11 e i12 com as notas aprovadas em 2026-12-03', () => {
  assert.equal(SH(JSON.stringify(notas)), HASH_NOTAS_EDITORIAIS);
  assert.equal(notas['i12.GUIDE.25'], 'Quando a utilização funcional da audição depende de tecnologia assistiva, sem necessidade de auxílio de terceiros, atribuem-se 75 pontos.');
  assert.equal(notas['i11.GUIDE.25'], 'Quando a utilização funcional da visão depende de tecnologia assistiva, sem necessidade de auxílio de terceiros, atribuem-se 75 pontos.');
});
test('CP04c-06 diretrizes: 50 sem "constante"; 25 sem ausência absoluta; 75 sem termos vedados (não regride T-TXT-02)', () => {
  const RX75 = /suporte (familiar|de familiar|terap|técnico)|apoio terap|terapia|curatela|supervis|acompanhante|mediaç/i;
  for (const [k, v] of Object.entries(APROVADOS)) {
    if (k.endsWith('.50')) assert.doesNotMatch(v, /constante/i, k);
    if (k.endsWith('.25')) assert.doesNotMatch(v, /integralmente|nenhuma|\bnada\b|totalmente/i, k);
    if (k.endsWith('.75')) assert.doesNotMatch(v, RX75, k);
  }
});
test('CP04c-07 equivalência de motor: hash das estruturas e funções (sem textos) e dos 6.000 cenários idênticos à baseline', () => {
  const H = require('./ifbrm-conformance/scripts/prod_harness.cjs'), R = require('./ifbrm-conformance/reference/ref_engine.cjs');
  const api = H.load(APP), eng = {};
  for (const k of Object.keys(api).sort()) { if (k === 'S') continue; const v = api[k]; eng[k] = typeof v === 'function' ? v.toString() : JSON.stringify(k === 'IFBRM' ? v.map(d => ({ ...d, items: d.items.map(({ descs, ...r }) => r) })) : v); }
  assert.equal(SH(JSON.stringify(eng)), HASH_MOTOR);
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const r = rng(20261203), V = [25, 50, 75, 100], bands = ['0-4', '5-10', '11-17', '18-59', '60+'], types = ['FISICO', 'AUDITIVO', 'VISUAL', 'INTELECTUAL', 'MENTAL', null], out = [];
  for (let i = 0; i < 6000; i++) {
    const band = bands[i % 5], type = types[Math.floor(r() * 6)];
    const mk = () => Object.fromEntries(R.ALL.map(k => [k, V[Math.floor(r() * 4)]]));
    out.push(H.run(api, { band, type, answers: [mk(), mk()], emblematic: r() < .2, noHelp: r() < .2 }));
  }
  assert.equal(out.length, 6000);
  assert.equal(SH(JSON.stringify(out)), HASH_6000);
});
test('CP04d-01 padrões corrigidos na conferência dos 228 critérios não voltam (25 sem ausência absoluta; 75 sem apoio humano)', () => {
  for (const [k, v] of Object.entries(T)) {
    if (k.endsWith('.25')) assert.doesNotMatch(v, /integralmente|sem (ajuda|assistência) integral|Incontinente/, k);
    if (k.endsWith('.75')) assert.doesNotMatch(v, /intermediário|suporte administrativo|transferência assistida|sequenciamento assistido|intérprete/i, k);
  }
  assert.match(T['i27.descs.75'], /sem auxílio de terceiros/);
  assert.match(T['i19.descs.100'], /em sequência ou simultaneamente/);
});
