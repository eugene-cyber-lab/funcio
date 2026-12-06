'use strict';
// Fase 4, etapa D (D-080, D-081, D-082): versionamento metodológico, compatibilidade do payload e aviso metodológico.
// Execução: node --test tests/ifbrm-versionamento.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const R = require('./ifbrm-conformance/reference/ref_engine.cjs');
const H = require('./ifbrm-conformance/scripts/prod_harness.cjs');
const APP = path.join(__dirname, '..', 'app.html');
const html = fs.readFileSync(APP, 'utf8');
const api = H.load(APP);
const J = x => JSON.parse(JSON.stringify(x));

// Hash canônico das REGRAS (dados que definem o resultado). Se este teste falhar, a regra mudou: incremente os ids de METODOLOGIA que
// foram afetados (matriz/discriminantes/réguas/fuzzy/ponderação/idade/motor/versao_app), registre a decisão em docs/DECISIONS.md e só então atualize o hash.
const REGRAS_SHA256 = 'c66eeed3ec071a7cf59526242e52779fbe6ec6d3a2be7ad90a16dae0acd109ad';
function regrasCanonicas() {
  const reguas = {};
  for (const b of R.BANDS) for (const c of ['C1', 'C2', 'C3', 'C4', 'C5']) reguas[b + '/' + c] = api.getRegua(b, [c]);
  return JSON.stringify({ DISC: J(api.DISC), ITEM_MIN_MONTHS: J(api.ITEM_MIN_MONTHS), ITEM_MIN_AGE: J(api.ITEM_MIN_AGE), PONDERACAO: J(api.PONDERACAO), reguas,
    ids: api.IFBRM.map(d => d.items.map(i => i.id)) });
}

test('V-01 manifesto metodológico completo e consistente com o rótulo gravado (versao_app)', () => {
  const M = J(api.METODOLOGIA);
  for (const k of ['id', 'versao_app', 'motor', 'matriz', 'discriminantes', 'reguas', 'completude', 'natureza', 'modalidade']) assert.ok(typeof M[k] === 'string' && M[k].length > 3, k);
  for (const k of ['fuzzy', 'ponderacao', 'idade']) assert.ok(M[k] && M[k].versao, k);
  assert.ok(M.referencias.length >= 4 && M.provisorias.length >= 6);
  assert.equal(api.METODO.versao, M.versao_app);
  assert.equal(api.METODO.metodologia, M.id);
  assert.equal(M.versao_app, 'funcio_v3_2av_r2');
  assert.notEqual(M.versao_app, 'funcio_v3_2av_r1', 'metodologia nova = rótulo novo');
});

test('V-02 contrato: o hash das regras só muda junto com a versão metodológica', () => {
  const h = crypto.createHash('sha256').update(regrasCanonicas()).digest('hex');
  assert.equal(h, REGRAS_SHA256, 'as regras mudaram (hash ' + h + '): incremente a versão metodológica afetada em METODOLOGIA e registre a decisão');
});

