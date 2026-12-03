// Testes da função send-resultado v4 (migrations/004_send-resultado-ifbrm_v4.ts.txt) SEM rede, SEM credenciais e SEM e-mail real.
// Execução: handler carregado em Node com shim mínimo de Deno (Deno.env, Deno.serve) e fetch simulado (RPC de rate limit + Resend).
// LIMITAÇÃO: não é Deno real. Validar em Deno/Supabase real antes da implantação (docs/DEPLOY-CHECKLIST-FASE6.md).
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const mod = require('node:module');
const SRC = path.join(__dirname, '..', 'migrations', '004_send-resultado-ifbrm_v4.ts.txt');
const has = fs.existsSync(SRC); // migrations/ fica fora do git (D-052)
const T = (n, f) => test(n, { skip: !has && 'migrations/004 ausente (fora do git, D-052)' }, f);

function load(env, rpc) {
  let code = fs.readFileSync(SRC, 'utf8').replace(/^import "jsr:[^\n]*\n/m, '');
  code = mod.stripTypeScriptTypes(code);
  const sent = []; const rpcCalls = [];
  let handler;
  const Deno = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
  const fakeFetch = async (url, init) => {
    if (String(url).includes('/rest/v1/rpc/email_rate_hit')) {
      rpcCalls.push(JSON.parse(init.body));
      return rpc ? rpc(JSON.parse(init.body)) : { ok: true, json: async () => true };
    }
    if (String(url) === 'https://api.resend.com/emails') { sent.push(JSON.parse(init.body)); return { ok: true }; }
    throw new Error('fetch inesperado: ' + url);
  };
  new Function('Deno', 'fetch', code)(Deno, fakeFetch);
  return { handler, sent, rpcCalls };
}
const ENV = { RESEND_API_KEY: 'test-key-sintetica', SUPABASE_URL: 'http://localhost', SUPABASE_SERVICE_ROLE_KEY: 'test-service-sintetica' };
const ORIG = 'https://www.funcio.com.br';
const req = (body, o = {}) => new Request('http://localhost/fn', {
  method: o.method || 'POST', headers: { origin: o.origin ?? ORIG, 'content-type': 'application/json', 'x-real-ip': o.ip || '203.0.113.9' },
  body: o.method === 'OPTIONS' || o.method === 'GET' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
});
const DOMS = [1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: 'd' + i, dominio: i, nome: 'x' + i, soma: i }));
const base = (o = {}) => ({ email: 'sintetico@example.com', resultado: {
  classificacao: 'Moderado', status_classificacao: 'emitida', faixa_etaria: '18-59', escore_bruto: 40, escore_ajustado: 35.5,
  tipos: ['C1'], tipo_primario: 'C1', cids: ['G80'], dominios: DOMS, ...o } });
const run = async (body, opts, ctx) => { const c = ctx || load(ENV); const r = await c.handler(req(body, opts)); return { r, c, status: r.status, text: await r.text() }; };

