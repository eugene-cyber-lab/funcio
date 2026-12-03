'use strict';
// MOTOR DE REFERÊNCIA INDEPENDENTE (somente validação; NÃO é código de produção).
// Não importa nada de app.html. Cada regra aponta para a fonte documental:
//  [V3]  Volume 3 (MDHC 2026): fichas (idade mínima, faixas discriminantes). Natureza: regra de matriz.
//  [GTI] Anexo II do Relatório Final do GTI (IFBrM com ajustes): Fuzzy (§II), réguas (§III, imagens p.23-25), Ponderação (§IV).
// Regras [GTI] são "regra proveniente de documentação anterior" (tipo 5): os Volumes 1-3 de 2026 NÃO as reproduzem (ver 01_OFFICIAL_RULES.md).
// Chaves de atividade = numeração da matriz do GTI; "Administração de recursos econômicos" = 6.8 (o V3 a numera 6.7; o GTI cita 6.7 no texto da Ponderação).
const fs = require('fs'), path = require('path');
const FICHAS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'v3_fichas_extraidas.json'), 'utf8'));

const NAMES = { // 57 atividades da matriz GTI
 '1.1':'Observar','1.2':'Ouvir','1.3':'Calcular','1.4':'Adquirir habilidades','1.5':'Concentrar atenção','1.6':'Resolver problemas','1.7':'Tomar decisões','1.8':'Tarefa única','1.9':'Tarefas múltiplas',
 '2.1':'Compreensão oral','2.2':'Compreensão não verbal','2.3':'Falar','2.4':'Produção não verbal','2.5':'Compreensão escrita','2.6':'Produção escrita','2.7':'Conversação','2.8':'Discutir',
 '3.1':'Mudar/manter posição','3.2':'Auto transferências','3.3':'Alcançar/transportar','3.4':'Deslocar em casa','3.5':'Outros edifícios','3.6':'Fora de casa','3.7':'Transp. coletivo','3.8':'Transp. individual',
 '4.1':'Comer','4.2':'Beber','4.3':'Lavar-se','4.4':'Vestir-se','4.5':'Cuidar do corpo','4.6':'Micção','4.7':'Defecação','4.8':'Identificar doenças',
 '5.1':'Refeições simples','5.2':'Cozinhar','5.3':'Tarefas domésticas','5.4':'Manutenção de objetos','5.5':'Cuidar dos outros','5.6':'Compras/serviços','5.7':'Obter moradia','5.8':'Rotina diária',
 '6.1':'Educação informal','6.2':'Educação formal','6.3':'Qualificação profissional','6.4':'Trabalho remunerado','6.5':'Conta própria','6.7':'Manter/progredir','6.8':'Recursos econômicos',
 '7.1':'Interação interpessoal','7.2':'Relações familiares','7.3':'Ambientes formais','7.4':'Relações com estranhos','7.5':'Relações íntimas','7.6':'Vida comunitária','7.7':'Cultura/lazer','7.8':'Emoções/comportamento','7.9':'Cidadania'};
const ALL = Object.keys(NAMES);
const domainOf = k => +k[0];
const BANDS = ['0-4', '5-10', '11-17', '18-59', '60+'];
const bandOfYears = y => y < 5 ? '0-4' : y < 11 ? '5-10' : y < 18 ? '11-17' : y < 60 ? '18-59' : '60+';

// [V3] fichas: idade mínima e faixas discriminantes (chave 6.7 do V3 -> 6.8 do GTI)
const V3 = {};
for (const f of FICHAS) {
  let k = f.h.match(/^(\d\.\d+)/)[1]; if (k === '6.7') k = '6.8';
  const m = f.idade.match(/(\d+)\s*(meses|mes|ano)/i);
  const label = { '0 a 4 anos': '0-4', '5 a 10 anos': '5-10', '11 a 17 anos': '11-17', '18 a 59 anos': '18-59', '60 anos ou mais': '60+' };
  V3[k] = { minYears: /mes/i.test(m[2]) ? +m[1] / 12 : +m[1], disc: Object.keys(label).filter(b => (f.disc || '').includes(b)).map(b => label[b]) };
}
const GTIAGE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'gti_anexo_idades_extraidas.json'), 'utf8'));
const gtiYears = k => { const m = GTIAGE[k] && GTIAGE[k].idade.match(/(\d+)\s*(mes|ano)/); return m ? (/mes/.test(m[2]) ? +m[1] / 12 : +m[1]) : null; };
const GTI_MIN = Object.fromEntries(Object.keys(GTIAGE).map(k => [k, gtiYears(k)])); // [GTI] "(A partir dos ...)" - 57 atividades
const V3_SET = Object.keys(V3);
function matrixKeys(matrix) { return matrix === 'V3_43' ? V3_SET : ALL; }
function isDisc(k, band) { return !!(V3[k] && V3[k].disc.includes(band)); }
function minYears(k) { return V3[k] ? V3[k].minYears : (GTI_MIN[k] ?? null); } // V3 prevalece; atividades fora do V3 usam o GTI

