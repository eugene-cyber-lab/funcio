// Fase 6 — percurso integrado LOCAL, dados sintéticos: Motor → Resultado → PDF → JSON → Payload → Backend (send-resultado v4, shim Node) → Persistência (CHECKs da 003 emulados).
// Também compara os números do motor com o commit-base b5af960 (sem alteração numérica).
// Execução: NODE_PATH=<dir com playwright-core> PW_CHROMIUM=<opc> node --test tests/fase6-integrado.test.cjs
// LIMITES: backend em shim Node (não Deno real); persistência por emulação das restrições da 003 (não é Postgres/Supabase real); jsPDF substituído por gravador de chamadas.
const { test, before, after } = require('node:test'); const assert = require('node:assert/strict');
const http = require('node:http'); const fs = require('node:fs'); const path = require('node:path'); const mod = require('node:module');
const cp = require('node:child_process');
const { chromium } = require('playwright-core');
const ROOT = path.join(__dirname, '..');
const APP = fs.readFileSync(path.join(ROOT, 'app.html'), 'utf8');
let BASEAPP = null; try { BASEAPP = cp.execFileSync('git', ['show', 'b5af960:app.html'], { cwd: ROOT, maxBuffer: 1 << 26 }).toString('utf8'); } catch (_) {}
const V4 = path.join(ROOT, 'migrations', '004_send-resultado-ifbrm_v4.ts.txt');
const API = APP.match(/SUPABASE_URL\s*=\s*'([^']*)'/)[1];
const STUB_LIB = `window.supabase={createClient:function(u,k){async function call(p,b){var r=await fetch(u+p,{method:'POST',headers:{apikey:k,'Content-Type':'application/json'},body:JSON.stringify(b)});return r.ok?{error:null}:{error:{code:String(r.status),message:'http '+r.status}};}
 return {from:function(t){return {insert:function(rows){return call('/rest/v1/'+t,rows);}};},rpc:function(fn,a){return call('/rest/v1/rpc/'+fn,a);}};}};`;
// gravador de jsPDF: encadeável, registra todo texto desenhado
const STUB_PDF = `window.__pdf=[];window.jspdf={jsPDF:function(){var self=this;var h={get:function(t,k){if(k==='internal')return {pageSize:{getWidth:function(){return 210},getHeight:function(){return 297}},getNumberOfPages:function(){return 1}};
 if(k==='getTextWidth')return function(s){return String(s).length*2};if(k==='splitTextToSize')return function(s){return [String(s)]};if(k==='save')return function(n){window.__pdf.push('SAVE:'+n)};
 if(k==='text')return function(s){window.__pdf.push([].concat(s).join(' '));return p};if(k==='output')return function(){return new Blob([])};
 return function(){return p}}};var p=new Proxy({},h);return p;}};`;
function servir(html) { return new Promise((ok) => { const s = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html); }); s.listen(0, '127.0.0.1', () => ok(s)); }); }
let browser, srv, srvBase, urlNew, urlOld;
before(async () => {
  srv = await servir(APP); urlNew = 'http://127.0.0.1:' + srv.address().port + '/app.html';
  if (BASEAPP) { srvBase = await servir(BASEAPP); urlOld = 'http://127.0.0.1:' + srvBase.address().port + '/app.html'; }
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined, headless: true });
});
after(async () => { await browser.close(); srv.close(); if (srvBase) srvBase.close(); });

