'use strict';
// CP-04 rodada 2 (D-086): os 30 textos aprovados pelo responsável médico-pericial (conferidos no Volume 3) e a
// garantia de que nada mais mudou (hash dos demais campos) nem o motor (hash das regras).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const APP = process.env.IFBRM_APP || path.join(__dirname, '..', 'app.html');
const html = fs.readFileSync(APP, 'utf8');
function texts() {
  const o = {}, L = [100, 75, 50, 25];
  const g = html.slice(html.indexOf('const GUIDE={'), html.indexOf('// IFBRM — 7 DOM'));
  for (const m of g.matchAll(/^  (i\d\d):'([^'\n]*)'/gm)) {
    const s = m[2];
    for (const n of L) {
      const mk = '<strong>' + n + '</strong> → ', a = s.indexOf(mk); if (a < 0) continue;
      const b = L.filter(x => x < n).map(x => s.indexOf(' <strong>' + x + '</strong>', a)).find(x => x > 0);
      o[`${m[1]}.GUIDE.${n}`] = s.slice(a + mk.length, b > 0 ? b : undefined);
    }
  }
  const d = html.slice(html.indexOf('const IFBRM=['), html.indexOf('const DISC='));
  for (const m of d.matchAll(/\{id:'(i\d\d)',label:[^\n]*?descs:\{([^\n]*?)\}\}/g))
    for (const x of m[2].matchAll(/(?:^|,)(\d+):'([^']*)'/g)) o[`${m[1]}.descs.${x[1]}`] = x[2];
  return o;
}
const T = texts();
const APROVADOS = {
  'i16.descs.75': 'Resolve problemas sem auxílio de terceiros, utilizando recursos ou estratégias compensatórias, ou necessitando de maior tempo ou esforço.',
  'i18.descs.75': 'Realiza a tarefa sem auxílio de terceiros, utilizando recursos, adaptações ambientais ou estratégias compensatórias, ou necessitando de maior tempo ou esforço.',
  'i78.GUIDE.75': 'Regula emoções autonomamente, utilizando estratégias compensatórias ou rotina estruturada.',
  'i78.descs.75': 'Regula emoções e comportamento sem auxílio de terceiros, utilizando estratégias de autorregulação, necessitando de maior tempo ou esforço, ou restringindo determinados contextos.',
  'i36.GUIDE.50': 'Desloca-se fora de casa com auxílio ou supervisão de terceiros.',
  'i36.descs.50': 'Participa do deslocamento externo, necessitando de auxílio físico, guia, orientação, supervisão ou mediação de terceiros para realizar o percurso com segurança.',
  'i37.GUIDE.50': 'Utiliza transporte coletivo com auxílio ou supervisão de terceiros.',
  'i37.descs.50': 'Participa da utilização do transporte coletivo, necessitando de auxílio físico, orientação, supervisão ou mediação de terceiros em etapas relevantes do percurso.',
  'i51.GUIDE.50': 'Participa da preparação, necessitando de auxílio ou supervisão.',
  'i51.descs.50': 'Participa da preparação de refeições simples, necessitando de auxílio físico, orientação, supervisão ou intervenção de terceiros em etapas relevantes da atividade.',
  'i61.GUIDE.50': 'Participa da aprendizagem informal, necessitando de auxílio, orientação ou supervisão de terceiros.',
  'i65.GUIDE.50': 'Participa do trabalho por conta própria, necessitando de auxílio de terceiros.',
  'i65.descs.50': 'Executa etapas da atividade produtiva, necessitando de auxílio, orientação, supervisão ou mediação de terceiros para organizar, executar ou manter o trabalho por conta própria.',
  'i71.GUIDE.50': 'Participa da interação interpessoal, necessitando de orientação, supervisão ou mediação de terceiros.',
  'i75.GUIDE.50': 'Participa de relações íntimas, necessitando de orientação ou mediação de terceiros.',
  'i75.descs.50': 'Participa de relações íntimas ou afetivas, necessitando de auxílio, orientação ou mediação de terceiros para estabelecer ou manter a comunicação, a reciprocidade, os limites e a segurança da relação.',
  'i36.GUIDE.25': 'Não se desloca funcionalmente ou participa minimamente.',
  'i36.descs.25': 'O deslocamento externo é realizado essencialmente por terceiros, com participação ausente ou mínima da pessoa.',
  'i37.GUIDE.25': 'Não utiliza funcionalmente ou permanece como passageiro passivo.',
  'i37.descs.25': 'A utilização do transporte coletivo depende essencialmente de terceiros, com participação ausente ou mínima da pessoa.',
  'i51.GUIDE.25': 'Não participa funcionalmente da preparação.',
  'i51.descs.25': 'As refeições simples são preparadas essencialmente por terceiros, sem participação funcional relevante da pessoa.',
  'i61.GUIDE.25': 'Não realiza aprendizagem informal de modo funcional.',
  'i61.descs.25': 'Não adquire ou aplica funcionalmente novas habilidades, ou apresenta participação mínima, mesmo com instrução direta.',
  'i65.GUIDE.25': 'Não participa funcionalmente da atividade produtiva.',
  'i65.descs.25': 'Não executa etapas produtivas ou de gestão de forma funcional, mesmo com adaptações ou auxílio, ou a atividade é realizada essencialmente por terceiros.',
  'i71.GUIDE.25': 'Não interage funcionalmente ou participa minimamente.',
  'i71.descs.25': 'A interação interpessoal é ausente ou mínima, sendo conduzida essencialmente por terceiros.',
  'i75.GUIDE.25': 'Não participa funcionalmente de relações íntimas, mesmo com auxílio.',
  'i75.descs.25': 'Apresenta incapacidade funcional ou participação mínima quanto à reciprocidade, comunicação de limites, consentimento ou decisões próprias em relações íntimas, mesmo com auxílio.',
};
test('CP04b-01 os 30 textos aprovados estão no app, literais', () => {
  assert.equal(Object.keys(APROVADOS).length, 30);
  for (const [k, v] of Object.entries(APROVADOS)) assert.equal(T[k], v, k);
});
test('CP04b-02 228 combinações atividade × pontuação preservadas (57 atividades × 4 níveis × GUIDE e descs)', () => {
  assert.equal(Object.keys(T).length, 456);
  const ids = new Set(Object.keys(T).map(k => k.split('.')[0]));
  assert.equal(ids.size, 57);
  for (const id of ids) for (const f of ['GUIDE', 'descs']) for (const n of [100, 75, 50, 25]) assert.ok(T[`${id}.${f}.${n}`], `${id}.${f}.${n}`);
});
// Rodada 3 (D-088) revisou o bloco B (i12, i15, i66, i72: 32 campos): ele sai do hash abaixo; a preservação dos 424 campos
// fora do bloco B (inclui estes 30) é verificada em tests/ifbrm-cp04c-textos.test.cjs.
test('CP04b-03 nenhum outro campo de texto mudou (hash dos 394 campos fora dos 30 e fora do bloco B)', () => {
  const BLOCO_B = ['i12', 'i15', 'i66', 'i72'];
  const rest = Object.keys(T).filter(k => !(k in APROVADOS) && !BLOCO_B.includes(k.split('.')[0])).sort().map(k => k + '=' + T[k]).join('\n');
  assert.equal(Object.keys(T).length - Object.keys(APROVADOS).length - 32, 394);
  assert.equal(crypto.createHash('sha256').update(rest).digest('hex'), '17a1cc683a75d36d7de61b4963d9aaf9b87c41ed022f2b2b26780a25cda9ee73');
});
test('CP04b-04 bloco B (i12, i15, i66, i72) não pertence aos 30 e foi atualizado pela rodada 3 (D-088)', () => {
  for (const id of ['i12', 'i15', 'i66', 'i72']) for (const n of [100, 75, 50, 25]) assert.ok(!(`${id}.descs.${n}` in APROVADOS) && !(`${id}.GUIDE.${n}` in APROVADOS));
  assert.notEqual(T['i12.descs.50'], 'Compreende apenas com auxílio de terceiros que repetem ou traduzem');
});
test('CP04b-05 níveis 50 não exigem "constante" nos campos aprovados; 25 não exigem ausência absoluta', () => {
  for (const [k, v] of Object.entries(APROVADOS)) {
    assert.doesNotMatch(v, /constante/i, k);
    if (k.endsWith('.25')) assert.doesNotMatch(v, /integralmente|nenhuma|nada/i, k);
    if (k.endsWith('.75')) assert.doesNotMatch(v, /supervis|acompanhante|mediaç|suporte (familiar|terap|técnico)|terapia|curatela/i, k);
  }
});