// [GTI §II] Fuzzy
const TYPES = ['FISICO', 'AUDITIVO', 'VISUAL', 'INTELECTUAL', 'MENTAL'];
const FUZZY_DOMS = { AUDITIVO: [2, 7], INTELECTUAL: [1, 6], FISICO: [3, 4], VISUAL: [3, 5], MENTAL: [6, 7] };

// Réguas. Referência computacional principal (D-071): [AP2] Apêndice II (GT de Avaliação Biopsicossocial Unificada, 24/05/2024), Quadro 3, impr. 15,
// conferido com Piloto no Piauí P05 Quadro 9 (p. 101) e tabela-régua. [GTI] Anexo II do GTI (2021, imagens p.23-25) fica como versão anterior, só para registrar divergências.
// Quatro cortes: grave<=, moderado<=, leve<=, max.
function reguaBase(band, type, ver) {
  const A = { '0-4': { min: 700, max: 2800, mod: 1750, leve: 1975 }, '5-10': { min: 1100, max: 4400, mod: 2550, leve: 3350 },
    '11-17': { min: 1300, max: 5200, mod: 3800, leve: 4550 }, '18-59': { min: 1250, max: 5000, mod: 4200, leve: 4950 },
    '60+': { min: 600, max: 2400, mod: 2200, leve: ver === 'GTI2021' ? 2338 : 2350 } }[band];
  const lowGrave = { '0-4': ['FISICO', 'INTELECTUAL'], '5-10': ['FISICO', 'INTELECTUAL'],
    '11-17': ver === 'GTI2021' ? ['INTELECTUAL', 'MENTAL'] : ['FISICO', 'INTELECTUAL'], '60+': ['AUDITIVO', 'FISICO'] };
  const grave = { '0-4': [850, 1200], '5-10': [1750, 2250], '11-17': [2950, 3250], '18-59': [3050, 3050], '60+': [1400, 1650] }[band];
  const g = band === '18-59' ? grave[0] : (lowGrave[band].includes(type) ? grave[0] : grave[1]);
  return { ...A, grave: g };
}
const regua = (band, type) => reguaBase(band, type, 'AP2024');
const reguaGTI2021 = (band, type) => reguaBase(band, type, 'GTI2021');
function classify(sum, r) { return sum <= r.grave ? 'Grave' : sum <= r.mod ? 'Moderado' : sum <= r.leve ? 'Leve' : sum <= r.max ? 'Insuficiente' : null; }

// [GTI §IV] Ponderação: atividades-chave por faixa e tipo; limiar por faixa; "por um dos avaliadores"
const POND = {
 '0-4': { FISICO: ['1.4', '3.4'], AUDITIVO: ['1.4', '2.7'], INTELECTUAL: ['1.4', '1.8'], MENTAL: ['1.4', '1.9'] /* GTI imprime "1.3 Adquirir habilidades" (numeração errada; nome = 1.4) */, VISUAL: ['1.4', '3.4'] },
 '5-10': { FISICO: ['1.4', '4.3', '5.1', '6.2'], INTELECTUAL: ['1.4', '1.9', '4.3', '6.2'], MENTAL: ['1.6', '5.1', '5.6', '6.2'], AUDITIVO: ['1.4', '2.7', '5.6', '6.2'], VISUAL: ['1.4', '2.5', '4.4', '6.2'] },
 '11-17': { FISICO: ['1.9', '4.4', '5.1', '5.3', '5.6'], INTELECTUAL: ['1.6', '1.9', '4.4', '5.8', '6.2'], MENTAL: ['1.6', '4.5', '5.6', '5.8', '6.2'], AUDITIVO: ['1.4', '2.3', '2.7', '5.6', '6.2'], VISUAL: ['1.4', '2.5', '2.6', '4.4', '6.2'] },
 '18-59': { FISICO: ['5.1', '5.3', '5.6', '6.4', '7.7'], INTELECTUAL: ['1.6', '5.6', '6.2', '7.1', '7.9'], MENTAL: ['5.6', '5.8', '6.4', '6.8', '7.1'], AUDITIVO: ['2.7', '5.6', '6.2', '7.1', '7.7'], VISUAL: ['1.4', '2.5', '5.6', '6.4', '7.1'] },
 '60+': { FISICO: ['4.5', '5.1', '6.5'], INTELECTUAL: ['1.6', '5.6', '6.8'], MENTAL: ['5.5', '5.8', '6.8'], AUDITIVO: ['1.9', '5.5', '5.6'], VISUAL: ['5.1', '5.5', '5.6'] },
};
function pondMet(vals, band) { // true = confirma (resposta SIM)
  const n = v => vals.filter(x => x === v).length;
  if (band === '0-4') return n(25) >= 1 || n(50) >= 1 || n(75) >= 2;
  if (band === '60+') return n(25) >= 1 || n(50) >= 2 || n(75) >= 3;
  return n(25) >= 1 || n(50) >= 2 || n(75) >= 4;
}
const DOWN = { Grave: 'Moderado', Moderado: 'Leve', Leve: 'Insuficiente' };

