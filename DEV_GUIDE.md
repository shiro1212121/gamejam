# 搜神榜 — 开发文档（AI 接手指南）

> **给下一位 AI 的第一句话**：读完本文件即可开始修改本工程。不要凭记忆推测设计，不要"顺手优化"下面的机制——
> 很多看起来很怪的写法，都是被玩家体验反复推翻后定下来的，第 7 节逐条写了原因。

- 工程路径：`C:\project\gamejam`（从 `https://github.com/shiro1212121/gamejam` 克隆）
- 文档对应版本：`SPEC_VERSION = 0.7.0-config-studio`
- 最后核对：2026-12-11
- 本文中的行号仅作**定位参考**，版本演进后会漂移；**以函数名 / 选择器名为准**。

---

## 0. 怎么读这份文档（元指令）

### 0.1 四份"事实来源"，不要互相复制

| 文件 | 唯一职责 | 禁止做什么 |
|---|---|---|
| **`DEV_GUIDE.md`（本文）** | 工程思路、架构、维护方式、验证闭环 | 不要在这里写具体数值或完整玩法规则 |
| **`src/spec.ts`** → `GAME_SPEC` | 玩法规格与**设计意图**（游戏是什么、想传达什么感受） | 不要写数值；不要写代码结构说明 |
| **`src/data/game.json`** | **全部**可调数值、内容表与固定地图（随包发布） | 不要手写流程逻辑；不要手改 `dist/` 里的副本 |
| **`src/config.ts`** | 把配置装配成各模块在用的常量名 + 无法 JSON 化的派生函数 | 不要在这里写死数值或内容；不要写流程逻辑 |

四者是分工，不是四份备份。数值 / 内容 / 地图只在 `game.json` 改（推荐用可视化配置台），
规则描述只在 `spec.ts` 改，改法只在本文改。**复制 = 下一轮必然漂移。**
`src/data/load.ts` 负责加载与本地草稿覆盖，`src/data/validate.ts` 是唯一的不变量校验实现。

### 0.2 每次开工的标准动作

1. 读 `DEV_GUIDE.md`（本文）→ 读 `src/spec.ts` 的 `GAME_SPEC`（尤其「高层目标」和「界面结构」）。
2. 明确这次要改的是**配置 / 机制 / 表现 / 流程**中的哪一类，再按第 8 节找到唯一该改的文件。
   只改数值 / 内容 / 地图 → 用配置台（第 8.11 节），不要动源码。
3. 动手前先读那个文件的**当前内容**（不要引用上一次对话的记忆）。
4. 改完跑第 10 节的验证闭环，并同步第 13 节的三处。

### 0.3 与需求方协作的方式（很重要）

- 需求方把**玩家感受**放在机制之上：先问「这一改动会给玩家带来什么感觉」，再谈数值和代码。
  任何机制如果削弱了「进图前配装的决策感」或「撤离瞬间的得失心跳」，优先砍机制。
- 需求方会主动推翻已有的表达框架、重新定义问题。当讨论方向偏了，他会叫停并重新定框——
  这时不要辩护上一版实现，跟着重新定框即可。
- 一次只推进一组明确改动；改完给可点的预览，不要只给文字结论。

---

## 1. 项目背景与硬约束

| 约束 | 内容 | 后果 |
|---|---|---|
| 场景 | GameJam 参赛作品，**提交平台是网页** | 必须能静态托管，不能依赖本地运行时 |
| 团队 | **没有程序**，全部实现由 AI 完成 | 架构必须简单、模块边界清晰、零配置、AI 能一次读懂 |
| 范围 | 竖切原型（vertical slice），不是完整商业版 | 有意简化见第 11 节，**那些不是 bug** |
| 运行 | 纯前端、**无后端**、存档 `localStorage` | 不要引入服务端、数据库、登录 |
| 依赖 | `package.json` 只有 `typescript` + `vite` 两个 devDependencies，**零运行时依赖** | 加任何 npm 包前先问；能用 Canvas / CSS 做的不要装库 |
| 构建 | `vite.config.ts` 里 `base: './'`、`outDir: 'dist'`、**双入口**（`index.html` + `editor/index.html`） | `dist/` 可整个目录直接扔到任意静态路径；配置台也在同一个静态包里 |
| 配置 | 事实来源 `src/data/game.json`，编辑器草稿在 `localStorage` | 草稿不进仓库、不随包发布；「导出定稿」后才会写回源码 |
| TS | `tsconfig.json` 是 `"strict": false`（原型期刻意为之） | 不要贸然改成 `true`，会炸出一片历史类型债；先问 |

一句话玩法：**大富翁式线性分岔棋盘 + 掷骰搜打撤 + 异步 PVP 幽灵对手**。
核心情绪是「搜到好东西的兴奋」与「撤离成功松一口气」。

> **命名约定（2026-12-11 起）**：正式游戏名是「搜神榜」，标语「搜神夺宝，一掷上榜」；
> 名字由搜打撤的「搜」、神仙题材的「神」和异步 PVP 的「榜」组成。神仙主题转译为修士渡劫
> （灵力＝修为、Boss 门＝劫关、撤离＝飞升）。「雾撤 / MISTFALL」「一骰登仙」都是历史名。
> 旧名 `MISTFALL` / `雾撤` 仍出现在两处**故意不改**的内部标识：
> `localStorage` 键 `mistfall-save-v1`（改了玩家存档会丢）和 `window.__MISTFALL__*` 调试句柄
> （第 10 节的验证脚本依赖它）。**这不是漏改，不要为了"统一命名"动它们。**

---

## 2. 技术选型与理由（不要随便换）

| 选型 | 为什么 | 换成别的代价 |
|---|---|---|
| Vite + TypeScript（无框架） | 网页提交、无程序、AI 全实现；`tsc` 能挡住大部分低级错误 | 上 React/Vue 会引入运行时依赖与构建复杂度，对 Canvas 游戏没有收益 |
| **Canvas 2D** 画棋盘 | 大地块、迷雾、连续相机、拖动、箭头命中测试，都要求逐帧重画 | DOM 格子做不出平滑相机与逐格驱雾 |
| **DOM + CSS** 画 UI | 弹窗、网格背包、词条、按钮、柱状血管用 HTML/CSS 快得多也好调 | 用 Canvas 画弹窗会让 `ui.ts` 膨胀数倍 |
| **CSS 3D** 做掷骰动画 | 参考工程 `yangyihai/Loader_104`，`transform-style: preserve-3d` 即真实立方体，零依赖 | 上 WebGL / Three.js 对 Jam 是过度工程 |
| `localStorage` 存档 / 配置草稿 | 无后端，编辑器改完能立刻刷新游戏页试玩 | 见第 11 节，真实异步 PVP 后端是 Jam 之后的事 |
| **JSON 配置 + 原生 DOM 编辑器** | 「所有内容可配置、可视化」但不加运行时依赖；配置台是第二个 Vite 入口 | 上任何 UI 框架都会破坏零依赖约束 |

