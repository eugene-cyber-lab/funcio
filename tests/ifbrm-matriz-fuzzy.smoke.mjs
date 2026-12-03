// Matriz Original × Fuzzy na UI e no PDF (dados SINTÉTICOS; Supabase interceptado, nada é gravado).
// Uso: python3 -m http.server 8765 (na raiz) → [OUT=<dir>] node tests/ifbrm-matriz-fuzzy.smoke.mjs   (playwright resolvível a partir do cwd)
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = process.env.APP_URL || 'http://127.0.0.1:8765/app.html';
const OUT = process.env.OUT || '/tmp';
const out = []; let fails = 0;
const check = (n, c, extra = '') => { out.push((c ? 'PASS ' : 'FAIL ') + n + (extra ? '  ' + extra : '')); if (!c) fails++; };
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const errs = [];
await page.route(/supabase\.co/, route => route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: '' }));
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
page.on('dialog', d => d.accept());
await page.goto(base);
await page.waitForFunction(() => typeof calcScores === 'function');
await page.check('#lgpd_chk'); await page.evaluate(() => startApp());

// Avaliação sintética: 18–59, Visual (C1..C5: C3 → D3 e D5), nascida cega (emblemática).
await page.evaluate(() => {
  S.data = { faixa: '18-59', C1: true, C3: true, tipo_prim: 'C1', tipo_seg: 'C3', fz_C3_born: true, sexo: 'F', uf: 'SP' }; S.scoreCache = null; // Físico principal + Visual segundo (D3 comum)
  const cyc = [100, 75, 50, 25];
  IFBRM.forEach((d, di) => d.items.forEach((it, k) => {
    if (!itemApplies(it.id, '18-59')) return;
    let a1 = cyc[(di + k) % 4], a2 = cyc[(di + k + 1) % 4];
    if (di === 2) { a1 = it.id === 'i31' ? 25 : 100; a2 = k % 2 ? 100 : 75; }      // D3: Av1 mínimo 25; Av2 100/75 (só emblemática)
    if (di === 4) { a1 = it.id === 'i52' ? 50 : 100; a2 = k % 2 ? 100 : 75; }      // D5: Av1 mínimo 50; Av2 100/75
    S.data[it.id] = a1; S.data['av2_' + it.id] = a2;
  }));
  S.scoreCache = null; goTo(9);
});
await page.waitForTimeout(800);
const ui = await page.evaluate(() => {
  const mm = matrizFuzzyModel(), c = calcScores();
  document.getElementById('matriz-fuzzy').open = true;
  const t = document.getElementById('matriz-tabela');
  const hdr = [...t.querySelectorAll('thead th')].map(x => x.textContent.trim());
  const byId = {}; t.querySelectorAll('tr[data-id]').forEach(tr => { byId[tr.dataset.id] = [...tr.children].map(x => x.textContent.trim()); });
  const subs = [...t.querySelectorAll('tr[data-sub]')].map(tr => ({ k: tr.dataset.sub, v: [...tr.children].slice(1).map(x => x.textContent.trim()) }));
  const tot = [...t.querySelector('tr[data-total]').children].map(x => x.textContent.trim());
  return { mm: JSON.parse(JSON.stringify(mm)), hdr, byId, subs, tot, text: document.getElementById('matriz-fuzzy').innerText, motivos: document.getElementById('matriz-motivos').innerText, raw: [c.av[1].rawSum, c.av[1].fuzzySum, c.av[2].rawSum, c.av[2].fuzzySum], nd: document.querySelectorAll('#matriz-tabela tr[data-id]').length };
});
check('UI: cabeçalhos ID/Atividade/Av1 Original/Av1 Fuzzy/Av2 Original/Av2 Fuzzy', JSON.stringify(ui.hdr) === JSON.stringify(['ID', 'Atividade', 'Discriminante', 'Av1 Original', 'Av1 Fuzzy', 'Av2 Original', 'Av2 Fuzzy']), JSON.stringify(ui.hdr));
const allRows = ui.mm.dominios.flatMap(d => d.linhas);
check('UI: uma linha por atividade aplicável', ui.nd === allRows.length, `${ui.nd}/${allRows.length}`);
let ok = true, why = '';
for (const r of allRows) {
  const cells = ui.byId[r.oficial]; const exp = [r.oficial, r.nome, r.discriminante ? 'Sim' : 'Não', String(r.o1 ?? '—'), String(r.f1 ?? '—') + (r.rev1 ? '*' : ''), String(r.o2 ?? '—'), String(r.f2 ?? '—') + (r.rev2 ? '*' : '')];
  if (!cells || JSON.stringify(cells) !== JSON.stringify(exp)) { ok = false; why = `${r.oficial}: ${JSON.stringify(cells)} ≠ ${JSON.stringify(exp)}`; break; }
}
check('UI: cada linha exibida = valor do motor (ID, nome, disc., original, fuzzy, *)', ok, why);
check('UI: há atividades revalorizadas e não discriminantes na amostra', allRows.some(r => r.rev1) && allRows.some(r => r.rev2) && allRows.some(r => !r.discriminante));
check('UI: legenda metodológica exata', ui.text.includes('Atividade não discriminante: não integra diretamente o somatório final, mas pode influenciar a revalorização pelo Fuzzy.'));
check('UI: sem a expressão isolada "(informativa)"', !/\(informativa\)/.test(ui.text));
check('UI: subtotais separam discriminantes e não discriminantes', ui.subs.some(s => s.k === 'disc') && ui.subs.some(s => s.k === 'inf') && /soma das atividades não discriminantes/.test(ui.text) && !/meramente informativa/.test(ui.text) && /soma das atividades discriminantes/.test(ui.text));
const sd = ui.subs.filter(s => s.k === 'disc').map(s => s.v.slice(-4).map(Number));
const sum = i => sd.reduce((a, v) => a + v[i], 0);
check('UI: Σ subtotais discriminantes = somatório do motor (Av1/Av2, Original/Fuzzy)', JSON.stringify([sum(0), sum(1), sum(2), sum(3)]) === JSON.stringify(ui.raw), JSON.stringify([sum(0), sum(1), sum(2), sum(3)]) + ' vs ' + JSON.stringify(ui.raw));
check('UI: linha de somatório final = motor', JSON.stringify(ui.tot.slice(-4).map(Number)) === JSON.stringify(ui.raw));
check('UI: motivos de acionamento por avaliador (domínios relevantes D3 e D5)', /Avaliador 1:.*Visual.*D3 e D5.*ACIONADO/.test(ui.motivos) && /Avaliador 2:.*Visual.*D3 e D5.*ACIONADO.*a pessoa já não enxergava ao nascer/s.test(ui.motivos), ui.motivos.replace(/\n/g, ' | ').slice(0, 300));
check('UI: versão metodológica exibida', /funcio_v3_2av_r1/.test(ui.text));
check('UI: dois impedimentos nos motivos (principal Físico e segundo Visual) e domínio D3 comum sem duplicar', /Impedimento principal Físico/.test(ui.motivos) && /Segundo impedimento Visual/.test(ui.motivos) && ui.mm.dominios.flatMap(d => d.linhas).length === new Set(ui.mm.dominios.flatMap(d => d.linhas.map(l => l.id))).size);
// Tela do impedimento: segundo impedimento é escolha explícita (nunca inferido)
const selUi = await page.evaluate(() => {
  const r = {}; S.data.tipo_seg = ''; S.scoreCache = null; goTo(1);
  const grp = [...document.querySelectorAll('input[name=tseg]')].length;
  r.opcoesSegundo = grp; r.segundoInferido = calcScores().segundo;
  const el = [...document.querySelectorAll('.ri')].find(x => /Visual/.test(x.textContent) && x.querySelector('input[name=tseg]'));
  el.click(); r.segundoEscolhido = calcScores().segundo; r.fuzzyTypes = calcScores().fuzzyTypes.join(',');
  S.data.tipo_seg = 'C3'; S.scoreCache = null; goTo(9); return r;
});
check('UI: segundo impedimento exige escolha explícita (Nenhum + tipos marcados)', selUi.opcoesSegundo === 2 && selUi.segundoInferido === null && selUi.segundoEscolhido === 'C3' && selUi.fuzzyTypes === 'C1,C3', JSON.stringify(selUi));
await page.screenshot({ path: OUT + '/matriz-ui.png', fullPage: false });
await page.locator('#matriz-fuzzy').scrollIntoViewIfNeeded();
await page.screenshot({ path: OUT + '/matriz-ui-matriz.png' });