/** evaluate(input): input = {ageYears, matrix:'GTI57'|'V3_43', type, answers:[{k:score},{k:score}], emblematic, noHelp, mentalLiteralLt50, leve60}
 *  Retorna {status:'OK'|'RECUSADO', reasons[], ...intermediários}. Nunca preenche lacunas: recusa. */
function evaluate(inp) {
  const reasons = [];
  const matrix = inp.matrix || 'GTI57', band = bandOfYears(inp.ageYears);
  if (!TYPES.includes(inp.type)) reasons.push('impedimento (tipo) ausente/ inválido: a régua depende do tipo [GTI §III]');
  if (!Array.isArray(inp.answers) || inp.answers.length !== 2) reasons.push('esperados 2 avaliadores [GTI §III; V2 cap.7: registro separado e independente]');
  if (reasons.length) return { status: 'RECUSADO', reasons };
  const keys = matrixKeys(matrix);
  const applicable = keys.filter(k => { const m = minYears(k); if (m == null) { reasons.push('idade mínima da atividade ' + k + ' não documentada nas fontes extraídas'); return false; } return inp.ageYears >= m; });
  // conjunto discriminante efetivo vs conjunto da régua (régua assume o conjunto completo da faixa)
  const discFull = keys.filter(k => isDisc(k, band));
  const disc = applicable.filter(k => isDisc(k, band));
  if (disc.length !== discFull.length) reasons.push('conjunto discriminante aplicável (' + disc.length + ') difere do conjunto da régua (' + discFull.length + '): régua não documentada para esse caso [NÃO VERIFICÁVEL]');
  for (let e = 0; e < 2; e++) for (const k of applicable) {
    const v = inp.answers[e][k];
    if (v === undefined || v === null || v === '') reasons.push('avaliador ' + (e + 1) + ': atividade ' + k + ' sem resposta');
    else if (![25, 50, 75, 100].includes(v)) reasons.push('avaliador ' + (e + 1) + ': valor inválido ' + v + ' em ' + k);
  }
  if (reasons.length) return { status: 'RECUSADO', reasons, band };
  const fuzzyTypes = inp.secondary ? [inp.type, inp.secondary] : [inp.type];
  const per = [0, 1].map(e => {
    const sc = k => inp.answers[e][k];
    const inDom = d => applicable.filter(k => domainOf(k) === d);
    const trig = { score: false, emblematic: !!inp.emblematic, noHelp: !!inp.noHelp };
    const minByDomain = {};
    for (const ty of fuzzyTypes) {            // cada impedimento considerado aplica o seu Fuzzy; domínio comum recebe o menor valor
      let fired = (ty === inp.type ? (trig.emblematic || trig.noHelp) : !!(inp.secondaryEmblematic || inp.secondaryNoHelp));
      for (const d of FUZZY_DOMS[ty]) {
        const vs = inDom(d).map(sc); if (!vs.length) continue;
        const low = ty === 'MENTAL' && inp.mentalLiteralLt50 ? vs.some(v => v < 50) : vs.some(v => v === 25 || v === 50);
        if (low || vs.every(v => v === 75)) { fired = true; if (ty === inp.type) trig.score = true; }
      }
      if (fired) for (const d of FUZZY_DOMS[ty]) { const vs = inDom(d).map(sc); if (vs.length) minByDomain[d] = Math.min(minByDomain[d] ?? 100, ...vs); }
    }
    const fired = Object.keys(minByDomain).length > 0;
    const adjusted = k => (fired && minByDomain[domainOf(k)] !== undefined) ? minByDomain[domainOf(k)] : sc(k);
    const raw = disc.reduce((a, k) => a + sc(k), 0), adj = disc.reduce((a, k) => a + adjusted(k), 0);
    return { raw, adjusted: adj, fired, trig, minByDomain };
  });
  const total = per[0].adjusted + per[1].adjusted;
  const r = regua(band, inp.type); if (inp.leve60 && band === '60+') r.leve = inp.leve60; // leve60: sobrescrita opcional (testes de sensibilidade)
  const inicial = classify(total, r);
  let final = inicial, ponderado = false, met = null;
  if (inicial && inicial !== 'Insuficiente') {
    const keysP = POND[band][inp.type].filter(k => applicable.includes(k));
    met = [0, 1].map(e => pondMet(keysP.map(k => inp.answers[e][k]), band)).some(Boolean);
    if (!met) { final = DOWN[inicial]; ponderado = true; }
  }
  return { status: 'OK', band, disc, applicableCount: applicable.length, per, rawTotal: per[0].raw + per[1].raw, total, regua: r, inicial, final, ponderado, pondMet: met };
}
module.exports = { GTI_MIN, evaluate, regua, reguaGTI2021, classify, pondMet, POND, V3, ALL, NAMES, isDisc, bandOfYears, BANDS, TYPES, FUZZY_DOMS, matrixKeys, V3_SET, domainOf, minYears };