**表现层分界线（务必遵守）**：
世界内的一切（地块、连线、角色、迷雾、移动箭头）→ `render.ts` 的 Canvas；
世界外的一切（HUD、血管柱、弹窗、背包、骰子托盘、掷骰动画层）→ `ui.ts` + `style.css`。
`index.html` 只放静态骨架、容器 ID 与固定按钮文案，**不写任何动态内容**（列表 / 数值 / 弹窗一律由 `ui.ts` 生成）。

---

## 3. 架构：依赖方向是严格单向的

```mermaid
flowchart TD
  J["src/data/game.json<br/>唯一配置事实来源"] --> L["src/data/load.ts<br/>加载 / 草稿覆盖"]
  V["src/data/validate.ts<br/>不变量校验"] --> L
  ED["editor/index.html + src/editor/*<br/>可视化配置台"] -->|导出定稿| J
  V --> ED
  L --> C["config.ts<br/>装配成常量 / 派生函数"]
  T["types.ts<br/>纯类型，无依赖"] --> C
  C --> S["state.ts<br/>G 单一状态源 / 存档 / 网格背包"]
  S --> B["board.ts<br/>棋盘生成 / 骰池 / 移动判定"]
  B --> K["combat.ts<br/>战斗回合结算"]
  B --> R["render.ts<br/>Canvas 世界 / 相机 / 小地图"]
  S --> R
  C --> R
  SP["spec.ts<br/>GAME_SPEC 文本"] --> U["ui.ts<br/>DOM 弹窗 / HUD / 掷骰动画"]
  C --> U
  S --> U
  B --> U
  R --> U
  K --> M["main.ts<br/>流程编排 / 输入 / UIActions 实现"]
  C --> M
  S --> M
  B --> M
  R --> M
  U --> M
  H["index.html + style.css<br/>静态骨架"] --> U
  H --> R
```

**五条不可破坏的规则**：

1. **逻辑层（`types / config / state / board / combat`）绝不 import 表现层（`render / ui / main`）。**
2. **`render.ts` 不 import `ui.ts`**。需要同步按钮显隐时，直接操作 DOM（`document.getElementById('btn-focus')`），
   或让 `ui.ts` 在 `refresh()` 里读 `render.ts` 导出的纯函数（如 `isPlayerOffscreen()`）。
3. **`ui.ts` 不 import `main.ts`**。所有交互通过 `UIActions` 接口回调注入：`main.ts` 构造 `actions` 对象，
   在 `boot()` 里 `UI.initUI(actions)`。`ui.ts` 的 `onClick` 只做 `data-act` → `A.onXxx()` 分发。
4. **状态只有一个 `G`**（`state.ts` 导出的 `{ save, run }`）。`data/load.ts` 的 `CONFIG` 是**只读配置**，
   不是第二份游戏状态；编辑器里 mutate 的是编辑器自己的 `state.config`，只在导出定稿时落盘。
   任何模块直接读写 `G`，**不要缓存 `G.run` 的字段到模块级变量**（`main.ts` 里 `combat` / `currentEvent` /
   `fleeCheck` 是仅有的例外，它们是"当前弹窗的临时会话态"，不进存档）。
5. **配置层（`data/*`、`config.ts`）不 import 表现层；逻辑层不重新引入「随机挑内容」。**
   每只怪、每个事件、每件掉落都必须来自格子上的显式引用或配置文件；玩法随机
   （投骰、词条概率、翻滚视觉符号）允许，内容随机不允许。

渲染有两条通道，别混淆：
- **交互后**：`UI.refresh()` → `renderHUD / renderDice / renderTileCard / renderLog / showBag / renderAll()`。
- **每帧**：`startRenderLoop()` → `renderWorld() + renderMinimap()`（相机跟随、雾的呼吸感）。
  `render.ts` 的 `renderAll()` 额外含 `renderPaperdoll()`，只在 `refresh()` 时调用。

---

## 4. 文件地图

| 文件 | 行数 | 职责 | 关键导出 / 定位锚点 |
|---|---:|---|---|
| `index.html` | 88 | 游戏页静态骨架、所有容器 ID、按钮 `data-act` | `#world` `#minimap` `#right-rail` `#tile-bar` `#vital-*` `#log-window` `#roll-layer` `#modal-root` |
| `editor/index.html` | 38 | 配置台独立入口骨架 | `#ed-topbar` `#ed-nav` `#ed-main` `#ed-side` |
| **`src/data/game.json`** | 1874 | **唯一**数值 / 内容表 / 固定地图事实来源 | `balance` `layout` `rings` `dice` `items` `affixes` `quiz` `enemies` `ghosts` `events` `maps` |
| `src/data/types.ts` | 99 | 配置态类型 | `GameConfig` `MapDef` `MapTileDef` `GhostDef` `UpgradeDefData` |
| `src/data/load.ts` | 62 | 加载 / 草稿覆盖 / 导入导出 | `CONFIG` `CONFIG_SOURCE` `defaultConfig()` `readDraft()` `saveDraft()` `exportConfig()` `activeMap()` |
| `src/data/validate.ts` | 164 | 唯一的不变量校验实现（编辑器与运行时共用） | `validateConfig()` `ConfigIssue` |
| `src/editor/*.ts` | 1094 | 可视化配置台（外壳 / 状态 / 字段 / 表格 / 地图 / 全局 / CSS） | `store.ts` `schema.ts` `fields.ts` `tables.ts` `mapview.ts` `global.ts` `main.ts` `editor.css` |
| `src/types.ts` | 233 | **全部**运行时类型定义，无逻辑 | `BoardTile` `RunState` `SaveData` `DiceDef/DiceFace` `RollDieView` `CombatState` `FleeCheckState` |
| `src/config.ts` | 107 | 把 `game.json` 装配成常量名 + 派生函数 | `CONFIG` `activeMap()` `ITEMS` `ENEMIES` `GHOSTS` `EVENTS` `BASE` `BOARD` `BARE_DICE` `UPGRADE_DEFS` `itemSize()` `fleeCostOf()` |
| `src/spec.ts` | 189 | `GAME_SPEC` 规格文本 + `SPEC_VERSION` | 营地弹窗「规格」按钮读它；**是模板字符串** |
| `src/state.ts` | 269 | 存档、`G`、派生属性、网格背包算法 | `G` `loadSave()` `saveGame()` `bonuses()` `playerPower()` `placeInBag()` `compactBag()` `addLog()` |
| `src/board.ts` | 244 | 固定地图装配、移动判定、骰池与投掷 | `instantiateBoard()` `curTile()` `revealAround()` `moveOptions()` `entryCost()` `dicePool()` `combatDicePool()` `rollIconDice()` `rollResource()` |
| `src/combat.ts` | 125 | 战斗状态构造与回合结算（按格子引用取敌人 / 心魔 / Boss） | `startCombat()` `rollTurn()` `combatPowerHint()` |
| `src/render.ts` | 694 | Canvas 世界、相机、小地图、纸娃娃、命中测试 | `view` `isPlayerOffscreen()` `focusPlayer()` `drawTile()` `renderWorld()` `renderMinimap()` `renderAll()` `pickMoveTarget()` `pickMoveByDir()` |
| `src/ui.ts` | 908 | HUD、血管、弹窗、背包、静态骰子、3D 掷骰动画 | `UIActions` `initUI()` `refresh()` `renderHUD()` `diceSVG()` `playDiceRoll()` `isRolling()` `showBag()` `showBase()` `showCombat()` `showResult()` `toggleLog()` |
| `src/style.css` | 787 | 全部样式 | 分区注释见下表 |
| `src/main.ts` | 793 | 流程编排、输入、结算、`UIActions` 实现、调试句柄 | `doMoveRoll()` `stepTo()` `onEnter()` `doSearch()` `finishRun()` `actions` `bindInput()` `boot()` |