// Conjunto discriminante reduzido (idade efetiva 2a0m, faixa 0–4: 8 de 14 discriminantes aplicáveis): pontuação sim, classificação não.
const keepData = await page.evaluate(() => JSON.stringify(S.data));
const red = await page.evaluate(() => {
  S.data = { idade_anos: 2, idade_meses: 0, C1: true, sexo: 'F', uf: 'SP', lgpd_ok: true };
  IFBRM.forEach(d => d.items.forEach(it => { if (itemAplicaAtual(it.id)) { S.data[it.id] = 100; S.data['av2_' + it.id] = 75; } }));
  sv('faixa', faixaDeIdade(24)); S.scoreCache = null; goTo(9);
  const c = calcScores();
  return { text: document.getElementById('content').innerText, banner: !!document.querySelector('.cls-banner'), faixa: c.faixa, aplic: c.conjunto.aplicaveis, val: c.conjunto.validados, completo: c.completo, score: c.fuzzySum };
});
check('UI: conjunto reduzido (2a, 0–4: 8 de 14) → completo, pontuação apresentada, sem classificação', red.completo && !red.banner && red.aplic === 8 && red.val === 14 && red.score > 0 && /Classificação de gravidade não emitida/.test(red.text) && /não cria réguas próprias, normalizações ou extrapolações/.test(red.text) && /Escore ajustado/.test(red.text), JSON.stringify({ aplic: red.aplic, val: red.val, score: red.score }));
{
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.evaluate(() => gerarPDF('resumido'))]);
  const f = `${OUT}/laudo_sintetico_sem_classificacao.pdf`; await dl.saveAs(f);
  check('PDF sem classificação (conjunto reduzido) gerado', fs.readFileSync(f).slice(0, 5).toString() === '%PDF-');
}
await page.evaluate(d => { S.data = JSON.parse(d); S.scoreCache = null; goTo(9); }, keepData);
for (const m of ['completo', 'resumido']) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.evaluate(m => gerarPDF(m), m)]);
  const f = `${OUT}/laudo_sintetico_${m}.pdf`; await dl.saveAs(f);
  const b = fs.readFileSync(f); check(`PDF ${m} gerado`, b.slice(0, 5).toString() === '%PDF-', `${b.length} bytes`);
}
check('sem erros de console/página', errs.length === 0, errs.join(' | ').slice(0, 300));
console.log(out.join('\n')); console.log(fails ? `FALHAS: ${fails}` : 'TUDO OK');
await browser.close(); process.exit(fails ? 1 : 0);