T('compatibilidade com payload anterior (v3: sem status, classificacao textual, dominios só com nome)', async () => {
  const p = { email: 'sintetico@example.com', resultado: { classificacao: 'Grave', faixa_etaria: '60+', escore_bruto: 80, escore_ajustado: 70, tipos: ['C2'], cids: [], dominios: [{ nome: 'Mobilidade', soma: 9 }] } };
  const { status, c } = await run(p);
  assert.equal(status, 200); assert.equal(c.sent.length, 1);
  assert.match(c.sent[0].html, /Mobilidade/); assert.match(c.sent[0].subject, /Grave/);
});
T('completa classificada: título, cor, domínios', async () => {
  const { status, c } = await run(base());
  assert.equal(status, 200); assert.match(c.sent[0].subject, /Moderado/); assert.match(c.sent[0].html, /#f59e0b/);
  assert.equal(c.sent[0].to[0], 'sintetico@example.com');
});
T('completa sem classificação (conjunto reduzido, classificacao null): aceita e sinaliza', async () => {
  const { status, c } = await run(base({ classificacao: null, status_classificacao: 'nao_emitida_conjunto_discriminante_reduzido' }));
  assert.equal(status, 200); assert.match(c.sent[0].subject, /Sem classificação/); assert.match(c.sent[0].html, /não foi emitida/);
});
T('histórico: classificacao "Incompleto" com status de conjunto reduzido continua aceita', async () => {
  const { status } = await run(base({ classificacao: 'Incompleto', status_classificacao: 'nao_emitida_conjunto_discriminante_reduzido' }));
  assert.equal(status, 200);
});
T('rejeita payloads incoerentes', async () => {
  const casos = {
    'emitida sem classificação': base({ classificacao: null }),
    'emitida com classificação inválida': base({ classificacao: 'Foo' }),
    'emitida com Incompleto': base({ classificacao: 'Incompleto' }),
    'não emitida com classificação Grave': base({ status_classificacao: 'nao_emitida_conjunto_discriminante_reduzido', classificacao: 'Grave' }),
    'status nao_emitida_incompleta': base({ classificacao: null, status_classificacao: 'nao_emitida_incompleta' }),
    'status nao_emitida_tipo_ausente': base({ classificacao: null, status_classificacao: 'nao_emitida_tipo_ausente' }),
    'status desconhecido': base({ status_classificacao: 'x' }),
    'sem status e Incompleto': base({ status_classificacao: undefined, classificacao: 'Incompleto' }),
    'faixa inválida': base({ faixa_etaria: '99' }), 'sem escore_bruto': base({ escore_bruto: undefined }),
    'escore negativo': base({ escore_bruto: -1 }), 'e-mail inválido': { ...base(), email: 'a@b' }, 'e-mail ausente': { resultado: base().resultado },
    'sem resultado': { email: 'sintetico@example.com' },
  };
  for (const [n, p] of Object.entries(casos)) { const { status, c } = await run(p); assert.equal(status, 400, n); assert.equal(c.sent.length, 0, n); }
  assert.equal((await run('{json inválido')).status, 400);
});
T('metodologia: válida aparece; inválida/HTML é descartada', async () => {
  const ok = await run(base({ metodologia: 'ifbrm-2024.r3' })); assert.match(ok.c.sent[0].html, /Metodologia: ifbrm-2024\.r3/);
  const mal = await run(base({ metodologia: '<img src=x onerror=1>' })); assert.equal(mal.status, 200); assert.doesNotMatch(mal.c.sent[0].html, /Metodologia|onerror/);
  const sem = await run(base()); assert.doesNotMatch(sem.c.sent[0].html, /Metodologia:/);
});
T('segundo impedimento: aparece com nome oficial; igual ao primário ou sem primário é ignorado', async () => {
  const a = await run(base({ tipo_primario: 'C1', tipo_segundo: 'C5' }));
  assert.match(a.c.sent[0].html, /Impedimento principal: Físico/); assert.match(a.c.sent[0].html, /Segundo impedimento: Mental\/Psicossocial/);
  assert.doesNotMatch((await run(base({ tipo_primario: 'C1', tipo_segundo: 'C1' }))).c.sent[0].html, /Segundo impedimento/);
  assert.doesNotMatch((await run(base({ tipo_primario: null, tipo_segundo: 'C2' }))).c.sent[0].html, /Segundo impedimento/);
  assert.doesNotMatch((await run(base({ tipo_segundo: 'C9' }))).c.sent[0].html, /Segundo impedimento/);
});
T('idade efetiva: anos e meses; limites', async () => {
  const h = async (m) => (await run(base({ idade_efetiva_meses: m }))).c.sent[0].html;
  assert.match(await h(0), /Idade efetiva: 0 anos(?! e)/); assert.match(await h(125), /Idade efetiva: 10 anos e 5 meses/);
  assert.match(await h(240), /Idade efetiva: 20 anos</); assert.match(await h(1451), /Idade efetiva: 120 anos e 11 meses/);
  for (const m of [1452, -1, 12.5, '120', null]) assert.doesNotMatch(await h(m), /Idade efetiva/, String(m));
});
T('domínios: id estável usa nome oficial do servidor; nome do cliente não é exibido; legado por nome; escape', async () => {
  const doms = [{ id: 'd7', nome: '<b>FALSO</b>', soma: 3 }, { nome: '<script>alert(1)</script>', soma: 2 }, { id: 'd9', nome: 'Desconhecido ok', soma: 1 }, { id: 'd1' }];
  const { c } = await run(base({ dominios: doms })); const h = c.sent[0].html;
  assert.match(h, /Relações, vida comunitária, social e política/); assert.doesNotMatch(h, /FALSO/);
  assert.doesNotMatch(h, /<script>/); assert.match(h, /&lt;script&gt;/); assert.match(h, /Desconhecido ok/);
  assert.match(h, /Aprendizagem e aplicação de conhecimento/);
  assert.match((await run(base())).c.sent[0].html, /Educação, trabalho e vida econômica/); // nome oficial de 45 chars (D7 legado >40 não se perde)
});
T('nomenclatura oficial dos 5 tipos', async () => {
  const h = (await run(base({ tipo_primario: 'C4', tipo_segundo: 'C3' }))).c.sent[0].html;
  assert.match(h, /Intelectual/); assert.match(h, /Visual/);
});
T('escape HTML: CIDs fora do padrão descartados; ponderação escapada; sem injeção', async () => {
  const { c } = await run(base({ cids: ['G80', '<img onerror=1>', 'F84.0'], ponderado: true, cls_antes: 'Leve', tipos: ['C1', '<x>'] }));
  const h = c.sent[0].html; assert.match(h, /G80, F84\.0/); assert.doesNotMatch(h, /onerror|<x>/); assert.match(h, /Ponderação aplicada/);
  assert.doesNotMatch((await run(base({ ponderado: true, cls_antes: '<i>' }))).c.sent[0].html, /Ponderação aplicada/);
});
T('CORS: origem permitida, OPTIONS, origem negada, método', async () => {
  const c = load(ENV);
  const ok = await c.handler(req(base())); assert.equal(ok.headers.get('access-control-allow-origin'), ORIG); assert.equal(ok.headers.get('vary'), 'Origin');
  const op = await c.handler(req(null, { method: 'OPTIONS' })); assert.equal(op.status, 200); assert.match(op.headers.get('access-control-allow-methods'), /POST/);
  const neg = await c.handler(req(base(), { origin: 'https://evil.example' })); assert.equal(neg.status, 403); assert.equal(neg.headers.get('access-control-allow-origin'), ORIG);
  const sem = await c.handler(req(base(), { origin: '' })); assert.equal(sem.status, 403);
  assert.equal((await c.handler(req(null, { method: 'GET' }))).status, 405);
  assert.equal(c.sent.length, 1);
});
T('rate limit: 429 com Retry-After; três buckets só com hash; falha do RPC não derruba (fail-open)', async () => {
  const c = load(ENV, async () => ({ ok: true, json: async () => false }));
  const r = await c.handler(req(base())); assert.equal(r.status, 429); assert.equal(r.headers.get('retry-after'), '3600'); assert.equal(c.sent.length, 0);
  const c2 = load(ENV); await c2.handler(req(base()));
  assert.deepEqual(c2.rpcCalls.map((x) => x.p_bucket.split(':')[0]), ['ip', 'dest', 'global']);
  const raw = JSON.stringify(c2.rpcCalls); assert.doesNotMatch(raw, /203\.0\.113\.9|sintetico@example/);
  const c3 = load(ENV, async () => ({ ok: false, status: 500 })); assert.equal((await c3.handler(req(base()))).status, 200);
  const c4 = load({ RESEND_API_KEY: 'k' }); assert.equal((await c4.handler(req(base()))).status, 200); // sem env do banco: fail-open registrado
});
T('limite de tamanho: >20000 caracteres = 413 sem enviar nem consumir RPC', async () => {
  const c = load(ENV); const r = await c.handler(req(base({ dominios: [{ nome: 'a'.repeat(21000), soma: 1 }] })));
  assert.equal(r.status, 413); assert.equal(c.sent.length, 0); assert.equal(c.rpcCalls.length, 0);
});
T('sem RESEND_API_KEY: 503; nenhuma chamada externa', async () => {
  const c = load({ SUPABASE_URL: 'http://localhost' }); assert.equal((await c.handler(req(base()))).status, 503); assert.equal(c.sent.length, 0);
});
