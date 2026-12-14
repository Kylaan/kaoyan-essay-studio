from pathlib import Path
import json,re,hashlib,sys
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
sys.stdout.reconfigure(encoding='utf-8')
TOPICS='''2005-eng|辞职并道歉|养老“足球赛”
2006-eng|请求协助寻找希望工程资助对象|偶像崇拜：贝克汉姆
2007-eng|建议改善大学图书馆服务|球门与守门员：信心与视角
2008-eng|忘还房东 CD，致歉并提出解决办法|你一条腿，我一条腿：合作
2009-eng|向报社建议减少白色污染|网络的“近”与“远”
2010-eng1|国际会议招募志愿者通知|文化“火锅”
2010-eng2|感谢美国同事接待并邀请来华|发达国家与发展中国家手机用户数
2011-eng1|向朋友推荐电影|旅程之“余”：旅游垃圾
2011-eng2|祝贺亲属入学并建议如何准备大学生活|国内汽车市场部分品牌份额
2012-eng1|欢迎留学生并提供校园生活建议|半瓶水：不同心态
2012-eng2|投诉网购电子词典并要求解决|员工工作满意度调查
2013-eng1|邀请外教担任英语演讲比赛评委|毕业选择：升学、就业、创业、出国
2013-eng2|告知班级慈善义卖并鼓励参加|高校学生兼职情况
2014-eng1|向校长建议改善学生身体状况|相携：母女关系与孝亲
2014-eng2|向未来室友介绍生活习惯并咨询|中国城镇人口与乡村人口变化
2015-eng1|向读书俱乐部成员推荐书籍|手机时代的聚会
2015-eng2|夏令营活动介绍与志愿者招募通知|居民春节假期花销比例
2016-eng1|向新入学留学生介绍图书馆的通知|与其只提要求，不如做个榜样
2016-eng2|感谢朋友祝贺并提供翻译建议|高校学生旅游目的
2017-eng1|向新来的澳大利亚教授推荐景点|“有书”与“读书”
2017-eng2|接受中国文化演讲邀请并介绍内容|博物馆数量与参观人数
2018-eng1|邀请外籍专家参加毕业典礼|选课进行时
2018-eng2|取消拜访，致歉并另约时间|消费者选择餐厅的关注因素
2019-eng1|回复乡村小学支教项目咨询|途中：坚持登山
2019-eng2|向教授建议城市交通辩题及活动安排|本科毕业生去向
2020-eng1|留学生歌唱比赛通知|习惯：早完成与拖到最后
2020-eng2|介绍历史遗址游览安排并提供建议|高校学生手机阅读目的
2021-eng1|给准备来华求职的外国朋友建议|追求兴趣与自我怀疑
2021-eng2|邀请留学生参加线上会议|居民体育锻炼方式
2022-eng1|邀请英国教授组队参加创新比赛|校园讲座：是否愿意拓宽视野
2022-eng2|介绍校园美食节并邀请参加|快递业务量变动
2023-eng1|校园体育研究项目招募学生通知|龙舟比赛与乡村文化活动
2023-eng2|在艺术展和机器人展之间提出建议|中国居民健康素养水平
2024-eng1|回复关于中国古代科学家口头报告的求助|公园景象与公园数量增长
2024-eng2|提出古镇老屋保护调查计划并征求意见|劳动实践课学生主要收获
2025-eng1|回复手工艺展示活动介绍及筹备协助问题|居民主要耐用消费品拥有量
2025-eng2|介绍中国古典小说改编短剧并邀请参演|老年人主要日常休闲活动
2026-eng1|回复中国家书介绍与公开展出咨询|养老机器人接受度与首要关注点
2026-eng2|回应朋友家庭中国旅行视频并询问详情|对儿童户外活动的看法'''
records=json.loads((ROOT/'来源清单.json').read_text(encoding='utf-8'))
topics={row.split('|')[0]:row.split('|')[1:] for row in TOPICS.splitlines()}
labels={'eng':'英语（分卷前）','eng1':'英语一','eng2':'英语二'}
lines=['# 历年考研英语作文真题（2005—2026）','',
'收集日期：2026-11-03。共 **39 套试卷、78 道作文题**：2005—2009 年分卷前英语 5 套；2010—2026 年英语一、英语二各 17 套。','',
'## 快速使用','',
'- [离线图片浏览](离线浏览.html)：无需联网，按年份查看大小作文题目图片。',
'- [全部题干检索](全部题干检索.md)：查找电影、邀请、通知等关键词；图画与图表须查看图片。',
'- [来源与版本说明](来源与版本说明.md)：来源、已发现的疑点、核查范围。',
'- `题目/年份-卷别/题目.md`：每套试卷的英文题干、A/B 高清图片、PDF 页码与原始链接。',
'- `原始试卷/`：39 份原始下载 PDF，完整保留供追溯。',
'- `题目数据.json`、`来源清单.json`：供后续检索、抽题与程序读取，包含 78 题文本、图片路径、来源和 SHA-256。','',
'## 资料边界','',
'下载来源为 [得意英语公开真题 PDF](https://english.deyideyi.com/downloads/)，属于第三方整理版，不能标为官方核定原卷。本资料库的 PNG 是直接渲染的作文区域，未重新绘制或改写题图；英文文本来自 PDF 的文字层。已经检查 39 套均有 A/B 两题、所有题图及来信框完整保留，但没有对 78 题逐字作独立版本校勘。疑点单列，原始下载文件不作修改。','',
'下表中文主题是检索标签，不是官方作文标题或唯一立意。2005—2009 年不另造“英语二”目录，也不混入当年的 MBA 英语试题。','',
'## 年份与主题索引','',
'| 年份 | 试卷 | 小作文任务 | 大作文图画／图表 |',
'|---|---|---|---|']
for r in records:
    key=f"{r['year']}-{r['paper']}";a,b=topics[key]
    lines.append(f"| {r['year']} | [{labels[r['paper']]}](题目/{key}/题目.md) | {a} | {b} |")