async function pagina(url) {
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage(); const reqs = []; const externas = [];
  await page.route('**/*', (route) => {
    const u = route.request().url(); const origin = new URL(url).origin;
    if (u.startsWith(origin)) return route.continue();
    if (u.includes('cdn.jsdelivr.net/npm/@supabase')) return route.fulfill({ contentType: 'application/javascript', body: STUB_LIB });
    if (u.includes('cdnjs.cloudflare.com')) return route.fulfill({ contentType: 'application/javascript', body: STUB_PDF });
    if (u.startsWith(API)) {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      reqs.push({ path: new URL(u).pathname, body: route.request().postData() });
      return route.fulfill({ status: 201, body: '{}', contentType: 'application/json', headers: cors });
    }
    externas.push(u); return route.abort();
  });
  await page.goto(url); page.reqs = reqs; page.externas = externas; return page;
}
// cenários sintéticos
const CEN = {
  classificada: { anos: 30, meses: 0, valor: 75, completa: true, tipos: ['C1'] },
  dois_impedimentos: { anos: 40, meses: 3, valor: 50, completa: true, tipos: ['C1', 'C3'], prim: 'C3', seg: 'C1' },
  reduzido: { anos: 2, meses: 0, valor: 75, completa: true, tipos: ['C1'] },
  incompleta: { anos: 30, meses: 0, valor: 75, completa: false, tipos: ['C1'] },
};
async function montar(page, c) {
  await page.evaluate((c) => {
    sv('lgpd_ok', true); sv('idade_anos', c.anos); sv('idade_meses', c.meses); sv('sexo', 'Feminino'); sv('uf', 'SP');
    c.tipos.forEach((t) => sv(t, true)); if (c.prim) sv('tipo_prim', c.prim); if (c.seg) sv('tipo_seg', c.seg); setCids(['G82']);
    let first = true;
    IFBRM.forEach((d) => d.items.forEach((it) => { if (!itemAplicaAtual(it.id)) return; if (c.completa || first) { sv(it.id, c.valor); sv('av2_' + it.id, c.valor); first = false; } }));
    sv('email_opt', 'sintetico@example.com'); sv('perc_av', 'Moderada'); sv('concl', 'pcd'); S.startedAt = Date.now() - 60000;
    document.getElementById('welcome').style.display = 'none'; S.scoreCache = null;
  }, c);
}
const numeros = (page) => page.evaluate(() => { S.scoreCache = null; const s = calcScores(); const p = buildPayload(); return { raw: s.rawSum, fuzzy: s.fuzzySum, ds: JSON.parse(JSON.stringify(s.ds)), cls: p.resultado.classificacao, status: p.resultado.status_classificacao, faixa: p.perfil.faixa_etaria }; });

