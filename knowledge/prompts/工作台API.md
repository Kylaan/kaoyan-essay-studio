# 工作台 API 全集

```
BASE=http://127.0.0.1:5180
TOKEN=$(cat /home/kylaan/CodeField/work/dsh-work/essay-studio/data/tutor.token)
```

- 普通接口没有鉴权（服务只绑本机 / tailnet），写操作请按下面的语义使用。
- `/api/tutor/*` 需要请求头 `x-tutor-token`。
- 机器可读清单：`GET /api/tutor/endpoints`（带 header），返回本文件的接口数组。

## 读

| 方法 | 路径 | 返回 |
|---|---|---|
| GET | `/api/health` | `{ok, up, clients}` 存活检查 |
| GET | `/api/state` | 轻量状态：`meta / today / current / live / errorTop / errorTotal / trained`；`current` 跟**最新一次批改**（不是最新文件） |
| GET | `/api/bootstrap` | 全量快照（计划、题库、档案、语料、对话、批注），**体积大，别轮询** |
| GET | `/api/conversation?limit=50` | `{messages, stats}`，当前会话消息 |
| GET | `/api/articles` | 已入账文章：`id/title/score/outOf/at/noteCount` |
| GET | `/api/notes` | 用户的浮动便签 `{text, updatedAt}` |
| GET | `/api/bridge` | 工作台→DSH 投递桥状态 |
| GET | `/api/tutor/ping` | 当前日、总天数、已完成天数、最新分数 |
| GET | `/api/tutor/endpoints` | 本清单的机器可读版 |

`/api/events` 是 SSE（浏览器实时流），事件类型 `hello / state / conversation`；脚本里不要长连。

## 写

| 方法 | 路径 | body | 效果 |
|---|---|---|---|
| POST | `/api/tutor/grade` | `{day,score,outOf,band,title,version,essay,notes[],summary}` | 批改入账：分数/档位/逐句批注，`data/grades/`；批改页多一篇文章 |
| POST | `/api/tutor/retitle` | `{id,title}` | 改某条批改记录的展示标题 |
| POST | `/api/tutor/complete-day` | `{day}` | 标记完成并推进 |
| POST | `/api/progress/complete` | `{day}` | 同上（无鉴权版） |
| POST | `/api/progress/uncomplete` | `{day}` | 撤销某天完成，当前日可能回退 |
| PUT | `/api/notes` | `{text}` | 覆盖用户便签，**非用户要求不要动** |
| POST | `/api/submit` | `{questionId,title,words,checks,text}` | 记一条交稿到队列 |
| POST | `/api/upload?name=x.jpg` | 图片二进制 | 存手写稿，返回绝对路径 |
| POST | `/api/deliver` | `{text}` | 把消息投进 DSH 会话；**助教自己调会回环，别用** |

`notes[].quote` 必须逐字出现在 `essay` 里；`severity` 只用 `must / opt / keep`。

## 文件层（比接口更直接）

页面读的是 Markdown，改文件等于改数据，45 秒内自动生效：

| 文件 | 控制什么 |
|---|---|
| `knowledge/progress/助教工作流.md` | 阶段、天数、六步闭环、资料分工（计划页按表解析） |
| `knowledge/progress/错误档案.md` | 八类计数、逐篇记录、复发记录 |
| `knowledge/corpus/个人语料库.md` | 个人语料库 |
| `knowledge/submissions/*.md` | 每篇分数、档位、原文、错误分项 |
| `knowledge/真题2005-2026/题目数据.json` | 题库（78 题，建议只读） |

## 常用示例

```bash
# 查状态
curl -s "$BASE/api/state" | jq '{day:.today.n, score:.current.score, band:.current.band}'

# 入账（day 先 ping 取）
curl -s -X POST "$BASE/api/tutor/grade" -H "x-tutor-token: $TOKEN" -H 'content-type: application/json' -d '{
  "day": 3, "score": 16, "outOf": 20, "band": "第四档上限", "version": "2026B v1",
  "essay": "完整正文……",
  "notes": [{"quote":"...","problem":"...","fix":"...","severity":"must"}]
}'

# 标记完成
curl -s -X POST "$BASE/api/tutor/complete-day" -H "x-tutor-token: $TOKEN" -H 'content-type: application/json' -d '{"day":3}'
```

## 边界

1. **不要调 `/api/deliver`**：它把消息投回 DSH 会话，助教调用会自己触发自己。
2. **不要动 `/api/notes`**，除非用户明确让你改便签。
3. `/api/bootstrap` 只适合人工排障；轮询用 `/api/state`。
4. `complete-day` 幂等，重复调不会重复计数；`uncomplete` 之后当前日按“最大完成日 + 1”回退。
5. 改 Markdown 时保持表头不变，页面按固定表头解析；表格结构变了会读不到。
