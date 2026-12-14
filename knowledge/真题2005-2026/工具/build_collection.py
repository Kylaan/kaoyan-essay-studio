from pathlib import Path
import json,re,sys,fitz,html
from PIL import Image,ImageOps,ImageDraw

sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).resolve().parents[1]
LABELS={'eng':'英语（分卷前）','eng1':'英语一','eng2':'英语二'}

def locate(doc,label):
    hits=[]
    for i in range(len(doc)-3,len(doc)):
        rects=doc[i].search_for(label)
        if rects:hits.append((i,min(r.y0 for r in rects)))
    assert hits, label
    return hits[-1]

def clean(s):
    lines=[re.sub(r'\s+',' ',x).strip() for x in s.splitlines()]
    return '\n'.join(x for x in lines if x and 'deyideyi' not in x)

def main():
    records=json.loads((ROOT/'来源清单.json').read_text(encoding='utf-8'))
    alltext=[];web=[];tasks=[]
    for rec in records:
        year,paper=rec['year'],rec['paper'];key=f'{year}-{paper}'
        title=f'{year} 年{LABELS[paper]}'
        folder=ROOT/'题目'/key;folder.mkdir(parents=True,exist_ok=True)
        doc=fitz.open(ROOT/rec['file']);a=locate(doc,'Part A');b=locate(doc,'Part B')
        assert a[0]<=b[0]
        parts=[]
        for kind,(pno,y) in [('A',a),('B',b)]:
            p=doc[pno]
            bottom=b[1]-7 if kind=='A' and a[0]==b[0] else p.rect.height-46
            clip=fitz.Rect(24,y-7,p.rect.width-24,bottom)
            text=clean(p.get_text(clip=clip,sort=True))
            assert 'Directions' in text,(key,kind,text)
            assert '(10 points)' in text if kind=='A' else ('150' in text or '160' in text or '200' in text),(key,kind)
            png=folder/f'{kind}.png'
            p.get_pixmap(dpi=200,clip=clip,alpha=False).save(png)
            part=dict(part=kind,page=pno+1,text=text,image=png.relative_to(ROOT).as_posix(),clip=list(clip))
            parts.append(part)
            tasks.append(dict(year=year,paper=paper,**part))
        rec.pop('tail_text',None);rec['writing']=parts
        md=[f'# {title}作文真题','',f'[返回总索引](../../README.md) · [下载原始试卷](../../{rec["file"]})','',
            f'- 来源：[得意英语真题下载页]({rec["source_page"]})；[PDF 原始链接]({rec["url"]})',
            '- 获取日期：2026-11-03。第三方整理试卷，非官方核定版本。',
            '- 下方图片由下载的 PDF 作文区域直接渲染，保留图画、图表及来信材料；文字从 PDF 提取，仅作检索辅助，图文冲突时先核对图片及其他来源。','']
        for part in parts:
            label='小作文' if part['part']=='A' else '大作文'
            md += [f'## Part {part["part"]} · {label}',f'原 PDF 第 {part["page"]} 页。','',f'![{title}{label}]({part["part"]}.png)','', '### 可检索题干（PDF 提取）','', '```text',part['text'],'```','']
            alltext += [f'## {title} · {label}','',part['text'],'']
        (folder/'题目.md').write_text('\n'.join(md),encoding='utf-8')
        web.append(f'<article id="{key}"><h2>{html.escape(title)}</h2><a href="{rec["file"]}">原始试卷 PDF</a>'+''.join(f'<h3>Part {x["part"]}</h3><img loading="lazy" src="{x["image"]}" alt="{title} Part {x["part"]}">' for x in parts)+'</article>')
    (ROOT/'来源清单.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
    (ROOT/'题目数据.json').write_text(json.dumps(tasks,ensure_ascii=False,indent=2),encoding='utf-8')
    (ROOT/'全部题干检索.md').write_text('# 全部作文题干检索\n\n仅供搜索；图画、图表、表格及版面请查看各题 PNG 与原始 PDF。文本未逐字独立校勘，不应当作官方定稿。\n\n'+'\n'.join(alltext),encoding='utf-8')
    nav=''.join(f'<a href="#{r["year"]}-{r["paper"]}">{r["year"]} {LABELS[r["paper"]]}</a>' for r in records)
    (ROOT/'离线浏览.html').write_text('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>历年作文真题 2005—2026</title><style>body{font:16px system-ui;margin:0;background:#f4f3ef;color:#25302d}header,main{max-width:1000px;margin:auto;padding:24px}nav{display:flex;flex-wrap:wrap;gap:10px}a{color:#156851}nav a{background:white;padding:6px 10px;border-radius:6px}article{background:white;padding:24px;margin:28px 0;border-radius:12px}img{display:block;max-width:100%;height:auto;margin:auto}h3{border-top:1px solid #ddd;padding-top:16px}</style><header><h1>历年作文真题 · 2005—2026</h1><p>2005—2009 分卷前英语；2010—2026 英语一、英语二。共 39 套、78 题。</p><p>第三方试卷整理版，非官方核定版本。图片直接从下载 PDF 渲染，来源与页码详见各题 Markdown 和来源清单。</p><nav>'+nav+'</nav></header><main>'+''.join(web)+'</main></html>',encoding='utf-8')
    qa=ROOT/'核查';qa.mkdir(exist_ok=True)
    for kind in ['A','B']:
        selected=[t for t in tasks if t['part']==kind]
        for batch in range(0,len(selected),10):
            entries=selected[batch:batch+10];sheet=Image.new('RGB',(1500,1800),'#dddddd');draw=ImageDraw.Draw(sheet)
            for pos,t in enumerate(entries):
                x=(pos%3)*500;y=(pos//3)*450
                im=Image.open(ROOT/t['image']);im.thumbnail((480,412))
                sheet.paste(im,(x+(500-im.width)//2,y+28))
                draw.text((x+12,y+8),f"{t['year']}-{t['paper']} {kind} / p{t['page']}",fill='black')
            sheet.save(qa/f'contact-{kind}-{batch//10+1}.jpg',quality=90)
    print('Built',len(records),'papers',len(tasks),'tasks')
    for r in records:
        a=r['writing'][0]['text'].replace('\n',' ')
        print(f"{r['year']}-{r['paper']}: {a[:380]}")
if __name__=='__main__':main()