### 4.1 `style.css` 分区索引（按注释标题定位）

| 行 | 分区 |
|---:|---|
| 35 | `top bar` — **历史残留**，见 9.3 |
| 79 | `main`（两行网格：`#main` + `#tile-bar`） |
| 96 | 右上角 `#right-rail`（小地图在最上） |
| 124 | 最下方 `#tile-bar` 横条 |
| 144 | 左下 / 右下柱状血管 `.vital` |
| 195 | 调试日志窗口 `#log-window` |
| 218 | `bottom` / 259 `modal` / 309 `combat` |
| 356 | 棋盘 · 行动条（含 `#dice-tray`、`.move-orb`、`.bag-fab`） |
| 423 | 当前格子信息（已移到横条） |
| 449 | 灵力 / 相机 / 图标骰面 |
| 532 | 背包弹窗（网格 + 装备 + 词条） |
| 591 | 左下大圆形移动按钮 |
| 635 | **掷骰动画（CSS 3D 六面骰）** — `d3Roll` / `diceTumble` / `symReveal` |
| 757 | d6 骰子通用微调 + `@media (max-width: 760px)` |

### 4.2 三个容易混淆的"骰子"

| 名称 | 在哪 | 是什么 |
|---|---|---|
| `DiceDef / DiceFace` | 类型在 `types.ts`，数据在 `game.json`（`items[].dice` / `dice.bare`） | **数据**：一枚骰子 6 个面，每面一个图标或空 |
| `RollDieView` | `types.ts`，由 `board.ts: rollIconDice()` 产出 | **一次投掷结果**：`faces[6]` 全量 + `faceIndex` 投中第几面 + `hit` 是否命中 |
| `diceSVG()` / `.d3-cube` | `ui.ts` / `style.css` | **两种视觉**：静态展示是 SVG 等距三面立方体；投掷动画是 CSS 真 6 面立方体 |

静态展示用三面等距显得立体，投掷定格用一面正对显得干净——**这是刻意的不同，不要统一**。

---

## 5. 核心数据模型

### 5.1 双层状态

- `G.save`（`SaveData`）：跨局持久化，`localStorage` key = `mistfall-save-v1`，`version = 4`。
  含 `materials` / `upgrades` / `stash`（仓库）/ `vault`（保险库）/ `unlockedRing` /
  `quizDone` / `initialAffixes` / `affixes` / `runs` / `wins`。
- `G.run`（`RunState`）：单局状态，**不进存档**。含 `board` / `cur` / `prev` / `hp` / `mana` /
  `bag` / `broughtUids` / `equipped` / `affixes` / `log` / `pendingMp` / `lastRoll` / `outcome`。

`loadSave()` 会**清洗**旧存档：过滤掉已不存在的道具 id / 词条 id，并剥掉仓库物品的 `x/y`
（进图时才按尺寸重新摆进网格）。改存档结构时见 8.8。

### 5.2 棋盘的三种可见状态（`BoardTile.revealed` / `visited`）—— 信息隐藏的核心

| `revealed` | `visited` | 玩家看到什么 |
|---|---|---|
| `false` | `false` | 雾块轮廓，**连移动力都看不到** |
| `true` | `false` | 只知道「这里有个格子」：`? 未知` + `移 N` 徽标；**不显示类型 / 图标 / 战利品 / 搜集环** |
| `true` | `true` | 真正进去过，才揭晓里面有什么 |

`stepTo()` 成功进入时先调 `revealAround(to)` 驱散**它和相邻一格**的迷雾，
**随后**才进 `onEnter()` 揭晓内容——顺序反了就会在驱雾前泄露信息。
小地图同样：未进入的格子一律中性灰，**不泄露类型色**（但撤离点的**位置**始终用绿点标注，这是既有约定）。

### 5.3 背包（4 列 × 5 行 = 20 格，养成每级 +1 行）

- `ItemInstance` 自带 `x/y`；占格尺寸由 `itemSize()` 决定，可用 `ItemDef.w/h` 覆盖。
  护甲 `2×2`、武器 `1×2`、头部 `2×1`、饰品/材料 `1×1`、**消耗品 `0×0`（不进背包）**。
- `placeInBag()` 行优先找第一个能放下 `w×h` 的**连续**空位，找不到返回 `null`。
- `compactBag()` 按面积从大到小重排，**保留 uid**，所以装备关系不会断。
- 装不下的物品**留在当前格 `loot` 里**（`need = 当前搜集进度`，回来一搜即可再捡），
  并自动打开背包弹窗提示整理 / 丢弃 / 重试拾取。

### 5.4 骰子（只有图标，没有数字）

- 两大类四小类：战斗骰 `attack ⚔ / defense ⛨`，资源骰 `move ➜ / search ⌕`；
  还预留 `heal ✚ / crit ✦ / energy ◇`，配置到面上即生效。
- `dice.bare`（装配成 `BARE_DICE`）默认 6 面中 **3 面有图标、3 面空**；
  装备骰可配置更多图标面。基础骰与道具骰都在配置台里逐面下拉编辑。
- `rollIconDice(pool, wanted)`：每枚骰子随机落在 `0..5` 某一面，统计命中 `wanted` 的面数，
  同时把整枚骰子的 6 个面交给 UI 做 3D 还原。
- `rollResource('move'|'search')` = 图标数 + `BASE.moveRollBase/searchRollBase` + 词条加成。
- `combatDicePool()` = 装备里的所有战斗骰 + **两枚徒手基础骰**（攻击 / 格挡，始终在，
  保证新手前期打得过）+ 赌徒词条额外骰。

---

## 6. 玩法循环与函数链

