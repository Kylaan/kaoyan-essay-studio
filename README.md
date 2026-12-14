# 考研英语写作工作流 · 可复用包

一套能独立运行的写作训练系统：**题库 + 本地工作台 + 助教协议**。

它解决的问题不是"没有模板"，而是**"今天写什么、写完怎么改、错在哪、考前背什么"没有闭环**。
批改结果会变成可以逐句看红笔批注的页面，分数与错误会累计成档案。

---

## 1. 5 分钟跑起来

需要 **Node.js 22+**。

```bash
./install.sh      # 安装依赖 + 构建前端（第一次约 1 分钟）
./start.sh        # 启动
# 浏览器打开 http://127.0.0.1:5180
```

打开后先改 `config.json` 的两个日期：

```json
{ "examDate": "2026-12-19", "startDate": "2026-11-06" }
```

- `examDate` 决定"距离考试多少天"和冲刺刻度
- `startDate` 决定"今天是第几天"（30 天计划从这天算）

改完重启一次：`./stop.sh && ./start.sh`。

---

## 2. 里面有什么

| 目录 | 内容 |
|---|---|
| `knowledge/真题2005-2026/` | 39 套 78 题，每题带 `A.png` / `B.png` 题图与 `题目.md`（唯一题库） |
| `knowledge/markdown/` | **空目录 + 投放规范**。把你的模板书/范文集转成 md 放进来，助教按规范检索（见第 3 节） |
| `knowledge/prompts/` | 评分尺（152 行六段报告）、助教协议模板、接口文档 |
| `knowledge/progress/` | 错误档案（八类计数）、助教工作流、图表描述规则 |
| `knowledge/corpus/` | 个人语料库（现在是空模板，等你的句子） |
| `knowledge/submissions/` | 每篇稿件与批改归档（现在是空） |
| `server/` `web/` | 工作台后端（Express）与前端（React + Vite） |
| `data/` | 运行时数据：批改记录 `grades/`、交稿队列 `queue.json`、进度 `progress.json`、题图缩略图 |
| `demo/` | 一段演示会话，让"对话记录"页有内容 |
| `deploy/` `plugin/` `tools/` | 部署脚本、插件、题图缩略图生成器 |

本包**不附带任何模板书**。你要用的资料，按第 3 节的规范放进 `knowledge/markdown/` 即可。

---

## 3. 放你自己的模板（这是本包的用法）

`knowledge/markdown/` 是一个**由规范驱动的资料区**，工作台不渲染它，**助教按它检索**。

### 3.1 三步

```bash
# ① 把书转成 markdown（PDF 用 pdftotext，其它直接改后缀）
pdftotext -layout 我的模板书.pdf knowledge/markdown/01-某书-大作文模板.md

# ② 给文件加头部（必须有，助教靠它判断类型）
cat > /tmp/head.txt <<'H'
---
source: 某书 / 某 UP 主
year: 2005-2026
type: 大作文模板
updated: 2026-01-01
---
H
cat /tmp/head.txt knowledge/markdown/01-某书-大作文模板.md > /tmp/x && mv /tmp/x knowledge/markdown/01-某书-大作文模板.md

# ③ 自检
for f in knowledge/markdown/*.md; do head -1 "$f" | grep -q '^---$' || echo "缺头部: $f"; done
```

### 3.2 命名与类型

```
<两位序号>-<来源>-<类型>.md
```

类型只许六个：`大作文模板` / `小作文模板` / `范文` / `话题语料` / `主题词` / `首段`。
**序号即检索优先级，小的先看。** 完整规范见 `knowledge/markdown/README.md`。

### 3.3 为什么要规范，而不是随便扔

助教每篇只查 3–4 次，不做全库扫描。**头部里的 `type` 决定了它先看哪个文件。** 没有头部的文件，等于没放。


---

## 4. 七个页面

| 页面 | 用途 |
|---|---|
| 今日 | 第 N 天任务、冲刺刻度、错误 TOP3、四行自检 |
| 计划 | 30 天阶段排期、六步闭环、资料分工 |
| 写作 | 题图 + 题干、倒计时环、实时词数、草稿本地保存、提交 |
| 批改 | **左侧原文画线 + 右侧批注卡 + SVG 箭头**；对话记录 |
| 档案 | 八类错误条形图、复发记录、逐篇记录 |
| 语料 | 按分区展示语料库，候选句可收入 |
| 题库 | 78 题筛选、随机一题、缩略图 |

---

## 5. 接入你自己的助教（关键一步）

工作台**不调用任何模型**。它只做两件事：**读文件**、**收 POST**。
所以"接入 GPT / Claude / Codex / DSH / 本地模型"都是同一件事——**让助教去调这几个接口**。