function backend(emailBody) {
  let code = fs.readFileSync(V4, 'utf8').replace(/^import "jsr:[^\n]*\n/m, ''); code = mod.stripTypeScriptTypes(code);
  const sent = []; let handler;
  const Deno = { env: { get: (k) => ({ RESEND_API_KEY: 'test-sintetica', SUPABASE_URL: 'http://localhost', SUPABASE_SERVICE_ROLE_KEY: 'test-sintetica' })[k] }, serve: (h) => { handler = h; } };
  const f = async (u, i) => { if (String(u).includes('email_rate_hit')) return { ok: true, json: async () => true }; if (String(u) === 'https://api.resend.com/emails') { sent.push(JSON.parse(i.body)); return { ok: true }; } throw new Error('fetch inesperado ' + u); };
  new Function('Deno', 'fetch', code)(Deno, f);
  return handler(new Request('http://localhost/fn', { method: 'POST', headers: { origin: 'https://www.funcio.com.br', 'x-real-ip': '203.0.113.7' }, body: emailBody })).then((r) => ({ status: r.status, sent }));
}
// emulação das restrições da 003 / schema.sql
function persistir(row) {
  const ST = ['emitida', 'nao_emitida_conjunto_discriminante_reduzido', 'nao_emitida_tipo_ausente', 'nao_emitida_incompleta'];
  if (row.classificacao !== null && !['Grave', 'Moderado', 'Leve', 'Insuficiente'].includes(row.classificacao)) throw new Error('CHECK classificacao');
  if (row.status_classificacao != null && !ST.includes(row.status_classificacao)) throw new Error('CHECK status');
  if (row.status_classificacao != null && ((row.status_classificacao === 'emitida') !== (row.classificacao !== null))) throw new Error('CHECK status_x_class');
  return true;
}
const T = (n, f) => test(n, { skip: !fs.existsSync(V4) && 'migrations/004 ausente (fora do git, D-052)' }, f);

for (const [nome, c] of Object.entries(CEN)) {
  T(`percurso integrado: ${nome}`, async () => {
    const page = await pagina(urlNew); await montar(page, c);
    const n = await numeros(page);
    // Resultado + PDF (gravador)
    await page.evaluate(() => { goTo(TOTAL - 1); });
    await page.waitForTimeout(300);
    if (nome !== 'incompleta') {
      const pdfOk = await page.evaluate(() => { try { gerarPDF('resumido'); return true; } catch (e) { return String(e); } });
      assert.equal(pdfOk, true, 'gerarPDF sem erro');
      const pdf = (await page.evaluate(() => window.__pdf)).join(' | ');
      if (n.cls) assert.ok(pdf.toUpperCase().includes(n.cls.toUpperCase()), 'PDF traz a classificação'); else assert.doesNotMatch(pdf, /\b(GRAVE|MODERADO|LEVE|INSUFICIENTE)\b/);
    }
    // JSON exportado (download real)
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => exportJSON())]);
    const json = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    assert.equal(json.meta.esquema_export, 2);
    assert.equal(json.resultado.classificacao, n.cls); assert.equal(json.resultado.status_classificacao, n.status);
    assert.equal(json.resultado.escore_bruto, n.raw); assert.equal(json.resultado.escore_fuzzy, n.fuzzy);
    if (n.status !== 'emitida') { assert.equal(json.resultado.classificacao, null); assert.notEqual(JSON.stringify(json).includes('"Incompleto"'), true, 'novo JSON nunca contém "Incompleto"'); }
    // Payload → Persistência + Backend (requisições reais capturadas do app)
    await page.waitForTimeout(800);
    const av = page.reqs.filter((r) => r.path === '/rest/v1/avaliacoes');
    const emailReq = page.reqs.filter((r) => r.path.startsWith('/functions/'));
    if (nome === 'incompleta') { assert.equal(av.length, 0); assert.equal(emailReq.length, 0); assert.equal(n.status, 'nao_emitida_incompleta'); }
    else {
      assert.equal(av.length, 1); const row = JSON.parse(av[0].body)[0];
      assert.equal(row.classificacao, n.cls); assert.equal(row.status_classificacao, n.status); assert.equal(persistir(row), true);
      assert.equal(row.metodologia, json.meta.metodologia); assert.equal(row.idade_efetiva_meses, c.anos * 12 + c.meses);
      assert.equal(row.tipo_primario, json.perfil.tipo_primario); assert.equal(row.tipo_segundo, json.perfil.tipo_segundo);
      if (nome === 'dois_impedimentos') { assert.equal(row.tipo_primario, 'C3'); assert.equal(row.tipo_segundo, 'C1'); }
      assert.ok(!av[0].body.includes('sintetico@example.com'), 'e-mail nunca vai para a tabela');
    }
    if (c.completa) {
      // o app só envia e-mail se houver e-mail e consentimento no fluxo; o corpo é reproduzido do próprio cliente:
      const body = await page.evaluate(async () => { let cap = null; const f = window.fetch; window.fetch = async (u, i) => { if (String(u).includes('/functions/')) { cap = i.body; return new Response('{}', { status: 200 }); } return f(u, i); }; const p = buildPayload(); p._scores = calcScores(); await sendResultadoEmail('sintetico@example.com', p); window.fetch = f; return cap; });
      assert.ok(body, 'cliente montou o corpo do e-mail');
      const b = await backend(body); assert.equal(b.status, 200, 'backend v4 aceita o corpo real do cliente r3'); assert.equal(b.sent.length, 1);
      assert.match(b.sent[0].subject, n.cls ? new RegExp(n.cls) : /Sem classificação/);
      if (nome === 'dois_impedimentos') assert.match(b.sent[0].html, /Segundo impedimento: Físico/);
      assert.match(b.sent[0].html, /Idade efetiva: /);
    }
    assert.deepEqual(page.externas, [], 'nenhuma requisição externa');
  });
}
T('motor inalterado: números idênticos ao commit-base b5af960 (4 cenários + varredura de 0–119 anos)', async () => {
  assert.ok(BASEAPP, 'b5af960 disponível no git');
  const pn = await pagina(urlNew), po = await pagina(urlOld);
  const varre = (page) => page.evaluate(() => { const out = []; for (const [a, m] of [[0, 6], [2, 0], [4, 11], [5, 0], [10, 6], [11, 0], [17, 11], [18, 0], [35, 4], [59, 11], [60, 0], [90, 2]])
    for (const v of [25, 50, 75, 100]) for (const t of [['C1'], ['C2'], ['C3'], ['C4'], ['C5'], ['C1', 'C3']]) {
      S.data = { idade_anos: a, idade_meses: m }; t.forEach((x) => (S.data[x] = true)); if (t.length > 1) S.data.tipo_prim = t[0]; S.scoreCache = null;
      IFBRM.forEach((d) => d.items.forEach((it) => { if (itemAplicaAtual(it.id)) { S.data[it.id] = v; S.data['av2_' + it.id] = v; } })); S.scoreCache = null;
      const s = calcScores(); const cls = classificarCompleto(s.fuzzySum, faixaAtual(), s.types); const f = applyPonderacao(cls, faixaAtual(), s.types, S.data);
      out.push([a, m, v, t.join(), s.rawSum, s.fuzzySum, JSON.stringify(s.ds), f?.cls ?? null, faixaAtual()]);
    } return out; });
  const [x, y] = [await varre(pn), await varre(po)];
  assert.equal(x.length, y.length); assert.ok(x.length >= 288);
  const dif = x.filter((r, i) => JSON.stringify(r) !== JSON.stringify(y[i]));
  assert.equal(dif.length, 0, 'divergências: ' + JSON.stringify(dif.slice(0, 2)));
});
