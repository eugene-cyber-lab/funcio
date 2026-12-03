'use strict';
// Carrega do app.html (SISTEMA SOB TESTE) apenas as funções/constantes do motor, sem DOM, num contexto vm isolado.
// O motor de referência (reference/ref_engine.cjs) NÃO usa este arquivo.
const fs = require('fs'), vm = require('vm');
function cut(src, start) { // do índice start até o fim do bloco {...}/[...] balanceado ou até ';' no nível 0
  let i = src.indexOf('{', start), d = 0, j = i; const first = src.indexOf('=', start);
  if (/^(const|let)/.test(src.slice(start, start + 5)) ) { i = first + 1; while (/\s/.test(src[i])) i++; }
  let open = src[i]; d = 0;
  for (j = i; j < src.length; j++) { const c = src[j]; if (c === '{' || c === '[' || c === '(') d++; else if (c === '}' || c === ']' || c === ')') { d--; if (d === 0) { j++; break; } } }
  while (src[j] !== ';' && src[j] !== '\n') j++; return src.slice(start, j + 1);
}
function load(appPath) {
  const html = fs.readFileSync(appPath, 'utf8');
  const names = ['IFBRM', 'DISC', 'ITEM_MIN_AGE', 'AGE_ORDER', 'ITEM_MIN_MONTHS', 'PONDERACAO', 'METODOLOGIA', 'METODO', 'AVISO_METODOLOGICO', 'MATRIZ_TXT', 'FZ_DOMS_PUB', 'FZ_TIPO', 'FZ_AUX', 'FZ_COND', 'DOM_OFICIAL'];
  const fns = ['gv', 'gb', 'scoreAv', 'isDisc', 'itemApplies', 'calcScores', 'getRegua', 'classifyBySum', 'classificarCompleto', 'pondThresholdMet', 'applyPonderacao', 'matrizFuzzyModel', 'idadeEfetiva', 'faixaDeIdade', 'faixaAtual', 'itemAplicaAtual', 'refMetodologicaLinhas', 'buildEmailDominios'];
  let code = 'const S={data:{},scoreCache:null};\n';
  for (const n of names) { const k = html.indexOf('const ' + n + '='); if (k < 0) throw new Error('não achei const ' + n); code += cut(html, k) + '\n'; }
  for (const n of fns) { const k = html.indexOf('function ' + n + '('); if (k < 0) throw new Error('não achei function ' + n); code += cut(html, k) + '\n'; }
  code += 'this.__api={S,IFBRM,DISC,ITEM_MIN_AGE,PONDERACAO,calcScores,getRegua,classifyBySum,classificarCompleto,applyPonderacao,itemApplies,isDisc,matrizFuzzyModel,METODO,MATRIZ_TXT,DOM_OFICIAL,ITEM_MIN_MONTHS,METODOLOGIA,AVISO_METODOLOGICO,refMetodologicaLinhas,buildEmailDominios,idadeEfetiva,faixaDeIdade,faixaAtual,itemAplicaAtual};';
  const ctx = vm.createContext({}); vm.runInContext(code, ctx);
  return ctx.__api;
}
// Mapa chave canônica (numeração GTI) -> id do app
const toAppId = k => k === '6.8' ? 'i67' : k === '6.7' ? 'i66' : 'i' + k.replace('.', '');
const TYPE_KEY = { FISICO: 'C1', AUDITIVO: 'C2', VISUAL: 'C3', INTELECTUAL: 'C4', MENTAL: 'C5' };
const EMB = { C1: ['fz_C1_cad', 'fz_C1_nohelp'], C2: ['fz_C2_early', 'fz_C2_nohelp'], C3: ['fz_C3_born', 'fz_C3_nohelp'], C4: ['fz_C4_alone', 'fz_C4_nohelp'], C5: ['fz_C5_disc', 'fz_C5_nohelp'] };
/** run(api, {band, type|null, extraTypes[], primary, answers:[{k:score}x2], emblematic, noHelp}) -> resultado como a tela de resultado do app */
function run(api, inp) {
  const { S } = api; S.data = {}; S.scoreCache = null;
  S.data.faixa = inp.band;
  if (inp.idade) { S.data.idade_anos = inp.idade.anos; S.data.idade_meses = inp.idade.meses || 0; } // idade efetiva (etapa C); sem ela vale a faixa (legado)
  const marked = inp.type ? [TYPE_KEY[inp.type], ...(inp.extraTypes || []).map(t => TYPE_KEY[t])] : [];
  marked.forEach(c => S.data[c] = true);
  if (inp.primary || inp.secondary) S.data.tipo_prim = TYPE_KEY[inp.primary || inp.type];
  if (inp.secondary) { S.data[TYPE_KEY[inp.secondary]] = true; S.data.tipo_seg = TYPE_KEY[inp.secondary]; } // D-073: segundo impedimento escolhido pelo avaliador (nunca inferido)
  if (inp.secondary && inp.secondaryEmblematic) S.data[EMB[TYPE_KEY[inp.secondary]][0]] = true;
  if (inp.secondary && inp.secondaryNoHelp) S.data[EMB[TYPE_KEY[inp.secondary]][1]] = true;
  if (inp.emblematic && inp.type) S.data[EMB[TYPE_KEY[inp.type]][0]] = true;
  if (inp.noHelp && inp.type) S.data[EMB[TYPE_KEY[inp.type]][1]] = true;
  inp.answers.forEach((a, e) => { for (const [k, v] of Object.entries(a)) S.data[(e ? 'av2_' : '') + toAppId(k)] = v; });
  const c = api.calcScores(); const ag = c.faixa || inp.band, types = c.types;
  const cls = api.classificarCompleto(c.fuzzySum, ag, types);
  const fin = api.applyPonderacao(cls, ag, types, S.data);
  return { rawSum: c.rawSum, fuzzySum: c.fuzzySum, completo: c.completo, classificavel: c.classificavel, conjunto: c.conjunto, faixa: c.faixa, completude: c.completude, total: c.total, filled: c.filled, types, fuzzyTypes: c.fuzzyTypes, segundo: c.segundo, cls: cls && cls.cls, final: fin && fin.cls, ponderado: fin && fin.ponderado, regua: api.getRegua(ag, types), av: c.av };
}
module.exports = { load, run, toAppId, TYPE_KEY };