test('V-03 registros históricos preservados: nenhuma reatribuição retroativa de metodologia', () => {
  assert.ok(!html.includes("'funcio_v3_2av_r1'") && !html.includes('"funcio_v3_2av_r1"'), 'o app não escreve nem reescreve rótulos antigos');
  assert.doesNotMatch(html, /\.update\(\s*\{\s*versao_app|\.upsert\(|\.from\('avaliacoes'\)\.update/);
  assert.match(html, /\.from\('avaliacoes'\)\.insert\(\[row\]\)/, 'só insere novas linhas');
});

test('V-04 o app não se denomina implementação oficial ou homologada do IFBrM', () => {
  for (const m of html.matchAll(/homologad|implementação oficial|versão oficial|oficialmente (conforme|validad)/gi)) {
    const ctx = html.slice(Math.max(0, m.index - 60), m.index).toLowerCase();
    assert.match(ctx, /não|nem /, 'ocorrência sem negação: ' + html.slice(Math.max(0, m.index - 40), m.index + 30));
  }
  assert.match(api.METODOLOGIA.natureza, /não oficial e não homologada/);
});

test('V-05 aviso metodológico: texto exato na interface (primeira tela e resultado), separado da referência metodológica', () => {
  const AV = 'O Funcio é uma ferramenta auxiliar de avaliação da funcionalidade. Os resultados são calculados a partir das informações fornecidas pelos avaliadores, conforme a metodologia identificada neste documento. Não substituem a avaliação biopsicossocial por equipe multiprofissional e interdisciplinar nem constituem reconhecimento oficial da deficiência ou decisão sobre elegibilidade a direitos e benefícios.';
  assert.equal(api.AVISO_METODOLOGICO, AV);
  assert.ok((html.match(/AVISO_METODOLOGICO/g) || []).length >= 4, 'definição + usos (telas e PDF)');
  const ref = J(api.refMetodologicaLinhas());
  assert.ok(ref.length >= 5);
  assert.ok(ref.some(l => l.includes('funcio_v3_2av_r2')) && ref.some(l => /Referências documentais/.test(l)) && ref.some(l => /Decisões metodológicas provisórias/.test(l)));
  assert.ok(!ref.join(' ').includes(AV), 'referência identificada separadamente do aviso');
});

test('V-06 payload: meta traz a metodologia; perfil traz idade efetiva e os dois impedimentos; nenhuma chave histórica removida', () => {
  const src = html.slice(html.indexOf('function buildPayload()'), html.indexOf('function esc('));
  for (const k of ['versao:METODO.versao', 'metodologia:METODO.metodologia', 'metodologia_detalhe:METODOLOGIA', 'aviso:AVISO_METODOLOGICO', 'faixa_etaria:ag', 'tipo_primario:', 'tipo_segundo:', 'idade_efetiva:',
    'tipos_deficiencia:', 'cids:getCids()', 'escore_bruto:', 'escore_fuzzy:', 'classificacao:', 'itens_brutos:', 'escores_dominio:ds', 'fuzzy_ativos:'])
    assert.ok(src.includes(k), 'chave ausente no payload: ' + k);
});

test('V-07 compatibilidade de dominios[].nome: nomes ≤ 40 caracteres (a função send-resultado descarta nomes maiores), ids estáveis, nome oficial preservado', () => {
  const ds = { d1: { sum: 100 }, d7: { sum: 250 } };
  const d = J(api.buildEmailDominios(ds));
  assert.equal(d.length, 7);
  d.forEach((x, i) => {
    assert.equal(x.id, 'd' + (i + 1)); assert.equal(x.dominio, i + 1);
    assert.ok(x.nome.length > 0 && x.nome.length <= 40, `nome de ${x.id} tem ${x.nome.length} caracteres`);
    assert.equal(x.nome_oficial, api.IFBRM[i].dom.replace(/^\d+\.\s*/, ''));
  });
  assert.equal(d[6].nome.endsWith('…'), true, 'D7 (45 caracteres) abreviado com reticências, não descartado');
  assert.equal(d[0].soma, 100); assert.equal(d[6].soma, 250); assert.equal(d[1].soma, null);
  // o consumidor documentado (migrations/002_send-resultado-ifbrm_v3.ts.txt) usa str(nome, 40) e num(soma)
  const fn = fs.readFileSync(path.join(__dirname, '..', 'migrations', '002_send-resultado-ifbrm_v3.ts.txt'), 'utf8');
  assert.match(fn, /str\(d\?\.nome, 40\)/);
});

test('V-08 nome de exibição nunca é identificador computacional: escores por chave d1..d7, sem comparar com nomes', () => {
  assert.doesNotMatch(html, /DOM_OFICIAL\.(indexOf|includes|findIndex)\(|domNames\.(indexOf|includes)\(/);
  assert.doesNotMatch(html, /\.nome===|\.nome==|titulo===/);
  api.S.data = { faixa: '18-59', idade_anos: 30, C1: true }; api.S.scoreCache = null;
  for (const d of api.IFBRM) d.items.forEach(it => { api.S.data[it.id] = 100; api.S.data['av2_' + it.id] = 100; });
  const c = api.calcScores();
  assert.ok(Object.keys(c.ds).length >= 5 && Object.keys(c.ds).every(k => /^d[1-7]$/.test(k)), 'chaves d1..d7 (domínio sem discriminante na banda não entra)');
  assert.ok(Object.values(c.ds).every(x => !('nome' in x) && !('titulo' in x)));
});

test('V-09 schema/persistência: colunas históricas preservadas + 6 colunas aditivas da migração 003 (D-083); nenhuma coluna removida; sem UPDATE de histórico', () => {
  const src = html.slice(html.indexOf('const row={'), html.indexOf("for(let tentativa"));
  const cols = [...src.matchAll(/(?:^|[,{])\s*(\w+):/gm)].map(m => m[1]).filter(k => k !== 'payload').sort();
  assert.deepEqual(cols, ['cid_principal', 'cids', 'classificacao', 'conclusao', 'duracao_segundos', 'escore_bruto', 'escore_fuzzy', 'escores_dominio', 'faixa_etaria', 'fuzzy_ativos', 'itens_brutos', 'itens_preenchidos', 'percepcao_avaliador', 'sexo', 'tipos_deficiencia', 'uf', 'versao_app',
    'metodologia', 'metodologia_versoes', 'idade_efetiva_meses', 'tipo_primario', 'tipo_segundo', 'status_classificacao'].sort());
  const m003 = fs.readFileSync(path.join(__dirname, '..', 'migrations', '003_metodologia_aditiva.sql'), 'utf8');
  for (const c of ['metodologia', 'metodologia_versoes', 'idade_efetiva_meses', 'tipo_primario', 'tipo_segundo', 'status_classificacao']) assert.match(m003, new RegExp('ADD COLUMN IF NOT EXISTS ' + c + '\\b'), 'coluna ' + c + ' ausente da migração 003');
});

test('V-06 disclaimer de produto não oficial: constante, telas (perfil e resultado) e PDF; aviso metodológico aprovado intacto', () => {
  assert.match(html, /const DISCLAIMER_NAO_OFICIAL='O Funcio é um projeto independente\. Não é um produto oficial, não foi homologado por nenhum órgão e não tem pretensão de ser instrumento oficial para perícias\./);
  assert.match(html, /id="disclaimer-nao-oficial"/);
  assert.match(html, /id="disclaimer-nao-oficial-perfil"/);
  assert.match(html, /section\('Aviso importante'\)/);
  assert.ok((html.match(/DISCLAIMER_NAO_OFICIAL/g) || []).length >= 4);
});
