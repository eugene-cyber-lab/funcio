// Compara a matriz do app (somente DADOS: IFBRM, DISC, ITEM_MIN_AGE) com as fichas do Volume 3 (2026) e com o Anexo II do GTI.
// Uso: node audit/ifbrm-2026/scripts/matrix_audit.cjs [caminho/app.html]
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(process.argv[2]||process.env.HOME+'/dev/funcio/app.html','utf8');
function grab(name){const i=html.indexOf('const '+name+'=');const j=html.indexOf('=',i)+1;let d=0,k=j;
  for(;k<html.length;k++){const c=html[k];if(c==='['||c==='{')d++;else if(c===']'||c==='}'){d--;if(d===0){k++;break;}}}
  return new Function('return '+html.slice(j,k))();}
const IFBRM=grab('IFBRM'),DISC=grab('DISC'),MIN=grab('ITEM_MIN_AGE');
const F=p=>path.join(__dirname,'..','fixtures',p);
const f=JSON.parse(fs.readFileSync(F('v3_fichas_extraidas.json'),'utf8'));
const gti=JSON.parse(fs.readFileSync(F('gti_anexo_idades_extraidas.json'),'utf8'));
const gtiCif=JSON.parse(fs.readFileSync(F('gti_anexo_codigos_cif_extraidos.json'),'utf8'));
const BANDS={'0 a 4 anos':'0-4','5 a 10 anos':'5-10','11 a 17 anos':'11-17','18 a 59 anos':'18-59','60 anos ou mais':'60+'};
const toYears=s=>{if(!s)return null;const m=s.match(/(\d+)\s*(meses|mes|ano)/i);if(!m)return null;return /mes/i.test(m[2])?+m[1]/12:+m[1];};
const bandOf=y=>y==null?null:y<5?'0-4':y<11?'5-10':y<18?'11-17':y<60?'18-59':'60+';
const bandStart={'0-4':0,'5-10':5,'11-17':11,'18-59':18,'60+':60};
const ficha={};
f.forEach(x=>{const n=x.h.match(/^(\d\.\d+)/)[1];const dis=Object.keys(BANDS).filter(b=>(x.disc||'').includes(b)).map(b=>BANDS[b]);
  ficha[n]={idade:x.idade,anos:toYears(x.idade),disc:dis,pdf:x.pdf};});
// Mapeamento por NOME (a numeração difere entre fontes): no app, i67 "6.8 Recursos econômicos" = ficha V3 "6.7"; app i66 "6.7 Manter/progredir" não tem ficha.
const V3NUM={i67:'6.7'};
const rows=[['atividade_app','id_app','codigo_cif_app','codigos_cif_gti_anexo','cif_app_consta_no_gti','ficha_v3','pdf_page_v3','idade_min_v3','idade_min_gti_anexo','faixa_min_app','faixa_da_idade_min_v3','diverg_faixa_min','idade_min_no_meio_da_faixa','faixas_disc_v3','faixas_disc_app','diverg_discriminante','observacao']];
const seen=new Set();
IFBRM.forEach(d=>d.items.forEach(it=>{
  const n=it.label.match(/^(\d\.\d+)/)[1];const key=V3NUM[it.id]||(it.id==='i66'?null:n);
  const fi=key?ficha[key]:null;if(fi)seen.add(key);
  const app=Object.keys(DISC).filter(b=>DISC[b].includes(it.id));
  const v3=fi?fi.disc:[];const same=fi&&JSON.stringify([...app].sort())===JSON.stringify([...v3].sort());
  const appMin=MIN[it.id]||'0-4';const b3=fi?bandOf(fi.anos):null;
  const mid=fi&&fi.anos!=null&&fi.anos>bandStart[b3];
  const g=gti[n];
  const gc=gtiCif[n]||[];const appc=it.code.split('/').map(x=>x.startsWith('d')?x:'d'+x);
  rows.push([it.label,it.id,it.code,gc.join(';')||'(nao extraido)',gc.length?(appc.every(c=>gc.includes(c))?'sim':'NAO'):'n/a',fi?key:'NAO',fi?fi.pdf:'',fi?fi.idade:'',g?g.idade:'(nao extraido)',appMin,b3||'',fi?(b3===appMin?'nao':'SIM'):'n/a',fi?(mid?'SIM':'nao'):'n/a',v3.join(';'),app.join(';'),fi?(same?'nao':'SIM'):'n/a',
    fi?'':'sem ficha no V3 2026 (V3 declara que atividades fora da matriz nao aparecem; nao verificavel se excluida)']);}));
const csv=rows.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n');
fs.writeFileSync(path.join(__dirname,'..','03_SCORING_MATRIX_AUDIT.csv'),csv+'\n');
const R=rows.slice(1);
console.log('itens app:',R.length,'| fichas V3:',Object.keys(ficha).length,'| fichas sem item app:',Object.keys(ficha).filter(n=>!seen.has(n)).join(','));
console.log('app sem ficha V3 ('+R.filter(r=>r[5]==='NAO').length+'):',R.filter(r=>r[5]==='NAO').map(r=>r[0]).join(' | '));
console.log('diverg discriminante:',R.filter(r=>r[15]==='SIM').length);
console.log('diverg faixa minima:',R.filter(r=>r[11]==='SIM').map(r=>r[0]+' v3='+r[7]+' app='+r[9]).join('\n  '));
console.log('idade minima no meio da faixa (app nao distingue):',R.filter(r=>r[12]==='SIM').length,R.filter(r=>r[12]==='SIM').map(r=>r[1]+':'+r[7]).join(', '));
console.log('CIF app nao consta no GTI:',R.filter(r=>r[4]==='NAO').map(r=>r[0]+' app='+r[2]+' gti='+r[3]).join(' | '));
console.log('discriminantes unicos no app:',new Set(Object.values(DISC).flat()).size);
