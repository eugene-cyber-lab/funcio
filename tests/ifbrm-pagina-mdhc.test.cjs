'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'ifbrm.html'), 'utf8');
const BASE = 'https://www.gov.br/mdh/pt-br/navegue-por-temas/pessoa-com-deficiencia/acoes-e-programas/avaliacao-biopsicossocial';

test('P-01 /ifbrm liga a página oficial dos manuais do MDHC e aos 3 volumes', () => {
  assert.ok(html.includes('id="manuais-mdhc"'));
  assert.ok(html.includes('href="#manuais-mdhc"'));
  assert.ok(html.includes(BASE + '/manuais-da-avaliacao-biopsicossocial"'));
  for (const v of ['V1', 'V2', 'V3']) assert.ok(html.includes('Anexo_' + v + '_Publicacao_Digital.pdf'), v);
});

test('P-02 a seção declara independência e não reproduz os manuais', () => {
  const sec = html.split('id="manuais-mdhc"')[1].split('id="escala"')[0];
  assert.match(sec, /projeto independente, sem vínculo com o MDHC/);
  assert.match(sec, /sem reproduzi-los/);
  assert.ok(sec.length < 4000);
});