```mermaid
flowchart LR
  Q["答题 showQuiz"] --> BASE["营地 showBase<br/>配装 / 词条 / 养成"]
  BASE -->|onStartRun| GEN["instantiateBoard(startRing)<br/>从 game.json 装配固定地图"]
  GEN --> MR["点大圆按钮<br/>doMoveRoll → playDiceRoll"]
  MR -->|"onDone: pendingMp = N"| DIR["玩家选方向<br/>stepTo(id) → revealAround"]
  DIR --> ENTER["onEnter<br/>揭晓内容 / 触发事件"]
  ENTER -->|"enemy / ghost / gate"| FIGHT["startCombat → rollTurn"]
  ENTER -->|event| EV["showEvent"]
  ENTER -->|"loot.length > 0"| SEARCH["doSearch → playDiceRoll<br/>进度达标 → placeInBag / 留原地"]
  FIGHT -->|"胜 / 撤退 / 绕开"| ENTER
  SEARCH --> ENTER
  EV --> ENTER
  ENTER -->|"站在 extract 点"| EX["finishRun('success')"]
  ENTER -->|"HP≤0 / 灵力燃尽"| DEAD["finishRun('dead', cause)"]
  EX --> BASE
  DEAD --> BASE
```

### 6.1 移动是**严格两步**（最容易被"顺手优化"掉的地方）

1. `doMoveRoll()` → `rollResource('move')` → `UI.playDiceRoll({...})`。
   **动画结束后**（`onDone` 回调）才写 `r.pendingMp`、扣灵力、写日志、`UI.refresh()`。
2. 玩家再选方向：`pickMoveTarget(clientX, clientY)` / `pickMoveByDir()` / 数字键 `1-9`
   → `stepTo(id)` → 检查 `entryCost()` → 成功则 `visited = true`、`revealAround()`、`onEnter()`。

**没有单路自动移动，没有方向键一步到位。** 移动力不足时，已投出的点数**留在那一格**
（`to.moveProgress += spent`），下次只需补差额；进入已探索格只需 1 点。

### 6.2 搜集

`doSearch()` 与移动共用同一个 `playDiceRoll`。`onDone` 里 `t.searchProgress += total`，
然后**一次性遍历本格所有已达标 `loot`**：消耗品直接回灵力、其余 `placeInBag()`，
放不下的 `push` 回 `remaining`（**不 break，后面的灵力丹 / 小件仍要处理**）。
若有 `blocked`，`openReplaceBag()` 自动弹背包。

### 6.3 战斗 / 绕开

- 首次遇敌（`onEnter`）**必定** `startCombat()`。
- 撤退后格子打 `fled` 标记；再次进入走 `openFleeCheck()`，投全部移动骰，
  `total >= fleeCostOf(tier)` 即绕开（Boss 门 `kind === 'gate'` 不可绕）。
- `startCombat()` 会把**实际遭遇**的 `tier` 写回格子，绕开难度跟着这个敌人走。
- 心魔（异步对手）：`hp` / `attack` 由 `GhostDef` 的强度匹配系数算出并带**硬上限**
  （`hpCap` / `attackCap`），防止它随玩家 `maxHp` 等比膨胀；`gear` / `rewards` / `name` 全部来自配置。
  格子上的 `refId` 指定遇到哪一个心魔，不再随机取名或分档拼构筑。

### 6.4 输入锁（改流程前先看懂这五道）

| 锁 | 位置 | 作用 |
|---|---|---|
| `canAct()` | `main.ts` | `run.active && !modalOpen() && !combat && !UI.isRolling()` |
| `UI.isRolling()` | `ui.ts` | 掷骰动画期间；`ui.ts: onClick` 吞掉除 `close / toggle-log / close-log` 外所有点击 |
| `modalOpen()` | `main.ts` | `#modal-root` 里有内容 |
| `consumeClickSuppressed()` | `render.ts` | 刚拖完相机，这一次 click 不算选格子 |
| `G.run.pendingMp > 0` | `main.ts` | 只有投过骰才允许 `stepTo` |

**连锁保护**：删掉顶栏「局外·营地」按钮后，局外只剩弹窗能进营地。
所以 `bindInput()` 里 **局外不允许 Esc 关弹窗**，且 `ui.ts` 的 `case 'close'` 在局外会自动 `showBase()`。
改任何弹窗入口前先确认这条闭环没被破坏。

### 6.5 快捷键（`main.ts: bindInput`）

`空格 / Enter` 投移动骰 · `方向键 / WASD / 1-9` 选方向 · `F` 搜集 · `B / I` 背包 ·
`E` 撤离 · `L` 调试日志 · `Esc` 关弹窗（仅局内）/ 关日志窗口。

---

## 7. 设计决策清单 —— 「为什么」，防止好心改回去

**这一节是本文档最重要的部分。** 下列现状都是被明确推翻过至少一次的，改动前请先读理由。

| 现状 | 曾经的方案 / 被否决的改法 | 为什么定成现在 |
|---|---|---|
| 大富翁式**线性分岔棋盘**（18 层、主干 + 分叉 + 死路） | 自由网格地图 | 要"一条往深处走的路"和岔路抉择，自由网格读不出推进感 |
| **灵力**软时钟 | 雾压（硬性倒计时） | 雾压逼玩家赶路，削弱「再贪一格」的犹豫。灵力归零仍可行动但每次掉血：不禁止贪，只让贪越来越贵 |
| 4×5 **网格背包**、道具占不同尺寸 | 列表背包 / 只数格子 | 大件需要连续空位 → 碎片化 → 整理与取舍本身就是乐趣；背包填满自然把玩家推向撤离点 |
| 装不下**留原地** + 自动弹背包 | 直接丢弃 / 禁用搜集 | 不能让玩家因为背包满而失去已搜到的东西；留原地可回来捡 |
| 骰面**只有图标、没有数字** | 传统 d6 点数 | 图标直接表达"这枚骰子干什么"，配装取舍一眼可读 |
| **d6 六面骰**（CSS 3D 立方体） | d12 十二面体 SVG | 需求方指定改成 6 面骰，参考 `Loader_104` 的真实立方体翻滚 |
| 动画**先快后慢连续减速** + 停稳后才淡入图标 | 7 段关键帧 + JS 定时一次性替换骰面 + 二次弹跳 | 旧版「停下瞬间被强行换成结果」有割裂感。现在只有起止两帧 + 强 ease-out，靠 `animationend` 逐颗 reveal |
| 定格**只露正面一个面** | 定格在 `rotateX(-16°) rotateY(-18°)` 露三面 | 展示要立体、定格要干净：静态 SVG 保持三面等距，3D 定格正对 |
| **两步移动**（投骰 → 再选方向） | 点格子一步到位 / 单路自动移动 | 「再决定往哪块地」这一步是决策感，不能省 |
| 进入前**只知移动力、不知内容** | 进入前就显示格子类型 / 战利品 | 踏入前的犹豫是核心张力；内容在踏入那一刻才揭晓 |
| **3×3 小视距**、大地块、人物约占格子三成 | 自由缩放看全图 | 给美术留画布；逐格驱雾才有探索感 |
| 界面**隐藏**背包格数 / 圈层 / 材料 / 强度 | 顶栏一排状态数字 | 需求方明确要求不给玩家看这些数值，只保留生命 / 灵力两根柱状血管 |
| 「回到自身」**仅自身离屏时出现** | 常驻按钮 | 常驻按钮是噪音；`isPlayerOffscreen()` 按角色屏幕坐标判断 |
| 「撤离」**仅站在撤离点时出现** | 常驻禁用按钮写「撤离点未到」 | 不该让玩家一直看着一个用不了的按钮 |
| 「局外 / 规格」**界面上不显示** | 顶栏常驻入口 | 由启动 / 结算弹窗进营地；规格留在源码与营地弹窗内 |
| 日志是**默认隐藏的调试浮窗** | 右侧常驻日志面板 | 明确「不是给玩家看的」；标注「调试用」，按钮放小地图标题栏 |
| 前期怪物 / 幽灵强度**刻意压低** | 原始数值 | 新手带四件初始装备也能打赢；难度靠圈层倍率、Boss 门、构筑深度逐步抬 |
| 首战必打、撤退后可投移动骰**绕开** | 撤退后反复强制再战 | 单线路上被同一个敌人反复卡死会毁掉节奏；等级越高绕开越难，Boss 不可绕 |
| **固定可配置地图 + 可视化配置台** | 每次进图随机生成棋盘与内容 | 需求方要「节奏精确可控」：设计侧要能一层层编排遭遇 / 掉落 / 撤离点并读难度曲线。玩家侧的随机性仍由骰子、配装、词条承担，进入前不知道内容这一条不变 |
| 心魔**实体化**（而不是随机拼幽灵） | `GHOST_NAMES` 随机取名 + `makeGhostItems(power)` 分档 | 让「这格会遇到谁、带什么构筑、掉什么」成为可编排的设计决策，而不是概率产物 |