### 4.1 给助教的第一句话

把 `knowledge/prompts/助教协议-模板.md`（换成你自己的日期与目标）发给它，再加一句：

```
你可以调本地工作台接口来入账。接口文档在 knowledge/prompts/工作台接口.md。
工作目录是 <这个包解压后的绝对路径>。
```

### 4.2 三个必用接口

```bash
BASE=http://127.0.0.1:5180
T=$(cat data/tutor.token)          # 首次启动后自动生成

# ① 看状态（当前第几天、最新分数）
curl -s -H "x-tutor-token: $T" $BASE/api/tutor/ping

# ② 批改入账（分数 + 批注 + 档位）
curl -s -X POST $BASE/api/tutor/grade \
  -H "x-tutor-token: $T" -H "content-type: application/json" \
  -d '{"day":3,"score":15,"outOf":20,"band":"第四档中上",
       "title":"2025 英一 大作文","version":"初稿",
       "essay":"<纯英文正文>",
       "summary":"一句总评",
       "notes":[{"quote":"<逐字切片>","problem":"<问题>","fix":"<改法>","severity":"must"}]}'

# ③ 标记某天完成（助教问过你再调）
curl -s -X POST $BASE/api/tutor/complete-day \
  -H "x-tutor-token: $T" -H "content-type: application/json" -d '{"day":3}'
```

### 4.3 三条死规则

1. **`day` 先 ping 取**，不要写死。
2. **`notes[].quote` 必须是 `essay` 的逐字切片**——包含错拼、包含多余空格。对不上就静默不显示（不报错）。
3. **`essay` 只放纯英文正文**。学生复制时带来的"【我想改好这篇】"这类中文前言要剥掉。

### 4.4 出题必须带题图链接

写作页靠正则自动切题：

```
题目/(\d{4})-(eng\d?)/([AB])\.png
```

助教出题时正文里出现 `[B.png](knowledge/真题2005-2026/题目/2023-eng1/B.png)`，页面就会切到那道题。**不带链接，页面停在前一道题。**

### 4.5 让"对话记录"显示助教的话

`config.json` 的 `sessionFile` 指向一个会话文件。默认是 `demo/session.v4.jsonl.zstd`（演示用）。

- 用 DSH：指向 `~/.dsh/sessions/.../session.v4.jsonl.zstd`
- 用 Codex：Codex 的 `rollout-*.jsonl` 格式不同，需要改 `server/session.mjs` 的解析（字段映射见 `knowledge/prompts/工作台接口.md` 末尾）

**不改也能用**：分数、批注、档案、语料全都不依赖会话文件，只依赖接口与 md。

---

## 6. 目录契约（助教要遵守）

| 文件 | 谁写 | 写什么 |
|---|---|---|
| `knowledge/submissions/*.md` | 助教 | 每篇全文 + 扣分项 + 用时 + 一句判断 |
| `knowledge/progress/错误档案.md` | 助教 | 八类计数 + 逐篇一行 + 复发记录（表头别改） |
| `knowledge/corpus/个人语料库.md` | 助教 | 自造区只收学生写的；教材/教师句子进第五区 |
| `data/grades/*.json` | 接口 | 批改记录，页面读它画批注 |

页面 45 秒轮询 md，接口写入即时生效。改 md 不用重启。

---

## 7. 常见问题

**Q：能换端口吗？**
`config.json` 的 `port`；`bind` 是监听地址数组（想局域网访问加你的内网 IP）。

**Q：批改页空的？**
批改页优先读 `data/grades/*.json`。包里有 2 条演示记录（两篇满分范文），能看到批注样式。你自己的稿子入账后会出现在下拉里。

**Q：能给多个人用吗？**
没有账号系统，默认单用户。多人用请各自解压一份。

**Q：必须联网吗？**
不必。工作台、题库、模板都在本地。只有你自己选的模型需要网络。

**Q：助教写的分数口径不统一怎么办？**
在助教协议里写死：**只用考场标准打分，训练期自设的约束不进分数**（协议模板里已有这条）。

---

## 8. 它和"作文模板包"的区别

| | 模板包 | 这套 |
|---|---|---|
| 给什么 | 句子 | 句子 + **每天写什么** + **写完怎么改** + **错在哪累计** |
| 输出 | 一个 PDF | 一个能跑的系统 + 会累积的档案 |
| 复利 | 无 | 每篇都进错误档案与语料库，考前只默写自己写对过的句子 |

---

## 9. 参考

- 评分尺：`knowledge/prompts/考研英语一作文批改-可复用Prompt.md`
- 接口：`knowledge/prompts/工作台接口.md`
- 助教人设：`knowledge/prompts/助教协议-模板.md`
- 排期模板：`knowledge/progress/助教工作流.md`
