import re,json,sys
t=open('txt/V3.txt',encoding='utf8').read()
pages=re.split(r'=====PDFPAGE (\d+)=====\n',t)
out=[]
for i in range(1,len(pages),2):
    p=int(pages[i]); b=pages[i+1]
    if 'Idade mínima de avaliação' in b:
        lines=[l for l in b.split('\n') if l.strip()]
        # heading: first line matching ^\d\.\d+ 
        h=next((l for l in lines if re.match(r'^\d\.\d+ ',l)),None)
        m=re.search(r'Idade mínima de avaliação\n(.*?)\nFaixas etárias discriminantes\n(.*?)\nDescrição oficial',b,re.S)
        cif=re.findall(r'\b[bds]\d{3,4}\b',b)
        out.append(dict(pdf=p,h=h,idade=m.group(1).strip() if m else None,disc=m.group(2).strip().replace('\n',' ') if m else None,cif=sorted(set(cif))))
json.dump(out,open('fichas.json','w'),ensure_ascii=False,indent=1)
print(len(out))
for o in out: print(o['pdf'],'|',o['h'],'|',o['idade'],'|',o['disc'],'|',o['cif'])