---

## 8. 维护手册（How-to 索引）

### 8.1 只改数值 / 平衡 → **用配置台，不要动源码**

| 想改什么 | 配置台位置 | `game.json` 分区 |
|---|---|---|
| 生命 / 灵力 / 各种消耗 / 绕开公式 / 投骰基数 / 强度上限 | 全局 → 基础数值 | `balance` |
| 相机 / 地块 / 背包 / 布局 | 全局 → 布局 | `layout.board / view / bag` |
| 圈层倍率与配色、Boss 名 | 全局 → 圈层 | `rings` |
| 基础骰 6 面 | 全局 → 基础骰面 | `dice.bare` |
| 局外升级项与价格、初始装备、答题 | 全局 → 升级项 / 初始装备 / 答题 | `balance.upgradeDefs`、`initialStash`、`quiz` |
| 道具、词条、敌人、心魔、事件 | 对应的内容页表格 | `items` / `affixes` / `enemies` / `ghosts` / `events` |
| 地图拓扑 / 格子类型 / 移动消耗 / 引用 / 掉落 | 地图页画布 + 属性面板 | `maps[].tiles` |

`src/config.ts` 只在**加新字段 / 加派生函数**时才动；它把 JSON 装配成 `ITEMS` / `BASE` / `BOARD` 等既有常量名。

### 8.2 加一件道具

1. 配置台「道具」页点「＋ 新增道具」，填 `id`（唯一）、`kind`、`rarity`、`slot`、`power`、`w/h`，
   需要骰子就在最右侧展开 6 面下拉；`ITEM_MAP` 由 `config.ts` 自动生成，**不用改**。
2. 想让它出现在某格，去「地图」页选中格子，在属性面板「固定掉落」加一行（道具 id + `need`），
   或把它写进该格 / 敌人 / 心魔的 `rewards`。**没有随机战利品池了**。
3. 若 `kind === 'consumable'`，`main.ts: grantLoot()` / `doSearch()` 会走「搜到即生效、不占背包」分支。

### 8.3 加一个敌人 / 心魔 / 事件

- 敌人：配置台「敌人」页加一条（`hp` / `attack` / `tier` / `boss` / `rewards`）；
  Boss 只需 `boss: true`，**不再要求** `id === 'boss' + ring`，因为地图用 `refId` 直接引用。
- 心魔：配置台「心魔」页加一条（`name` / `icon` / `tier` / 强度匹配系数与上限 / `gear` / `rewards`）。
- 事件：配置台「事件」页加一条，选项 `effect` 用现有枚举
  （`heal / mana / loot / material / damage / nothing`）。加新 effect 需同步 `main.ts` 的 `onEventPick`。
- 最后去「地图」页把某格的 `kind` 设成 `enemy / ghost / event / gate`，并在 `refId` 下拉里选中它。
  「引用」列会显示它被多少格使用，右侧校验面板会报任何悬空引用。

### 8.4 加一个词条 / 改词条效果

配置台「词条」页加一条并填 `stats` → 若要支持**新字段**，改 `state.ts: bonuses()` 累加，
再在用到该字段的地方（`board.ts` 投骰、`combat.ts` 结算、`main.ts` 灵力）读。
`availableAffixes()` 控制解锁数量，别忘 `affixSlots()`。

### 8.5 改骰面 / 加一种图标

改骰面（哪几面有图标、基础骰、道具骰）**只需配置台**：全局 → 基础骰面，或道具页最右侧的 6 面下拉。
加一种**新图标**才需要动代码：`types.ts: FaceKind` → `config.ts: FACE_ICON / FACE_LABEL` →
`src/data/validate.ts` 的图标白名单 → `combat.ts: rollTurn()` 的 `switch (face.icon)` →
`ui.ts: ROLL_SYMBOLS`（翻滚视觉池）。`board.ts: rollIconDice()` 只按「是否等于 wanted」计数。

### 8.6 改地图 —— **必须守住连通性不变量**

地图不再由 `generateBoard()` 随机生成，而是 `board.ts: instantiateBoard()` 从 `maps[].tiles` 装配：
`id → 数组下标`、`links` 字符串 id → 下标、`x/y` 由 `layer/lane` 与 `layout.board` 算，
`tier` 由 `refId` 查敌人 / 心魔配置得到，**全程零随机**。改地图请用配置台「地图」页：
点格子改属性、拖拽改层 / 车道、「连线模式」点两格连或断、工具条加 / 删格子；
下方节奏视图用于逐层读遭遇密度、掉落量与累计威胁。

**由 `src/data/validate.ts: validateConfig()` 守住的硬性不变量**（编辑器右侧实时显示）：
- 格子 id 唯一、起点唯一且类型为 `start`、`links` 双向且目标存在、从起点 BFS 可达所有格子。
- 每一层至少 1 个节点；**相邻层之间每个非 pocket 节点都至少有一条出边和一条入边**。
- Boss 门所在层只能有一个非 pocket 节点（唯一通道）。
- 每个圈层至少一个 `extract` 点；`spawnByRing` 的落点必须存在。
- `kind` 与 `refId` 的类型匹配、所有 `loot` / `rewards` / `gear` 引用的道具 id 存在、骰子必须 6 面。
- `startRing > 0` 的「传送」是**把 `run.cur` 挪到 `spawnByRing` 指定的格子**，不是重建棋盘。

