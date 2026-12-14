from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests, bs4, re, json, hashlib, sys, fitz

sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'https://english.deyideyi.com/downloads/'
def main():
    r=requests.get(SOURCE,timeout=45);r.raise_for_status();r.encoding='utf-8'
    soup=bs4.BeautifulSoup(r.text,'html.parser')
    jobs=[]
    for a in soup.select('a[href]'):
        u=a['href'];m=re.search(r'/(20\d\d)-(eng[12]?)\.pdf',u)
        if m and 2005<=int(m[1])<=2026:
            jobs.append(dict(year=int(m[1]),paper=m[2],url=u,source_page=SOURCE,retrieved='2026-11-03'))
    assert len(jobs)==39,len(jobs)
    def download(j):
        folder=ROOT/'原始试卷';folder.mkdir(parents=True,exist_ok=True)
        p=folder/f"{j['year']}-{j['paper']}.pdf"
        if not p.exists():
            for attempt in range(3):
                try:
                    u=j['url'] if attempt==0 else j['url'].split('?')[0]
                    r=requests.get(u,timeout=35);r.raise_for_status()
                    assert r.content.startswith(b'%PDF'),r.content[:80]
                    p.write_bytes(r.content);break
                except Exception:
                    if attempt==2:raise
        doc=fitz.open(p)
        j.update(file=p.relative_to(ROOT).as_posix(),pages=len(doc),bytes=p.stat().st_size,sha256=hashlib.sha256(p.read_bytes()).hexdigest())
        j['tail_text']=[dict(page=i+1,text=doc[i].get_text()) for i in range(max(0,len(doc)-4),len(doc))]
        return j
    done=[]
    with ThreadPoolExecutor(max_workers=6) as pool:
        fs=[pool.submit(download,j) for j in jobs]
        for f in as_completed(fs):
            j=f.result();done.append(j);print(f"OK {j['year']} {j['paper']}: {j['pages']} pages",flush=True)
    done.sort(key=lambda j:(j['year'],j['paper']))
    (ROOT/'来源清单.json').write_text(json.dumps(done,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Downloaded',len(done),'papers',sum(j['bytes'] for j in done),'bytes')
if __name__=='__main__':main()