(ROOT/'README.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
(ROOT/'主题索引.json').write_text(json.dumps(topics,ensure_ascii=False,indent=2),encoding='utf-8')
notes='''# 来源与版本说明

## 来源及保存方式

- 主来源：[得意英语真题下载页](https://english.deyideyi.com/downloads/)。39 个逐年 PDF 的实际 URL、下载日期、大小和 SHA-256 见 `来源清单.json`。
- `原始试卷`中的 PDF 为下载文件原样保存；不是本次重新排版生成的试卷，也不表示已确认其为官方扫描件。
- 每道题的 PNG 以 200 DPI 从 PDF 对应区域直接渲染，保留题干、图画、图表、中文图注及小作文的来信框。
- 文字层抽取时合并连续空白、移除页脚网址，未把范文混入题目。图表数据在文字层中的次序可能不反映实际行列，因此不能脱离图片解释这些数字。
- 2010—2024 年英语二的 A/B 两题通常分别在下载 PDF 的第 13、14 页。已分别提取，而非只保留最后一页。

## 已发现的版本或文字疑点

1. **2025 英语一 Part B**：主来源首句出现 `of 160-200 based`，缺少表示字数的 `words`。保留来源原貌，但不可将这个残缺句子当作规范英语。不同公开版的 Directions 亦有 `table`、`drawing` 等差异。可比较[启航所列题干](https://m-jixun.iqihang.com/index.php?a=show&c=index&catid=186&id=798880&m=content)和[中国考研网 PDF](https://cdn.download.chinakaoyan.com/wwwfile/2024/20241222101711.pdf)。本库不凭整理者推断静默改写原图。
2. **2018 英语一 Part A**：来源写为 `ANSEWER SHEET`，规范拼写为 `ANSWER SHEET`。原图和忠实抽取文本均保留来源拼写。
3. **2025 英语一 Part A**：来源中句中 `Show` 首字母大写，不应照搬为英语大小写规则。
4. **2017 英语一 Part A**：本来源没有出现 `about 100 words`。部分公开整理版同样未写，另一些考生回忆版含有该要求，例如[中国考研网回忆版](https://www.chinakaoyan.com/info/article/id/147547.shtml)。这里只记录版本差异，不声称已据官方原卷判定哪一版本逐字准确。
5. **2026 英语一 Part B**：图中接受度为完全接受 39.3%、部分接受 32.8%、不接受 27.9%；首要关注点为安全 46.3%、价格 24.9%、便利 10.7%。检索中存在把两组数据混置的网页解析。后续练习应直接读取本库图像，并在需要精确引用时再与其他原题版本核对，不能用机构范文反推题图。

## 核查范围

- 已核对目标年份覆盖：2005—2009 年 5 套、2010—2026 年两卷共 34 套，无重复或缺年。
- 已检查 39 份 PDF 可打开、78 道题均有 Directions 和分值；题目 PNG 可解码。
- 已逐套查看大小作文缩略图，确认作文题干、主要图片、图表及来信框完整，无明显裁切遗漏；高清图片供放大阅读。
- 中文主题索引依据保存题干及题图归纳，只作检索用途。
- 未宣称已经核对所有年份的每一个英文单词、图中数字或官方评分要求。后续正式练习遇到异文时，应增加独立来源并将勘误记录在本文件中。

## 复现

`工具/download_sources.py` 下载并记录原卷；`工具/build_collection.py` 提取图片、文本与离线浏览页；`工具/finish_index.py` 生成主题索引和完整性核查报告。运行需 Python、requests、beautifulsoup4、PyMuPDF、Pillow。所有路径均相对于本资料库，整体移动后仍可使用。
'''
(ROOT/'来源与版本说明.md').write_text(notes,encoding='utf-8')
for key in ['2017-eng1','2018-eng1','2025-eng1','2026-eng1']:
    p=ROOT/'题目'/key/'题目.md';s=p.read_text(encoding='utf-8')
    notice='> 本卷有已记录的版本或文字疑点，使用前请参阅[来源与版本说明](../../来源与版本说明.md)。\n\n'
    s=s.replace('## Part A',notice+'## Part A',1);p.write_text(s,encoding='utf-8')
expected={(y,'eng') for y in range(2005,2010)}|{(y,p) for y in range(2010,2027) for p in ['eng1','eng2']}
actual={(r['year'],r['paper']) for r in records};assert expected==actual and len(records)==39
tasks=json.loads((ROOT/'题目数据.json').read_text(encoding='utf-8'));assert len(tasks)==78
checks=[]
for r in records:
    p=ROOT/r['file'];assert hashlib.sha256(p.read_bytes()).hexdigest()==r['sha256']
    assert {t['part'] for t in r['writing']}=={'A','B'}
    for t in r['writing']:
        with Image.open(ROOT/t['image']) as im:
            im.verify()
        checks.append(f"{r['year']}-{r['paper']}-{t['part']}: OK")
missing=[]
for p in ROOT.rglob('*.md'):
    for link in re.findall(r'\]\(([^)]+)\)',p.read_text(encoding='utf-8')):
        if '://' not in link and not (p.parent/link.split('#')[0]).exists():missing.append((str(p),link))
assert not missing,missing
report=dict(date='2026-11-03',papers=39,tasks=78,png=78,source_hashes_verified=True,local_markdown_links_verified=True,coverage_verified=True,checks=checks)
(ROOT/'核查'/'完整性报告.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('PASS: 39 PDFs, 78 tasks, 78 PNGs, source hashes, year coverage and Markdown links.')
print('Total size MB:',round(sum(p.stat().st_size for p in ROOT.rglob('*') if p.is_file())/1024**2,1))