`data/load.ts: resolve()` 里，草稿有 error 级问题时会回退到随包配置并在控制台告警；
导出口也拒绝带错误的配置。改完仍建议按第 10 节实跑一局验证可达性。

### 8.7 改界面布局

- 结构 / 容器：`index.html`（只放骨架和 ID）。
- 样式：`style.css`，按 4.1 的分区注释定位；**窄屏规则集中在文件末尾 `@media (max-width: 760px)`**。
- 内容渲染：`ui.ts` 对应的 `renderXxx()`；所有 DOM id 用 `$('...')` 取，新增 id 记得同步 `index.html`。
- 新增交互：在元素上加 `data-act="xxx"` → 在 `ui.ts: onClick` 的 `switch` 加 case。
  **若该动作要改游戏状态**，还需在 `UIActions` 接口加方法并在 `main.ts: actions` 实现（接口缺一处会编译报错）；
  **若只是纯 UI 本地状态**（如 `toggle-log` / `close-log` / `close`），在 `ui.ts` 内部处理即可，不要往 `UIActions` 里塞。

### 8.8 改存档结构

1. `types.ts: SaveData` 加字段 → `state.ts: defaultSave()` 给默认值 → `version` 加 1。
2. 在 `loadSave()` 里补清洗 / 迁移（`{ ...base, ...parsed, version: N }` 已做浅合并，
   嵌套对象要像 `upgrades` 那样单独展开）。
3. `SAVE_KEY` 里带 `v1` 是历史命名，**不要靠改 key 来"迁移"**——会让老玩家存档直接消失。

### 8.9 改掷骰动画

有两套时长常量必须保持一致：

| `ui.ts` | `style.css` | 值 |
|---|---|---|
| `ROLL_ANIM_MS` | `.roll-die: diceTumble` / `.d3-cube: d3Roll` 的 `animation` 时长 | `1150ms` / `1.15s` |
| `ROLL_STAGGER_MS` | `animation-delay` 由 JS 内联写入 | `85ms` |
| `ROLL_REVEAL_HOLD_MS` | — | `760ms` |

时序契约（见 `ui.ts: playDiceRoll`）：
`animationend`（`ev.animationName === 'd3Roll'`）→ `revealDie(i)` → 写回 6 面、把 `faces[faceIndex]` 换到 front、
加 `.revealed` 触发 `symReveal` → 全部 reveal 后 `onAllRevealed()` 弹总点数 → 停留 → `endRoll()` → `onDone()`。
**不要改回 JS 定时「切结果」**，那是被明确否决的观感问题。另有兜底定时器防止 `animationend` 未派发时卡住流程。

### 8.10 改战斗

`combat.ts` 是纯结算，不碰 DOM、不碰 `G.run.active`。`main.ts` 的 `onCombatRoll / onCombatFlee / onCombatClose`
负责把结果落到 `G.run`（扣血、解锁 Boss 圈、发奖励、写 `fled` 标记）。
护盾**每回合清零**（`rollTurn` 末尾），`energy >= 5` 触发爆发。改数值前先看配置台的「敌人 / 心魔 / 全局」，
不要直接改 `combat.ts` 里的上限逻辑——那是防止对手随玩家强度膨胀的防线。

### 8.11 配置台工作流（草稿 / 定稿 / 试玩）

1. `npm run dev` → 打开 `http://127.0.0.1:5173/editor/index.html`（构建后在 `dist/editor/index.html`）。
2. 任何编辑都会**自动写入** `localStorage` 草稿键 `soushenbang-config-draft-v1`；
   顶栏状态区分「随包默认 · 未修改 / 本地草稿 · 未导出 / 本地草稿 · 已导出定稿」。
3. 点「▶ 试玩」打开游戏页，游戏启动时 `data/load.ts` 优先读草稿，**刷新即可看到改动**（无需重新构建）。
4. 满意后点「导出定稿」：支持 File System Access 时可直接保存到 `src/data/game.json`，
   否则下载 `game.json` 手动放回该目录；有校验错误时拒绝导出。
   **只有这一步产出的文件会进 git / 随 `dist/` 发布**，草稿永远只在本机浏览器。
5. 「导入 JSON」可载入任意配置；「清除草稿」回到随包默认（会二次确认）。

---

## 9. 不变量与踩过的坑

### 9.1 硬性不变量（编号便于对话中引用）

1. **零运行时依赖**、纯前端、无后端；`dist/` 直接静态托管。
2. 逻辑层不 import 表现层；`render.ts` 不 import `ui.ts`；`ui.ts` 不 import `main.ts`。
3. 状态只有 `G`；数值 / 内容 / 地图只在 `src/data/game.json`；规则描述只在 `spec.ts`；`config.ts` 只是装配视图。
4. 固定地图任意相邻层双向可达、从起点全图可达；Boss 门单通道；每圈至少一个撤离点；
   所有 `refId` / `loot` / `rewards` 引用有效（由 `validateConfig()` 守住）。
5. `revealed / visited` 三态严格分离，小地图不泄露未进入格的类型色。
6. 移动两步制，动画 `onDone` 之后才写 `pendingMp`。
7. 骰面只有图标；`RollDieView` 必须带完整 `faces[6]` 与 `faceIndex`。
8. 3D 定格正对只露一面；图标在 `animationend` 之后才淡入。
9. `compactBag()` 保留 `uid`；消耗品不进背包；装不下的留原地。
10. `broughtUids` 用来避免保险库出发装备在结算时重复入库。
11. 局外不允许 Esc 关弹窗；`case 'close'` 局外自动回营地。
12. `spec.ts` 的 `GAME_SPEC` 是**模板字符串**。
13. 编辑器草稿只在 `localStorage`，**导出定稿**才进 `src/data/game.json`；游戏启动时优先读草稿、草稿有错则回退随包配置。
14. 格子内容由显式引用决定：逻辑层不得重新引入 `enemyForRing` / `randomEvent` / `rollLootIds` 之类的随机挑选。

### 9.2 历史 bug 表（都修过了，别再踩）

| 现象 | 根因 | 现在的防线 |
|---|---|---|
| 验证脚本读到的状态和页面不一致 | Vite HMR 后动态 `import()` 拿到**另一份模块实例** | 用 `window.__MISTFALL__*` 调试句柄，不动态 import 源码 |
| 外圈 / Boss 门走不到 | 随机墙切断了连线 | 地图固定化后由 `validateConfig()` 的 BFS 可达性 + 相邻层出入边检查守住（8.6） |
| 幽灵越打越肉 | HP 随玩家 `maxHp` 等比放大 | `GhostDef.hpCap / attackCap` 硬上限（原 `min(24,…)` / `min(5,…)` 的防线保留为配置） |
| 前期连续战斗致死 | 敌人数值过高 | 配置里压低的敌人数值 + 战斗骰池常驻两枚徒手基础骰 + 胜利回血 |
| 编辑器「清除草稿」后改动还在 | `defaultConfig()` 直接返回随包 JSON 对象引用，编辑器 mutate 污染了默认对象 | `defaultConfig()` 每次返回深拷贝；`resetDraft()` 不再立刻 `touch()` 写回草稿 |
| 配置台「＋ 格子」新格压在旧格上 | 只按 `layer+1 / 同 lane` 放，未查空位 | 从目标层起找第一个空闲 `(layer, lane)`，最多向后找 5 层 |
| 撤离后保险库装备被复制 | 出发带入的物品又被结算一次 | `RunState.broughtUids` 在 `finishRun()` 里跳过 |
| 撤退后敌人反复卡死单线路 | 每次进入都强制再战 | `BoardTile.fled` + 绕开判定（Boss 除外） |
| 满包时搜集队列全卡住 | 一件大件放不下就 break | `doSearch()` 遍历全部 `loot`，放不下的 push 回 `remaining` 继续处理 |
| 迷雾太黑 / 远处记忆太暗 | 雾块与已探索格配色 | `drawTile()` 三态分别绘制 |
| 掷骰动画「强行切结果」 | 分段缓动 + JS 定时全量替换 + 二次弹跳 | 单条减速曲线 + `animationend` 逐颗 reveal（7 节） |
| 3D 骰子被压成平面 | 在 3D 上下文里用 `filter` | 各面明暗一律用 `background` 渐变，**不用 `filter`** |
| 骰子停下后标题和骰子挤在一起 | `.roll-dice` 间距不足 | 调过 `gap` / `min-height` |
| `spec.ts` 编译报错 | 在模板字符串里写了反引号，提前闭合 | 规格正文用裸文本，不写反引号 |
| 动画期间输入串台 | 点击穿透到下层按钮 | `ui.ts: onClick` 在 `isRolling()` 时吞掉绝大多数 `data-act` |
| 战斗 d12 检查时机不对 | 验证脚本在投骰前就断言 | 检查移到投骰后 |
| 窄屏小地图标题竖排 | 标题栏元素换行 | `@media` 隐藏副标题 + `.btn.logbtn { white-space: nowrap }` |
| 日志浮窗压住底部横条 | 初始定位在右下 | 挪到左侧中部 `(16,140)`，实测与四个关键 UI 零重叠 |
| B 站视频无法逐帧复刻 | 只能取到标题 / 简介 | 按「微信摇骰子表情包」的效果自行实现，未逐帧照搬 |

### 9.3 已知的代码残留（可清理，但要小心）

`style.css` 第 35–77 行仍保留 `/* top bar */` 分区：顶栏 HTML 已删除，`#topbar` / `.brand` /
`#hud-stats` / `.stat` / `.bar` / `#hud-actions` 都是**死规则**。
但**同一段里的 `.btn` / `.btn.primary` / `.btn.ghost` / `.btn.tiny` / `.btn.logbtn` 仍被广泛使用**（日志按钮、
弹窗、背包等），删分区时不要把 `.btn` 一起删掉。

### 9.4 明确的「不要做」清单

- ❌ 不要把玩法逻辑写进 `ui.ts` / `render.ts`（表现层只负责显示和收集意图）。
- ❌ 不要手改 `dist/`，它永远由 `npm run build` 生成。
- ❌ 不要在 3D 骰子链路上用 `filter`（会破坏 `preserve-3d`）。
- ❌ 不要在 `spec.ts` 的模板字符串里写反引号。
- ❌ 不要把 `GAME_SPEC` 的数值抄到本文或别处。
- ❌ 不要给棋盘加「随机墙 / 随机断路」而不补连通性兜底。
- ❌ 不要引入 `filter: none` 之类全局改动去"修"某个视觉问题。
- ❌ 不要为了"更完整"擅自把第 11 节的简化项当成 bug 修掉。
- ❌ 新增 DOM 文案时不要直接拼接未转义字符串；`ui.ts` 有 `esc()`，`renderLog()` 已用它。
- ❌ 不要把数值 / 内容写回 `config.ts` 里"图省事"；配置台与 `game.json` 是唯一入口。
- ❌ 不要在逻辑层恢复随机挑内容（现抽敌人 / 现抽事件 / 现抽掉落）；那会毁掉「节奏精确可控」。

---

## 10. 验证闭环（每次交付前必跑）

### 10.1 命令

```bash
cd /c/project/gamejam
npx tsc --noEmit          # 或 npm run typecheck
npm run build             # 产物 dist/
npm run dev               # 游戏 http://127.0.0.1:5173/ · 配置台 /editor/index.html
```

`base: './'` 意味着 `dist/index.html` 也能直接以 `file://` / 任意子路径打开验证；
`npm run build` 会同时产出 `dist/index.html` 与 `dist/editor/index.html`（Vite 双入口）。

### 10.2 无头浏览器验证（本工程一直用这套）

- 浏览器：系统自带 Edge（`/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`）。
- 驱动：`playwright-core`，**装在工程外的临时目录**（如 `/tmp/pwtest`），用 `node checkX.cjs` 跑。
- **验证脚本不要放进工程目录**：会污染仓库，且 Vite HMR 下动态 `import()` 源码会拿到另一份模块实例（见 9.2）。
- 脚本里通过 `window.__MISTFALL__*` 造数 / 触发动作 / 断言 DOM，并截图到系统临时目录后目视确认。

### 10.3 调试句柄（仅 `import.meta.env.DEV`，生产构建自动剔除）

在 `main.ts` 末尾定义：

| 句柄 | 用途 |
|---|---|
| `window.__MISTFALL__` | `G`（可直接改 `G.run.hp` / `mana` / `cur` / `board` 造场景） |
| `window.__MISTFALL_VIEW__` | `view`（相机，测试离屏 / 拖动） |
| `window.__MISTFALL_REFRESH__` | 手动 `UI.refresh()` |
| `window.__MISTFALL_ACT__` | `actions` 对象（直接调 `onStartRun` / `onExtract` 等） |
| `window.__MISTFALL_ENTER__` | 手动重跑 `onEnter()` |
| `window.__MISTFALL_IS_ROLLING__` / `window.__MISTFALL_SKIP_ROLL__` | 查 / 跳过动画 |

### 10.4 检查清单

- [ ] `tsc --noEmit` 无报错；`npm run build` 成功
- [ ] 浏览器控制台零 JS 报错
- [ ] 完整走一遍：答题 → 营地 → 进图 → 投骰 → 选方向 → 搜集 → 战斗 → 撤退 / 绕开 → 撤离 → 结算 → 养成 → 再进图
- [ ] 掷骰动画：翻滚中正对留空、逐颗停稳淡入、定格只露一面、总点数正确、点击跳过不卡流程
- [ ] 界面：无顶栏；左下红柱 / 右下紫柱随数值变化；小地图在右上最上；底部横条可见；日志窗口开关（按钮 / `L` / ✕ / `Esc`）全通
- [ ] 条件按钮：离屏才出现「回到自身」、撤离点才出现「撤离」、局外不显示背包按钮
- [ ] 760×640 窄屏无溢出、无重叠
- [ ] 工程目录无临时脚本 / 截图残留（`.gitignore` 已列常见前缀）

### 10.5 配置台检查清单

- [ ] `/editor/index.html` 打开后画布有 32 个节点、连线与下方 18 层节奏视图正常，右侧校验显示「通过」
- [ ] 点格子出属性面板；改 `kind` 后 `refId` 下拉跟着换；加 / 删掉落行、连线模式、拖拽改层 / 车道都生效
- [ ] 内容表（道具 / 敌人 / 心魔 / 事件 / 词条 / 全局）可编辑，改动即时写 `localStorage` 草稿且状态变「未导出」
- [ ] 「导出定稿」下载 `game.json`；带校验错误时拒绝导出；「清除草稿」能回到随包默认
- [ ] 「▶ 试玩」打开游戏页并读到草稿；**两次进图棋盘签名完全一致**（固定地图的核心断言）
- [ ] 草稿里制造一个错误引用，游戏页应回退到随包配置并在控制台告警，而不是崩溃

---

## 11. 已知简化（**不是 bug**，Jam 之后再做）

| 项 | 现状 | 后续方向 |
|---|---|---|
| 真实异步 PVP | **没有后端**。用配置化的「心魔」代替：`GhostDef` 的强度匹配系数 + 硬上限 + 固定构筑，玩家仍需针对它做决策 | 快照上传 / 匹配换成 Supabase 或 Cloudflare Workers |
| `道具.xlsx` | 仓库里有这个文件，**未接入**，只是原始策划资料（内容已迁入 `game.json: items`） | 需要时作为配置台导入的数据源 |
| 配置台 | 纯前端独立页，草稿存 `localStorage`，导出靠下载 / File System Access | 若要做多人协作配置，再考虑后端 |
| 美术 / 音效 | 全部是 emoji + CSS 渐变 + Canvas 图形，无音效 | 大地块（236 世界单位）就是给后续美术留的画布 |
| 移动端 | 只在 `@media (max-width: 760px)` 保证不溢出 / 不重叠，**未专门适配触屏** | 真机适配、指针事件与手势 |
| 平衡 | 数值集中在 `game.json`，只做了一轮手感下调 | 用配置台的节奏视图 + 实机多局调参 |
| 存档 | `localStorage`，无云同步、无账号 | 同上，随后端一起做 |
| 净化 / 提纯链条 | 目前只体现在道具命名与「提纯祭坛」事件里，**没有独立的链条玩法** | 这是概念源头，Jam 竖切未展开 |

---

## 12. 版本演进（理解设计是怎么收敛的）

| `SPEC_VERSION` | 改动 | 触发来源 |
|---|---|---|
| `0.3.0-mana-camera` | 灵力取代雾压、3×3 小视距与逐格驱雾 | 「不需要雾压，用背包和灵力限制」 |
| `0.4.0-grid-bag` | 4×5 网格背包、多格道具、地块放大两倍、前期怪削弱 | 「地块再大两倍、人物要更小、打不过」 |
| `0.5.0-dice-orb` | 左下大圆移动按钮、严格两步移动、d12 掷骰动画 | 「移动按钮要显眼、先投骰再选方向」 |
| `0.6.0-d6-3d` | 参考 `Loader_104` 改为 CSS 3D **六面骰** | 「看一下这个工程，骰子改为 6 面骰」 |
| `0.6.1-d6-slow-reveal` | 连续减速停稳、定格只露一面、停稳后图标淡入 | 「停下后感觉是强行切到了最后的结果」 |
| `0.6.2-layout-rail` | 小地图移到最右上、格子信息移到最下方横条、日志改调试浮窗 | 「日志不是给玩家看的」 |
| `0.6.3-vitals` | 删顶栏、生命 / 灵力改柱状血管、隐藏一堆数值、按钮改条件显示 | 「去掉上方状态栏…」 |
| `0.7.0-config-studio` | 数据层重构：`game.json` 成为唯一事实来源；随机地图 → 固定可配置关卡；心魔实体化；可视化配置台（草稿 / 定稿 / 试玩 / 校验 / 节奏视图） | 「地图变成固定的可配置的，配置工具是可视化的，道具、怪物、心魔等都需要可配置」；高层目标选「节奏精确可控」 |

**规律**：几乎每次大改都是「玩家感受」层面的反馈，而不是功能缺失。
新增功能前先回到 `GAME_SPEC` 的「高层目标」两句话问一遍。

---

## 13. 交付与协作约定

### 13.1 每次改动后必须同步的三处

1. `src/spec.ts` 的 `SPEC_VERSION`（递增）与 `GAME_SPEC` 中受影响段落的描述。
2. **本文**（`DEV_GUIDE.md`）：如果改了架构、文件职责、不变量、维护方式或版本演进表。
3. AI 工作日志：WorkBuddy 会在 `…/.workbuddy/memory/YYYY-MM-DD.md` 按日追加。
   这是**助手侧记录，不是工程文件**，换环境路径会变，**不要把它当事实来源**。

### 13.2 提交前

- `git status --short` 确认没有临时脚本 / 截图 / `dist/` 被误提交（`dist/` 已在 `.gitignore`）。
- **`.workbuddy/` 是助手侧工作日志，已在 `.gitignore` 中，任何情况下都不要提交到仓库**；
  它不是工程文件，换环境路径会变，也不作为事实来源。
- 确认 `npm run build` 已重新生成 `dist/`（若交付物包含静态产物）。
- 预览给需求方时提供可点开的本地地址
  （`npm run dev` → 游戏 `http://127.0.0.1:5173/`、配置台 `http://127.0.0.1:5173/editor/index.html`），
  并说明「点哪里能看到这次改动」。

### 13.3 一句话总结给下一位 AI

> 这是一个**用玩家感受驱动、被反复推翻过的**竖切原型。
> 数值 / 内容 / 固定地图在 `src/data/game.json`（用可视化配置台改），设计意图在 `spec.ts`，改法在本文；
> 逻辑层不许碰表现层、不许重新随机挑内容，地图不许断路，移动必须两步，骰子必须自然停稳后才显图标；
> 编辑器草稿只在浏览器本地，导出定稿才进仓库；改完 `tsc` / `build` / 无头浏览器三连，再同步版本号。
