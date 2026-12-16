# 搜神榜 — 开发文档（AI 接手指南）

> **给下一位 AI 的第一句话**：读完本文件即可开始修改本工程。不要凭记忆推测设计，不要"顺手优化"下面的机制——
> 很多看起来很怪的写法，都是被玩家体验反复推翻后定下来的，第 7 节逐条写了原因。

- 工程路径：`C:\project\gamejam`（从 `https://github.com/shiro1212121/gamejam` 克隆）
- 文档对应版本：`SPEC_VERSION = 0.19.0-bag-equipment`
- 最后核对：2026-12-16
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
| `index.html` | 88 | 游戏页静态骨架、所有容器 ID、按钮 `data-act` | `#world` `#minimap` `#right-rail` `#tile-bar` `#vital-*` `#log-window` `#roll-col` `#modal-root` |
| `editor/index.html` | 44 | 配置台独立入口骨架（顶栏含全局搜索框） | `#ed-topbar` `#ed-search` `#ed-nav` `#ed-main` `#ed-side` |
| **`src/data/game.json`** | 2962 | **唯一**数值 / 内容表 / 固定地图事实来源 | `balance` `layout` `rings` `dice` `diceColors` `diceDefs` `items` `affixes` `techniques` `quiz` `enemies` `ghosts` `events` `maps` `lootPools` |
| `src/data/types.ts` | 137 | 配置态类型 | `GameConfig` `MapDef` `MapTileDef` `GhostDef` `UpgradeDefData` |
| `src/data/load.ts` | 190 | 加载 / 旧草稿结构归一化 / 导入导出（旧槽位 `head` → `shoes`） | `CONFIG` `CONFIG_SOURCE` `defaultConfig()` `parseConfig()` `readDraft()` `saveDraft()` `exportConfig()` `activeMap()` |
| `src/data/validate.ts` | 335 | 唯一的不变量校验实现（编辑器与运行时共用），含 `art/` 路径、`assets.diceFaces`、槽位与背包道具 `bagCols/bagRows` 校验 | `validateConfig()` `ConfigIssue` `ART_PATH_RE` |
| `vite.config.ts` | 210 | Vite 构建 + dev server 中间件 `/__assets/list·upload·rename·delete`（批量导入写 `public/art/**`，`watch.ignored` 屏蔽 art 热重载） | `assetApiPlugin()` |
| `src/editor/*.ts` | 3011 | 可视化配置台（外壳 / 状态 / 字段 / 表格 / 地图 / 全局 / 资源库 / 搜索 / CSS） | `store.ts` `schema.ts` `fields.ts` `tables.ts` `mapview.ts` `global.ts` `assets.ts` `search.ts` `main.ts` `editor.css` |
| `src/types.ts` | 366 | **全部**运行时类型定义，无逻辑 | `BoardTile` `BoardLootItem` `LootPoolDef/Entry` `TileLootRoll` `RunState` `SaveData` `DiceDef/DiceFace` `DiceColorDef` `TechniqueDef/Condition/FormulaTerm` `CombatState` |
| `src/config.ts` | 139 | 把 `game.json` 装配成常量名 + 派生函数 | `CONFIG` `ITEMS` `LOOT_POOLS/LOOT_POOL_MAP` `DICE_DEFS/DICE_MAP` `DICE_COLORS` `TECHNIQUES` `BASE` `BOARD` `BARE_DICE` `UPGRADE_DEFS` `SLOT_LABEL` `EQUIP_SLOTS` `diceByIds()` |
| `src/technique.ts` | 125 | **心法求值纯逻辑**（编辑器预览 + 战斗结算共用） | `rollContext()` `checkCondition()` `evalFormula()` `resolveTechniques()` `conditionLabel()` `formulaLabel()` |
| `src/loot.ts` | 58 | **搜集掉落预掷纯逻辑**（进图时为每个格子算本局产出） | `weightedPick()` `rollTileLoot()` |
| `src/spec.ts` | 291 | `GAME_SPEC` 规格文本 + `SPEC_VERSION` | 营地弹窗「规格」按钮读它；**是模板字符串** |
| `src/state.ts` | 524 | 存档、`G`、派生属性、网格背包 / 装备栏算法（动态背包尺寸、拖出丢原地） | `G` `loadSave()` `saveGame()` `bonuses()` `activeTechniques()` `techniqueSlots()` `bagCols/bagRows()` `placeInBag()` `equipFromBag()` `unequipSlot()` `dropFromBag()` `dropOverflowToFeet()` |
| `src/board.ts` | 383 | 固定地图装配、移动判定、骰池与投掷 | `instantiateBoard()` `curTile()` `observeAround()` `moveOptions()` `blockedOptions()` `equippedDice()` `dicePool()` `combatDicePool()` `rollIconDice()` |
| `src/combat.ts` | 173 | 战斗状态构造与回合结算（敌我双方掷骰 + 心法触发） | `startCombat()` `rollTurn()` `combatPowerHint()` |
| `src/render.ts` | 1047 | Canvas 世界（**2:1 等距投影**）、地块 / 角色美术、相机、小地图、纸娃娃、命中测试 | `view` `projX()` `projY()` `screenToWorld()` `projectedBounds()` `drawTileArt()` `drawPlayer()` `isPlayerOffscreen()` `focusPlayer()` `drawLinks()` `drawBlockedArrows()` `renderAll()` `pickDoor()` |
| `public/art/tiles/*.png` | 10 张 | 512×512 透明地块美术（taoyuan / guanghan / leijie / cangjing / kunlun / xianshi / longgong / guanxing / huangquan / xiaoleiyin），台面宽统一 88%、锚点 (0.5, 0.55) | `art/tiles/<名>.png`，由 `game.json` 各地块 `art` 引用 |
| `public/art/character/player.png` | 1 张 | 370×512 透明玩家立绘（脚底贴下沿） | `layout.board.heroArt` 引用 |
| `public/art/sky.webp` | 1 张 | 1672×941 场景底图（云端仙山）；渲染时 cover 铺满 + 压暗 / 暗角 | `layout.board.sceneArt` 引用 |
| `public/art/icons\|dice\|scenes/` | 按需创建 | 编辑器「资源」页导入的道具图标 / 骰面 / 背景底图；`art/character/` 与 `art/tiles/` 一并纳入资源库管理 | `assets.diceFaces` 及各条目的 `icon` / `art` 引用 |
| `src/ui.ts` | 1123 | HUD、血管、弹窗、背包 / 装备栏拖拽、心法装配、静态骰子、3D 掷骰动画 | `UIActions` `initUI()` `refresh()` `diceSVG()` `showDoorMessage()` `showBag()` `showBase()` `showCombat()` `techniquePanel()` |
| `src/style.css` | 849 | 全部样式 | 分区注释见下表 |
| `src/main.ts` | 904 | 流程编排、输入、结算、`UIActions` 实现（装备拖拽落点）、调试句柄 | `doMoveRoll()` `stepTo()` `onEnter()` `onDropItem()` `finishRun()` `actions` `boot()` |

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
| `DiceDef / DiceFace` | 类型在 `types.ts`，数据在 `game.json`（`diceDefs[]` / `dice.bare`） | **数据**：一枚骰子 6 个面，每面一个图标或空 + 一个预设颜色 id；装备 / 敌人用 `diceIds` 引用，可多枚 |
| `DiceColorDef` | `types.ts` / `game.json: diceColors` | **颜色预设**：id + 名称 + hex；骰面与心法条件 / 公式都按 id 引用 |
| `TechniqueDef` | `types.ts` / `game.json: techniques`；求值在 `technique.ts` | **心法**：条件树（与或非）+ 公式效果；不是骰子，但按本次掷骰的图标 / 颜色数触发 |
| `RollDieView` | `types.ts`，由 `board.ts: rollIconDice()` 产出 | **一次投掷结果**：`faces[6]` 全量 + `faceIndex` + `hit` + `faceColorId/faceColorHex` |
| `diceSVG()` / `.d3-cube` | `ui.ts` / `style.css` | **两种视觉**：静态展示是 SVG 等距三面立方体；投掷动画是 CSS 真 6 面立方体 |

静态展示用三面等距显得立体，投掷定格用一面正对显得干净——**这是刻意的不同，不要统一**。

---

## 5. 核心数据模型

### 5.1 双层状态

- `G.save`（`SaveData`）：跨局持久化，`localStorage` key = `mistfall-save-v1`，`version = 10`。
  含 `exploredTiles`（地图 id → 配置态格子 id）/ `observedTiles`（地图 id → 跨局已观察格子 id）/
  `exhaustedLoot`（地图 id → 已刷出过的「格子id#配置序号」，
  refresh=false 的库跨局耗尽）/ `materials` / `upgrades`（含 `technique`）/
  `techniques`（局外装配的心法 id）/ `stash`（仓库）/ `vault`（保险库）/ `unlockedRing` /
  `quizDone` / `initialAffixes` / `affixes` / `runs` / `wins`。
- `G.run`（`RunState`）：单局状态，**不进存档**。含 `mapId` / `doors` / `board` / `cur` / `prev` /
  `hp` / `mana` / `bag` / `broughtUids` / `equipped`（`Record<EquipSlot, ItemInstance | null>`，直接存实例、不占背包格）/
  `affixes` / `techniques` / `log` / `pendingMp` / `lastRoll` / `outcome`。
- `techniqueSlots()` = `BASE.techniqueSlots(0)` + `upgrades.technique`；`activeTechniques()` 按槽位截断。

`loadSave()` 会**清洗**旧存档：过滤掉已不存在的道具 id / 词条 id，并剥掉仓库物品的 `x/y`
（进图时才按尺寸重新摆进网格）。改存档结构时见 8.8。

### 5.2 已探索 / 已观察 / 门 —— 信息隐藏的核心

| 状态 | 含义 | 玩家看到什么 |
|---|---|---|
| 两者都不是 | 本场没观察过、也没探索过 | **连轮廓都不画**（世界 / 小地图都不出现） |
| `observed`（已观察） | 看到过但还没踏进去的格子，跨局存 `SaveData.observedTiles` | 只知道「这里有个格子」：`? 未知` + `移 N` 徽标；**不显示类型 / 图标 / 战利品 / 搜集环** |
| `explored`（已探索） | 本场或**以前**的探索曾经到过，跨局存 `SaveData.exploredTiles` | 显示里面有什么；回头进入只需 1 点移动力 |

- **已观察的定义**：到达某格后，所有与它直接连接的格子，加上网格坐标**十字距离一格内**
  （`|Δlayer| + |Δlane| ≤ 1`）的格子，都成为已观察并立刻落盘（`board.ts: observeAround()` →
  `state.ts: markObserved()` 写入 `SaveData.observedTiles`）；下局 `instantiateBoard()` 按存档
  把 `observed` 恢复为 true，玩家仍然记得看到过哪些格子，但没有探索过的格子依旧只显示「? 未知」。
- `stepTo()` 成功进入时先 `markExplored()` 落盘，再 `observeAround(to)`，**随后**才 `onEnter()` 揭晓内容。
- **小地图只画已探索格**：未探索的点、点之间的连线、撤离点绿点一概不画；世界里也不再给
  未探索撤离点单独标绿圈（v0.8 起这条压过旧的「撤离点位置始终标注」约定）。
- **门**（`MapTileDef.doors` / `RunState.doors`）：门位于某格中、与相邻格连接之处，
  `to` 必须在该格 `links` 里。开门消耗背包里指定的材料道具（material 类 × 数量，
  `state.ts: hasDoorCost() / consumeDoorCost()`）；开启后**跨局永久保留**：
  `main.ts: openDoor()` 开门时 `markDoorOpened(mapId, key)` 落盘到 `SaveData.openedDoors`（地图 id → 稳定 key `host>to`），
  `instantiateBoard()` 装配时据此恢复 `opened`，回基地下次出来门仍是开的。
  未开启时 `moveOptions()` 过滤掉整条连接；`linkVisible()` 管连线画不画。
  - 普通门：两侧都能看到门和连线。
  - 暗门：只有**门所属格被探索过**才显现（`doorVisible()`），此前门与连线都不画。
  - **搜集型暗门**（v0.14，`DoorDef.discoverBySearch`，仅 secret）：藏得更深，宿主格探索过还不够。
    判定顺序：`board.ts: pendingDiscoverDoor(tileId)` 找本格挂着的、未发现的搜集型暗门；
    `doorVisible()` 在 `discoverBySearch && !discovered` 时直接 false（连线、方向、托盘全不泄露）。
    `main.ts: doSearch()` 掷骰前用「本格道具是否为空」定本次是搜道具还是搜暗门：道具已空才搜暗门，
    于是暗门必定是本格**最后**才出来的东西（`label` 显示「搜寻暗门」）；没有道具的格子也能直接搜。
    **发现进度**（v0.15）：`DoorDef.searchNeed`（缺省 8）是发现所需进度；`BoardDoor.discoverProgress`
    是本局累计（不进存档、每局从 0 开始），只有道具清空后的搜集才累加，道具阶段的进度不计入。
    每次搜暗门都消耗搜集骰 + 灵力，达标才 `d.discovered=true` + `markDoorDiscovered(mapId, key)` 落盘到
    `SaveData.discoveredDoors`，`instantiateBoard()` 装配时恢复；未达标只给「暗门进度 X/Y」反馈。
    发现后仍是门，通行照旧走 `openDoor()` 耗材料。
    `ui.ts: canSearch` 放宽到「有道具或有待发现暗门」，格子面板显示暗门的紫色进度条。
    配置校验：只有 `kind=secret` 才允许该标记，`searchNeed` 必须是 ≥1 的数字。默认地图 t21→t31 的暗门作示例（8）。
  - **通行提示**（v0.11）：`DoorDef.message` 多行文本 → 装配进 `BoardDoor.message`。
    `board.ts: blockedOptions()` 列出「看得见且未开启」的门方向（暗门未显现的不列，避免泄露），
    `render.ts` 画琥珀 / 紫虚线箭头 + 「门」圆标 + 目标格虚线框，`pickMoveTarget()` /
    `pickMoveByDir()` 都把它们并入候选（移动骰不再有结果托盘）；`stepTo()` 拦下后调 `ui.ts: showDoorMessage()`
    弹出配置文案、开启消耗，材料够还能用 `door-open` 直接在弹窗里开门。
    `message` 留空 → 只 `toast` 一条短提示。投骰后只有门方向可选时 `pendingMp` 不会被清零。

### 5.3 背包与装备栏（默认 3 列 × 3 行 = 9 格；装备背包道具可替换尺寸）

- `ItemInstance` 在背包里时自带 `x/y`；穿在装备栏里时不占格子、没有坐标（`RunState.equipped[slot]` 直接存实例）。
- 占格尺寸由 `itemSize()` 决定，可用 `ItemDef.w/h` 覆盖。
  护甲 `2×2`、武器 `1×2`、鞋子 `2×1`、饰品 / 材料 / 背包道具 `1×1`、**消耗品 `0×0`（不进背包）**。
- **五个装备槽**：`EQUIP_SLOTS = ['weapon','armor','shoes','trinket','backpack']`，各最多一件。
  道具只有拖进对应槽位后才生效（`ui.ts` 指针拖拽 → `main.ts: onDropItem()` → `state.ts: equipFromBag()`）。
  换下的旧装备优先放回新装备原来的格子，放不下就丢在原地。
- **动态背包尺寸**：`bagCols()` / `bagRows()` 在装备了背包道具（`slot='backpack'`，带 `bagCols/bagRows`）时
  直接返回该道具的尺寸，否则回退 `layout.bag`（3×3）+ `upgrades.bag` 行。
  `equipFromBag()` 穿上背包后、`unequipSlot()` 脱下背包前（先恢复尺寸）都会调
  `dropOverflowToFeet()`：把超出新边界的道具从背包移除并丢在当前格 `loot` 里；卸下的背包道具本身放不进新背包也会丢在原地。
- **拖出背包 = 丢在原地**：`onDropItem(uid, 'ground')` → `dropFromBag()` / `unequipSlot(slot, true)`，
  调用 `dropInstanceAtFeet()` 往 `curTile().loot` 里 push `{ id, count: 1, need: tile.searchProgress, rollKey: '' }`；
  点物品右上角 ✕ 也走同一条路径。回来一搜即可捡回。
- 不再自动穿戴：进图时所有物品都在背包里，拖进装备栏才生效。
- `placeInBag()` 行优先找第一个能放下 `w×h` 的**连续**空位，找不到返回 `null`。
- `compactBag()` 按面积从大到小重排，**保留 uid**。
- 装不下的物品**留在当前格 `loot` 队列里**（`need = 当前搜集进度`，回来一搜即可再捡），
  并自动打开背包弹窗提示整理 / 丢弃 / 重试拾取。
- `BoardTile.loot` 是 `BoardLootItem[]`，每条带 `id / count / need / rollKey`；
  `need` 来自 `ItemDef.searchNeed`，`count` 来自道具库里那一组的「个数」，`lootMax` 是本格本局抽取次数上限快照。

### 5.4 骰子 / 颜色预设 / 心法

- 两大类四小类：战斗骰 `attack ⚔ / defense ⛨`，资源骰 `move ➜ / search ⌕`；
  还预留 `heal ✚ / crit ✦ / energy ◇`，配置到面上即生效。
- **`diceDefs` 是骰子库**（每枚带 `id`），`ItemDef.diceIds` / `EnemyDef.diceIds` / `GhostDef.diceIds`
  按 id 引用，可多枚；`equippedDice()` 汇总装备上的所有骰子。`dice.bare` 是没有 id 的徒手基础骰。
- **`diceColors` 是颜色预设**（`id / name / hex`），`DiceFace.color` 只存 id；空面也可带颜色。
  心法条件与公式参数按同一套 id 统计。
- `DiceFace` 6 面，逐面在配置台「骰子」页编辑图标 + 颜色下拉；颜色页可增删预设。
- `rollIconDice(pool, wanted)`：每枚骰子随机落在 `0..5` 某一面，统计命中 `wanted` 的面数，
  同时把整枚骰子的 6 个面交给 UI 做 3D 还原；`RollDieView` 带上投中面的颜色。
- `rollResource('move'|'search')` = 图标数 + `BASE.moveRollBase/searchRollBase` + 词条加成。
- `combatDicePool()` = 装备里的所有战斗骰 + **两枚徒手基础骰**（始终在）+ 赌徒词条额外骰。
- **心法**：`TechniqueCondition` 递归树（`always` / `icon` / `color` / `and` / `or` / `not`），
  `TechniqueEffect.terms` 是 `+ - * /` 串起的项序列，项可为 `const` / `icon` / `color`。
  `src/technique.ts` 的 `rollContext()` 统计本次掷骰，`checkCondition()` 判树，
  `evalFormula()` 从左到右求值，`resolveTechniques()` 汇总伤害 / 护盾与触发日志。
  编辑器里的条件小结与公式预览调用同一份 `conditionLabel()` / `formulaLabel()`。
- **怪物也掷骰**：`startCombat()` 装配 `CombatState.enemyDice`；`rollTurn()` 每回合掷它，
  attack/crit 面转伤害、defense 面转敌方护盾，`enemyAttack` 只是叠加的小额基础攻击。

### 5.5 道具库 / 搜集预掷（`src/loot.ts`）

- `GameConfig.lootPools`：`LootPoolDef { id, name, entries[] }`，
  每组 `LootPoolEntry { itemId, count, weight }` —— 抽中一组就产出 `count` 件 `itemId`，权重决定被抽中概率。
- `MapTileDef.lootRolls`（多条，按顺序）+ `lootMax`（本格最多抽取几次），取代旧的写死 `loot[{id,need}]`。
  每条 `TileLootRoll { poolId, chance(0..100), refresh, max? }`。
- **进图时** `instantiateBoard()` → `rollTileLoot()` 为每个格子一次性算好本局产出：
  按顺序判断概率 → 命中后按权重抽 `min(max ?? 剩余额度, 剩余额度)` 次 → 累计达 `lootMax` 就停止后续所有库。
  每次重新进图都重算；`refresh=false` 的库一旦刷出过，`markLootExhausted()` 写进 `SaveData.exhaustedLoot`，之后跨局跳过。
- 搜集所需进度在**道具**上（`ItemDef.searchNeed`），进图时写进 `BoardLootItem.need`；
  `doSearch()` 累加 `searchProgress` 后由 `collectReadyLoot()` 逐件发放（含 `count` 件、消耗品回灵力、放不下留原地）。
- 旧草稿兼容：`normalizeConfig()` 把每格旧 `loot[]` 折成一个专属道具库 + 一条 100% 的搜集配置，并补道具 `searchNeed`。

---

## 6. 玩法循环与函数链

```mermaid
flowchart LR
  Q["答题 showQuiz"] --> BASE["营地 showBase<br/>配装 / 词条 / 养成"]
  BASE -->|onStartRun| GEN["instantiateBoard(startRing)<br/>装配固定地图 + rollTileLoot 预掷本局搜集产出"]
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
   移动骰不弹底部结果托盘（`renderDice()` 对 move 直接隐藏），点数看左上提示；
   世界里 `drawLinks()` 把当前格相连的可走连线画成蓝色流动虚线 + 呼吸辉光；其余连线默认灰色。
2. 玩家直接点地块选方向：`pickMoveTarget(clientX, clientY)` / `pickMoveByDir()` / 数字键 `1-9`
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
| 默认 3×3 **网格背包**（可被背包道具替换为更大尺寸）、道具占不同尺寸 | 列表背包 / 只数格子 / 固定 4×5 | 大件需要连续空位 → 碎片化 → 整理与取舍本身就是乐趣；背包道具提供成长空间（如储物戒 5×5）；背包填满自然把玩家推向撤离点 |
| **五槽装备栏**（武器 / 衣服 / 鞋子 / 饰品 / 背包）在上方，拖入才生效、不占背包格；拖出背包丢在原地 | 点击背包物品穿脱 / 装备仍占格 / 直接销毁 | 拖拽穿戴更直观；装备与背包分离后「背包越大能带越多」的扩容才有意义；拖出丢原地避免误操作永久损失 |
| 装不下**留原地** + 自动弹背包 | 直接丢弃 / 禁用搜集 | 不能让玩家因为背包满而失去已搜到的东西；留原地可回来捡 |
| 骰面**只有图标、没有数字** | 传统 d6 点数 | 图标直接表达"这枚骰子干什么"，配装取舍一眼可读 |
| **d6 六面骰**（CSS 3D 立方体） | d12 十二面体 SVG | 需求方指定改成 6 面骰，参考 `Loader_104` 的真实立方体翻滚 |
| 动画**先快后慢连续减速** + 停稳后才淡入图标 | 7 段关键帧 + JS 定时一次性替换骰面 + 二次弹跳 | 旧版「停下瞬间被强行换成结果」有割裂感。现在只有起止两帧 + 强 ease-out，靠 `animationend` 逐颗 reveal |
| 定格**只露正面一个面** | 定格在 `rotateX(-16°) rotateY(-18°)` 露三面 | 展示要立体、定格要干净：静态 SVG 保持三面等距，3D 定格正对 |
| **两步移动**（投骰 → 再选方向） | 点格子一步到位 / 单路自动移动 | 「再决定往哪块地」这一步是决策感，不能省 |
| 进入前**只知移动力、不知内容** | 进入前就显示格子类型 / 战利品 | 踏入前的犹豫是核心张力；内容在踏入那一刻才揭晓 |
| **3×3 小视距**、大地块、人物约占格子三成 | 自由缩放看全图 | 给美术留画布；逐格驱雾才有探索感 |
| **2:1 等距微缩景观视角** + 图片地块 / 角色立绘 | 正俯视菱形网格 + 程序绘制的地块与分层角色 | 地块美术是 2:1 菱形台面 diorama；绘制按 `projX=(u−v)·ISO_X`、`projY=(u+v)·ISO_Y` 投影，按 `col+row` 画家算法排序，逻辑世界坐标不变；格子未配 `art` 或角色未配 `heroArt` 时仍退回原程序绘制 |
| 地块之间**留空隙 + 台面边缘到边缘的连线**，台面尺寸统一 | 地块贴靠拼在一起、连线压在地块下面看不见 | 地块靠在一起时玩家看不出哪两块相通；`ISO_X = ART_W × 0.72` 拉开间距，连线画在地块之上并从台面边缘连到边缘（两端圆点）；导出时把每张地块台面宽度统一成图片宽的 88%，消除各图大小 / 高度不一 |
| 界面**隐藏**背包格数 / 圈层 / 材料 / 强度 | 顶栏一排状态数字 | 需求方明确要求不给玩家看这些数值，只保留生命 / 灵力两根柱状血管 |
| 「回到自身」**仅自身离屏时出现** | 常驻按钮 | 常驻按钮是噪音；`isPlayerOffscreen()` 按角色屏幕坐标判断 |
| 「撤离」**仅站在撤离点时出现** | 常驻禁用按钮写「撤离点未到」 | 不该让玩家一直看着一个用不了的按钮 |
| 「局外 / 规格」**界面上不显示** | 顶栏常驻入口 | 由启动 / 结算弹窗进营地；规格留在源码与营地弹窗内 |
| 日志是**默认隐藏的调试浮窗** | 右侧常驻日志面板 | 明确「不是给玩家看的」；标注「调试用」，按钮放小地图标题栏 |
| 前期怪物 / 幽灵强度**刻意压低** | 原始数值 | 新手带四件初始装备也能打赢；难度靠圈层倍率、Boss 门、构筑深度逐步抬 |
| 首战必打、撤退后可投移动骰**绕开** | 撤退后反复强制再战 | 单线路上被同一个敌人反复卡死会毁掉节奏；等级越高绕开越难，Boss 不可绕 |
| **固定可配置地图 + 可视化配置台** | 每次进图随机生成棋盘与内容 | 需求方要「节奏精确可控」：设计侧要能一层层编排遭遇 / 掉落 / 撤离点并读难度曲线。玩家侧的随机性仍由骰子、配装、词条承担，进入前不知道内容这一条不变 |
| 心魔**实体化**（而不是随机拼幽灵） | `GHOST_NAMES` 随机取名 + `makeGhostItems(power)` 分档 | 让「这格会遇到谁、带什么构筑、掉什么」成为可编排的设计决策，而不是概率产物 |
| **跨局已探索 + 跨局已观察**（相连 + 十字一格） | 每局重置 `revealed` 的逐格驱雾、全图雾块轮廓；已观察只记本局 | 探索要有可积累的记忆：走到过与看到过的地块下局都记得；未观察过的地块不该连轮廓都露出来 |
| **小地图只画已探索格**、未探索撤离点不再标绿点 | 撤离点位置始终标注（旧约定） | v0.8 的新定义直接压过旧约定：小地图不该泄露任何未探索拓扑 |
| **配置台去掉节奏视图** | 按层统计遭遇密度 / 掉落量 / 累计威胁表 | 需求方明确要求移除；门的编排改由画布连线标记 + 属性面板承担 |

---

## 8. 维护手册（How-to 索引）

### 8.1 只改数值 / 平衡 → **用配置台，不要动源码**

| 想改什么 | 配置台位置 | `game.json` 分区 |
|---|---|---|
| 生命 / 灵力 / 各种消耗 / 绕开公式 / 投骰基数 / 强度上限 | 全局 → 基础数值 | `balance` |
| 相机 / 地块 / 背包 / 布局 | 全局 → 布局 | `layout.board / view / bag`（`layout.board.heroArt` 是玩家立绘路径，`layout.board.sceneArt` 是场景底图路径） |
| 圈层倍率与配色、Boss 名 | 全局 → 圈层 | `rings` |
| 基础骰 6 面 | 全局 → 基础骰面 | `dice.bare` |
| 局外升级项与价格、初始装备、答题 | 全局 → 升级项 / 初始装备 / 答题 | `balance.upgradeDefs`、`initialStash`、`quiz` |
| 道具、词条、敌人、心魔、事件 | 对应的内容页表格 | `items` / `affixes` / `enemies` / `ghosts` / `events` |
| 地图拓扑 / 格子类型 / 移动消耗 / 引用 / 搜集配置 | 地图页画布 + 属性面板 | `maps[].tiles`（每格 `art` = `art/tiles/<名>.png`，缺省退回程序地块） |
| 道具库（多组 道具 / 个数 / 权重） | 内容 → 道具库页 | `lootPools` |

`src/config.ts` 只在**加新字段 / 加派生函数**时才动；它把 JSON 装配成 `ITEMS` / `BASE` / `BOARD` 等既有常量名。

### 8.2 加一件道具

1. 配置台「道具」页点「＋ 新增道具」，填 `id`（唯一）、`kind`、`rarity`、`slot`、`power`、`w/h`，
   需要骰子就在最右侧展开 6 面下拉；`ITEM_MAP` 由 `config.ts` 自动生成，**不用改**。
2. 想让它可被搜集：先在「道具库」页把道具 id 填进某个库的条目（同时填「个数」与「权重」），
   再去「地图」页选中格子，在属性面板「搜集配置」里「＋ 库」引用它，并设置概率 / 是否刷新 / 上限与
   「最大道具数量」。所需搜集进度填在**道具**页该道具的「搜集进度」字段上，不在格子上。
   战斗奖励仍可直接写进该格 / 敌人 / 心魔的 `rewards`。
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
`id → 数组下标`、`links` 字符串 id → 下标、`x/y` 由 `col/row` 与 `layout.board` 算，
`tier` 由 `refId` 查敌人 / 心魔配置得到，**全程零随机**。改地图请用配置台「地图」页：
点格子改属性、拖拽改列 / 行、选中格右上角 ＋ 再点目标格连线（见 8.6.2）、工具条加 / 删格子；
属性面板里可为本格的某条连线加「门」（普通门 / 暗门 + 材料消耗行 + **通行提示**多行文本），
也可填 **`name` 内部名称** 与 **`note` 备注**（多行，记录这个格子的设计用途）。

**内部名称 / 备注不会显示给玩家**：它们是 `MapTileDef` 上的可选编辑器元数据，
`instantiateBoard()` 装配 `BoardTile` 时不带这两个字段，世界画布 / 小地图 / 格子信息卡都不读。
编辑器画布会把 `name` 当节点主标签显示（缺省显示类型），有备注的节点右下角标 `✎`，
悬停 `<title>` 看完整备注与名称；SVG 文本会截断，完整原文只存在 tooltip 与属性面板里。
为不吞掉「改完名称马上点备注框」的点击，这两个字段的 `change` 走 `refreshTileVisual()` 局部刷新，不整页重绘。
**节奏视图已于 v0.8 移除**。

画布吃满主区剩余高度，SVG 用固定 `viewBox`（逻辑坐标）+ CSS `width/height` 缩放：
默认「适应」按高度铺满（节点保持可读大小，宽度超出则横向平移）；
画布**右下角**有 `－ / ＋ / 适应 / 全图`（全图 = 缩到整张地图可见并垂直居中），
放在右下是为了不压住顶部轴带的列插入 ＋；左下提示文字用 `max-width` 限宽避让。
滚轮以光标为锚点缩放，拖拽格子的位移会除以当前缩放再换算成 `col/row`。
缩放比与滚动位置存在 `mapview.ts` 模块状态里，重绘 / 窗口 resize 后不跳回起点。

### 8.6.0 框选、整组拖动与自动追加行

普通**左键拖空白处 = 框选**（不是平移）：`main.ts` 在 SVG 里动态插入 `.ed-marquee` 矩形，
松手由 `mapview.ts: selectInRect()` 做节点矩形相交判定，结果写入 `EdState.selectedTileIds`
（按稳定 id 存，插入行列后不需要重算）。`Shift/Ctrl` 点节点可加减选择，点空白处清空。
多选时 SVG 根节点加 `.multi`，选中格用 `var(--ed-accent)` 描边，属性面板顶部出「已选 N 个格子」横幅；
右侧属性面板编辑的仍是主选中格 `selectedTileId = selectedTileIds[0]`。

**拖任一选中格 = 整组按同一网格步长移动**：`previewDrag(ids, dx, dy)` / `finishDrag(ids, dx, dy)`
接收 id 数组，`dl = round(dx/CW)`、`dc = round(dy/CH)` 整组统一施加，未选中的格子不动。
**往下拖出最靠下的一行时追加新行的不是插入**：`finishDrag()` 检测到 `row >= rowCount`
就把 `rowCount` 扩到 `maxRow + 1`（列同理扩 `cols`），格子保持原来的 `col` 落在同列的新行上，
其他格子一律不顺移。这与 8.6.1 的插入行（整体顺移 1）是两种不同操作。

平移改到 **Alt / 空格 + 左键拖动**或**中键拖动**（`e.button === 1`）；空格按下时画布显示 grab 光标。
拖拽结束的「误点抑制」不用会被泄漏的布尔标记：改存 `lastGesture`（时间 + 屏幕坐标），
`click` 只在 300ms 内且同位置时忽略 —— 因为拖拽后重绘 DOM 时浏览器可能根本不派发 `click`。

### 8.6.1 按行 / 列插入（`mapview.ts: insertGridLine()`）

画布上 `col` 是横向的**列**（列 0…n），`row` 是纵向的**行**（行 0…n）。地图没有层级 / 推进方向：位置只用于绘制和「已观察」十字范围，拓扑全靠 `links`，可自由走回头路。
**顶部轴带**（列标签那一行）每个列间隙有一个 `.ed-add[data-ed-act="insert-col"][data-at=k]` 小 ＋，
**左侧轴带**（行号那一列）每个行间隙有一个 `insert-row` 小 ＋，各 `n+1` 个
（第 0 行上方 / 各行之间 / 末行下方；第 0 列左侧 / 各列之间 / 末列右侧）。
位置由 `addColX(k) = PX + k*CW - (CW-NW)/2` 与 `addRowY(k) = PY + k*CH - (CH-NH)/2` 算，
正好落在两个节点的空隙中心；悬停 `<title>` 写明在哪两列 / 两行之间插入。
原工具条第二行的位置下拉已移除，`handleMapClick()` 直接读 `ds.at` 调 `insertGridLine()`。

**k = 插在第 k 行（或第 k 列）之前**：当前地图里 `row >= k`（或 `col >= k`）的格子坐标整体 +1，
更小的坐标不动。连线、门、`startTileId`、`spawnByRing` 都按稳定 id 引用，**不跟着改**；
`ring` / `kind` / 掉落等也不变。同时：

- 插行 → `layout.board.rowCount += 1`；插列 → `layout.board.cols += 1`，
  且当前地图是启用地图时 `gateCols` 中 `>= k` 的列号同步 +1（Boss 门所在列的参考元数据）。
- `renderMapSvg()` 的网格范围取 `columnCount() / rowCount()`（配置计数与实际最大坐标的较大值），
  所以新空行 / 空列会在画布上留出可见的格位与轴标签。
- 末尾插入（k = n）不移动任何格子，只扩张网格；连续插入会累加。

例：A = L0,2 与 B = L1,1 相连时，插第 1/2 行之间(k=2) → L0,3 / L1,1；
插 L0/L1 之间(k=1) → L0,2 / L2,1；插第 0 行上方(k=0) → L0,3 / L1,2；插 L0 左侧(k=0) → L1,2 / L2,1。

**插入空列会留下一个没有格子的层**，校验可能提示层不连续 / 缺出口（WIP 状态），
需在新列里用「＋ 格子」补节点、用 8.6.2 的加号连线接上两边；插空行不影响连通性。

### 8.6.2 连线：格子 ＋ 拉线、点线选中、Delete 删除

旧的「连线模式」按钮与 `EdState.linkMode` 已移除，改为**就地发起连线**：

- 每个 `.ed-node` 内都嵌了 `.ed-node-add[data-ed-act="start-link"][data-from=id]`（右上角小圆 ＋），
  CSS 用 `.ed-node.sel .ed-node-add` 显示，`#ed-map-svg.multi`（多选）与 `.linking`（连线中）隐藏。
  因此**单选一个格子**才会出现加号；多选、正在连线时不会出现。
- 点加号把 `EdState.linkFrom` 设为该格（纯 UI 状态，走 `notifyPropsOnly()` 局部刷新，不写草稿 / 不整页重绘），
  工具条 `#ed-link-tip` 显示「从 X 出发」，SVG 根节点加 `.linking`，源格描 `#f0b560`。
  此时 `main.ts` 的 `mousedown` 不启动拖格 / 框选，左键只用来点目标格。
- `handleNodeClick()` 见到 `linkFrom` 就建立**双向 links**（已连过则忽略，不产生重复项），
  清空 `linkFrom` 并 `touch()`；点自身、`Esc`（`cancelLink()`）取消连线而不改数据。
- 每条连线渲染成一个 `.ed-link-group[data-ed-act="select-link"][data-link="a|b"]`，
  key = 两端 id 排序后以 `|` 拼接（**坐标顺移 / 重绘后不变**）；组内 `<line class="ed-link-hit">`
  是 `stroke-width:12` 的透明粗线，扩大点击命中范围，门标记也在组内。
- `selectLink()` 选中连线时清空格子选择与 `linkFrom`（连线选中与格子选中互斥），
  `notifyPropsOnly()` 切换 `.sel` 高亮、更新 `#ed-link-tip` 与右侧 `renderLinkProps()` 面板
  （显示两端、门类型与消耗、删除按钮）。点画布空白处由 `clearCanvasSelection()` 清掉所有选择态。
- `Delete` / `Backspace` 在**非输入框**且地图页时调 `deleteSelectedLink()` → `deleteLink(key)`：
  两端 `links` 各去掉对方，并 `removeDoorsForLink()` 清掉挂在这条连线上的门，然后 `touch()`。
  输入框 / textarea / select / contenteditable 里的 Delete 不会删线（`editing` 判断）。

**由 `src/data/validate.ts: validateConfig()` 守住的硬性不变量**（编辑器右侧实时显示）：
- 格子 id 唯一、起点唯一且类型为 `start`、`links` 双向且目标存在、从起点 BFS 可达所有格子。
- **地图是自由连通图，没有层级 / 推进方向**：不要求起点在特定位置，不要求「上一层 → 下一层」的出入边，
  也不要求 Boss 门单层单节点；同一 `(col, row)` 不能叠放两个地块。位置只用于绘制与「已观察」十字范围。
- 每个圈层至少一个 `extract` 点；`spawnByRing` 的落点必须存在。
- `kind` 与 `refId` 的类型匹配、所有 `lootPools[].entries` / `rewards` / `gear` 引用的道具 id 存在、
   `lootRolls[].poolId` 指向的库存在且概率在 0..100、骰子必须 6 面。
- `startRing > 0` 的「传送」是**把 `run.cur` 挪到 `spawnByRing` 指定的格子**，不是重建棋盘。
- 门的 `to` 必须出现在所属格的 `links` 里、同一条连线只能有一扇门、消耗只能是材料类道具且数量 ≥1。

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
   嵌套对象要像 `upgrades` / `exploredTiles` 那样单独展开）。
3. `SAVE_KEY` 里带 `v1` 是历史命名，**不要靠改 key 来"迁移"**——会让老玩家存档直接消失。
4. 配置草稿（`game.json` 结构）另有一层兼容：`src/data/load.ts: normalizeConfig()` 会把旧草稿里
   内嵌的 `items[].dice` 搬进 `diceDefs` 并补 `diceIds`，把格子上写死的 `loot[{id,need}]` 折成
   专属 `lootPools` 条目 + 100% 的 `lootRolls`，补道具 `searchNeed`，并补齐 `diceColors` / `techniques` /
   `lootPools` / `balance.techniqueSlots` 与升级项；`defaultConfig()` / `parseConfig()` 都过这一层。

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
6. 「清除游戏存档」清的是**另一套** key `mistfall-save-v1`（玩家进度：探索 / 背包 / 开门 / 心法养成），
   与配置草稿互不影响；共用常量在 `data/keys.ts`。二次确认后 `localStorage.removeItem(SAVE_KEY)`，
   重新打开游戏页即从零开始。游戏页若已开着，需关掉重开（否则内存里的存档会被再写回）。
7. 「资源」页管理 `public/art/**`：`icons→art/icons`、`dice→art/dice`、`tiles→art/tiles`、
   `scenes→art/scenes`、`heroes→art/character`；支持拖拽 / 多选批量导入（png / webp / jpg / gif，
   单文件 ≤30 MB、单批 ≤200 MB，文件名清洗成小写 `[a-z0-9_-]` 并自动重名加 `-2`），
   可重命名（自动同步配置中对旧路径的引用）与删除（提示引用数与回退效果）。
   该写入能力依赖 Vite dev server 的 `/__assets/*` 中间件——请用「启动编辑器.bat」或 `npm run dev` 打开；
   构建后的静态 `dist/editor/` 只读，资源页会显示提示条。
   绑定位置：道具 / 敌人 / 心魔的图标列（`icon` 可填字形或 `art/` 图片）、资源页的骰面美术映射
   （`assets.diceFaces`，按语义类型 attack/defense/move/search/heal/crit/energy）、地图页选中格子的
   「地块样式」（`tile.art`）、全局页的「角色小人」`layout.board.heroArt` 与「背景底图」`layout.board.sceneArt`。

---

## 9. 不变量与踩过的坑

### 9.1 硬性不变量（编号便于对话中引用）

1. **零运行时依赖**、纯前端、无后端；`dist/` 直接静态托管。
2. 逻辑层不 import 表现层；`render.ts` 不 import `ui.ts`；`ui.ts` 不 import `main.ts`。
3. 状态只有 `G`；数值 / 内容 / 地图只在 `src/data/game.json`；规则描述只在 `spec.ts`；`config.ts` 只是装配视图。
4. 固定地图从起点全图可达（自由连通图，无层级 / 推进方向约束）；每圈至少一个撤离点；
   所有 `refId` / `lootRolls[].poolId` / `lootPools[].entries` / `rewards` 引用有效（由 `validateConfig()` 守住）。
5. `explored`（跨局）/ `observed`（跨局）严格分离；世界只画这两类，小地图只画 `explored`，不泄露未探索格的拓扑与撤离点位置。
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
| 外圈 / Boss 门走不到 | 随机墙切断了连线 | 地图固定化后由 `validateConfig()` 的 BFS 可达性守住（8.6）；无层级 / 出入边约束 |
| 幽灵越打越肉 | HP 随玩家 `maxHp` 等比放大 | `GhostDef.hpCap / attackCap` 硬上限（原 `min(24,…)` / `min(5,…)` 的防线保留为配置） |
| 前期连续战斗致死 | 敌人数值过高 | 配置里压低的敌人数值 + 战斗骰池常驻两枚徒手基础骰 + 胜利回血 |
| 编辑器「清除草稿」后改动还在 | `defaultConfig()` 直接返回随包 JSON 对象引用，编辑器 mutate 污染了默认对象 | `defaultConfig()` 每次返回深拷贝；`resetDraft()` 不再立刻 `touch()` 写回草稿 |
| 配置台「＋ 格子」新格压在旧格上 | 只按 `col+1 / 同 row` 放，未查空位 | 从目标列起找第一个空闲 `(col, row)`，最多向后找 5 列 |
| 撤离后保险库装备被复制 | 出发带入的物品又被结算一次 | `RunState.broughtUids` 在 `finishRun()` 里跳过 |
| 撤退后敌人反复卡死单线路 | 每次进入都强制再战 | `BoardTile.fled` + 绕开判定（Boss 除外） |
| 满包时搜集队列全卡住 | 一件大件放不下就 break | `collectReadyLoot()` 遍历全部 `loot` 条目，按 `count` 逐件发，放不下的件数 push 回 `remaining` 继续处理 |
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

#### 10.1.1 一键启动入口（Windows，日常预览首选）

仓库根目录三个文件：**`启动游戏.bat` / `启动编辑器.bat`（两个双击入口）** + `start-game.ps1`（共用逻辑）。
bat 只是包装：`chcp 65001` → `cd /d %~dp0` → `powershell -NoProfile -ExecutionPolicy Bypass -File start-game.ps1`（编辑器入口再带 `-Editor`）。**成功打开网页后 bat 直接结束，cmd 窗口自动关闭**；只有 `start-game.ps1` 返回非 0（启动失败 / 依赖缺失）时才 `if errorlevel 1` 停下来 `pause` 让用户看报错。真正逻辑全在 ps1，脚本输出刻意全 ASCII 以避开 Windows 中文编码坑。编辑器和游戏是**同一个 Vite dev server**（同端口、不同入口路径：游戏 `/`、编辑器 `/editor/index.html`），所以两个入口共用同一套探测/启动逻辑，只是最后打开的 URL 不同。

行为（**先探测、有则不新开**）：

1. 扫描 `5173–5180`，对每个端口发 `GET /`，用页面 ASCII 特征串 `btn-move`（`index.html` 的移动按钮 id）确认是本游戏服务，避免中文标题的编码误判；范围扫描是为了把历史上 Vite 端口顺延出去的旧实例（5174/5175/5176…）也认出来并复用。
2. 命中 → 打印 `[OK] ... Reusing it (no new server started)`，直接开浏览器到该端口，`exit 0`，**不新增进程**。
3. 未命中 → 校验依赖后启动 Vite，`--host 127.0.0.1 --port 5173 --strictPort`（**strictPort 锁死 5173，端口被占即报错退出，不再顺延**，从根源杜绝多实例），每 500ms 探测一次、最多 20s，就绪后开浏览器。
4. 依赖：Node 自动探测（**不写死任何开发机路径**）：① PATH 里的 `node`；② 当前用户 `%USERPROFILE%\.workbuddy\binaries\node\versions\` 下 `current` 文件指定的版本，找不到则按路径倒序取最新版本；③ `%LOCALAPPDATA%\Programs\nodejs`、`C:\Program Files\nodejs` 等常见位置。注意双击 bat 时继承的是系统/用户持久 PATH，不包含 WorkBuddy 会话注入的 PATH，所以必须靠 ② 兜底。Vite 入口 `node_modules/vite/bin/vite.js`。启动前会去掉环境变量中仅大小写不同的重复项（如同时存在 `HTTPS_PROXY` / `https_proxy` 时 `Start-Process` 会抛 `Item has already been added`，进程根本拉起、日志为空），并抑制 `Invoke-WebRequest` 的本地化进度条。启动日志写 `%TEMP%\gamejam-vite.log` / `.err`，失败时打印错误日志尾部。
5. `param([switch]$NoBrowser, [switch]$Editor)`：`-NoBrowser` 只做探测/启动、不弹浏览器，供脚本或验证调用；`-Editor` 打开编辑器入口 `/editor/index.html`（不带则开游戏页 `/`）。`启动编辑器.bat` 就是带 `-Editor` 的那一层包装。

> 提示语含义：`[OK] already running / Reusing` = 复用已有服务；`[INFO] Starting` = 正在启动；`[OK] Server ready` = 就绪；`[ERROR]` = 失败（附日志路径）。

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
- [ ] 心法闭环：初始 0 槽 → 升级「心法容量」→ 装配心法 → 进图（局内只读）→ 战斗日志出现「心法 · XXX 触发」与敌人掷骰行
- [ ] 掷骰动画：翻滚中正对留空、逐颗停稳淡入、定格只露一面、总点数正确、点击跳过不卡流程
- [ ] 界面：无顶栏；左下红柱 / 右下紫柱随数值变化；小地图在右上最上；底部横条可见；日志窗口开关（按钮 / `L` / ✕ / `Esc`）全通
- [ ] 条件按钮：离屏才出现「回到自身」、撤离点才出现「撤离」、局外不显示背包按钮
- [ ] 760×640 窄屏无溢出、无重叠
- [ ] 工程目录无临时脚本 / 截图残留（`.gitignore` 已列常见前缀）

### 10.5 配置台检查清单

- [ ] `/editor/index.html` 打开后画布有 32 个节点、连线上有门标记、没有节奏视图，右侧校验显示「通过」；选中格子能编辑内部名称与备注且不泄露到游戏页
- [ ] 顶部 / 左侧轴带每个行列间隙都有小 ＋，点击后坐标顺移、连线与门不变；空白处拖框可多选，拖选中格整组移动；把格子拖出最下面一行会自动追加行
- [ ] 点格子出属性面板；改 `kind` 后 `refId` 下拉跟着换；加 / 删搜集库引用、改概率 / 是否刷新 / 上限 / 最大道具数量、加 / 删门与材料消耗行、改门的通行提示、拖拽改列 / 行都生效
- [ ] 门上配了「通行提示」后，投移动骰选被挡方向（画布 / 方向键 / 数字键 / 托盘按钮）会弹出该文案；留空只给短提示；弹窗里可直接开门，开门后方向变为可移动
- [ ] 「道具库」页能配多组「道具 / 个数 / 权重」；道具页能改「搜集进度」；进图后每个格子的产出是重新预掷的，重新进图会变；`refresh=false` 的库刷出一次后跨局不再出现
- [ ] 选中单格右上角出现 ＋，点它再点目标格即双向连线（Esc / 点自身可取消）；点连线可选中高亮，按 Delete 后两端 links 与门一起消失
- [ ] 内容表（道具 / 骰子 / 颜色预设 / 心法 / 敌人 / 心魔 / 事件 / 词条 / 全局）可编辑，改动即时写 `localStorage` 草稿且状态变「未导出」
- [ ] 内容表页主区不整体滚动；横滚条与常驻自绘滑块固定在视口底部、任何滚动位置都能直接拖；表头吸顶、id 列冻结；Shift + 滚轮可横滑；增删行后横纵位置保留
- [ ] 骰子页每枚 6 面都能改图标 + 预设颜色；颜色预设新增后立刻出现在骰面下拉里；装备 / 敌人的 `diceIds` 可填多个 id
- [ ] 心法页条件树能切换 无条件 / 图标 / 颜色 / 与 / 或 / 非，能包组、加减子条件；效果公式能加项、切数值 / 图标数 / 颜色数与 ＋ − × ÷，下方实时显示公式文案
- [ ] Ctrl+F 激活顶栏搜索；模糊搜 id / 中文名，定义与引用结果全部列出；点结果切到对应页并高亮行 / 选中地图格子；Esc 关闭
- [ ] 中文 id 可写入草稿、不触发校验错误、可被搜索；只有 `.` 空格 `|` `>` 引号等字符会出「id 规范」提醒
- [ ] 「导出定稿」下载 `game.json`；带校验错误时拒绝导出；「清除草稿」能回到随包默认；「清除游戏存档」二次确认后删掉 `mistfall-save-v1` 且不影响草稿
- [ ] 「▶ 试玩」打开游戏页并读到草稿；**两次进图棋盘签名完全一致**（固定地图的核心断言）
- [ ] 草稿里制造一个错误引用，游戏页应回退到随包配置并在控制台告警，而不是崩溃

---

## 11. 已知简化（**不是 bug**，Jam 之后再做）

| 项 | 现状 | 后续方向 |
|---|---|---|
| 真实异步 PVP | **没有后端**。用配置化的「心魔」代替：`GhostDef` 的强度匹配系数 + 硬上限 + 固定构筑，玩家仍需针对它做决策 | 快照上传 / 匹配换成 Supabase 或 Cloudflare Workers |
| `道具.xlsx` | 仓库里有这个文件，**未接入**，只是原始策划资料（内容已迁入 `game.json: items`） | 需要时作为配置台导入的数据源 |
| 配置台 | 纯前端独立页，草稿存 `localStorage`，导出靠下载 / File System Access | 若要做多人协作配置，再考虑后端 |
| 美术 / 音效 | 地块、玩家立绘、场景底图已是 `public/art/` 图片美术；道具 / 敌人 / 心魔图标支持字形或 `art/` 图片，骰面支持按语义类型映射美术图（未配时退回 emoji / 字形）；无音效；原始素材在 `美术资源/`（未入库依赖） | 美术资源统一在编辑器「资源」页导入管理；角色仍只有一张基础立绘，装备分层仅程序角色有 |
| 移动端 | 只在 `@media (max-width: 760px)` 保证不溢出 / 不重叠，**未专门适配触屏** | 真机适配、指针事件与手势 |
| 平衡 | 数值集中在 `game.json`，只做了一轮手感下调 | 按固定关卡逐层编排 + 实机多局调参（节奏视图已移除） |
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
| `0.8.0-doors-fog` | 移除配置台节奏视图；新增门 / 暗门（消耗指定材料开启、未开启阻断连接、暗门按宿主格探索状态显现）；可见性改为「跨局已探索 + 本局已观察（相连 + 十字一格）」；小地图只画已探索格；存档 v5 | 「把节奏视图去掉，在地图里加门的概念；小地图只展示已探索过的地块，场景还要展示观察过的地块」 |
| `0.8.1-tile-notes` | 编辑器地图画布吃满主区 + 缩放 / 平移相机；格子可填内部名称与多行备注（画布显示名称、✎ 角标、悬停看备注），均不装配到 `BoardTile` | 「场景占的位置太小，让场景铺满界面」；「格子要能加备注、能编辑名称，名称不显示给玩家」 |
| `0.8.2-grid-insert` | 地图页可按位置插入空行 / 空列，行 / 列及之后的格子坐标整体顺移 1，同步扩张 `rowCount` / `cols` / `gateCols` 与画布网格 | 「按照行/列插入行/列的功能」（四个坐标变换示例） |
| `0.8.3-grid-marquee` | 插入改到轴带行列间隙的小 ＋；左键拖框多选 + 整组拖动；拖出最下车道自动追加车道；平移改 Alt / 空格 / 中键；缩放条移到右下 | 「改成在标的这个地方每个行列中间放小加号，还要框选多选统一拖动，拖到最靠下车道下面新建车道」 |
| `0.8.4-link-picker` | 移除「连线模式」按钮；选中单格右上角 ＋ → 点目标格连线；连线整组可点选，Delete 删除（连带清门）；连线属性面板与状态提示 | 「点击选中一个格子后右上角出现加号，点一下再点另一个格子就连起来；连线可以被选中，选中后按 delete 删除」 |
| `0.9.0-dice-technique-search` | 骰子库 / 颜色预设 / 心法三张新表（编辑器独立页）；装备与敌人可引用多枚骰子，敌我双方掷骰战斗；心法条件树（与或非）+ 加减乘除公式效果；心法槽初始 0、靠局外养成逐级解锁；存档 v6；顶栏全局搜索 Ctrl+F 模糊定位 id | 「加骰子编辑器和心法，一个装备可能提供多个骰子…颜色预设被心法引用…怪物也拥有骰子…全局搜索，id 是不是只能英文数字」 |
| `0.9.1-table-hscroll` | 内容表页主区改 flex、表格自己双向滚动：横滚条常驻视口底部；表头吸顶、id 列冻结；新增常驻自绘横滚条（双向同步 + ResizeObserver）；Shift+滚轮横滑；表格重绘保留横纵滚动位置 | 「道具界面如果想要横向滑动，必须要把界面拉到最下面才有滑动条，优化一下」 |
| `0.10.0-loot-pools` | 掉落重构为「道具库 + 格子搜集配置」：库内多组 道具/个数/权重；格子按顺序配 库/概率/是否刷新/上限 与最大道具数量；进图时一次性预掷本局产出，达上限停止后续库；`refresh=false` 的库刷出过即跨局永久耗尽（存档 v7 + `exhaustedLoot`）；搜集进度改配在道具上 `ItemDef.searchNeed`；旧草稿自动迁移 | 「道具掉落需要按照道具库来配置…搜集所需进度配置在道具上，而不是在格子上」 |
| `0.11.0-door-message` | 门配置新增 `message` 多行通行提示；被门挡住的方向在画布 / 托盘 / 方向键 / 数字键上都可选，选中弹出配置文案 + 开启消耗，材料够可直接在弹窗开门；`blockedOptions()` 只列看得见的门，暗门未显现不泄露；留空则只给短提示 | 「当玩家尝试通过一扇门时，需要给玩家弹出提示信息，这个信息配置在门的配置上」 |
| `0.12.0-grid-no-layers` | 移除地图的「层级 / 推进方向」概念：字段 `layer→col`（列）、`lane→row`（行），布局 `layers/laneCount/layerGap/laneGap/gateLayers→cols/rowCount/colGap/rowGap/gateCols`；删除 validate 里「每层上下出入边 / 层号连续 / Boss 门单层单节点」约束，改为校验同格不叠放；起点可在任意位置，连线双向可走回头路；`normalizeConfig()` 迁移旧字段，旧草稿无损升级 | 「地图编辑器很严格地定义了层级，一个地块必须要从上一层级的地块过来，起点必须要位于层级0，但地图不是单向的、可以走回头路，不应该有层级的概念，只应该有位置，哪一行哪一列」 |

| `0.12.1-no-one-way` | 澄清「没有单向路口」的语义：连线一律双向可走、可回头，走进只有一个相邻格的端点也能原路返回——上一版 `pocket` 注释 / 编辑器标签里的「侧枝死路」会把人误导成单向路，改为「支线端点（运行时不读的纯编辑器标记）」；`spec.ts` 里残留的「按层推进 / 侧枝是死路」旧句同步纠正。唯一带方向性感知的是暗门：宿主区未探索时另一侧看不到连线也无法通过——代码本就如此，本次只纠正措辞，不改行为 | 「游戏中是不存在单向路口的，除非是另一侧未打开的暗门，那么确实是从这一侧看不到路也无法通过的」 |
| `0.13.0-doors-persist` | 门开启状态改为**跨局永久保留**：存档 v8 新增 `SaveData.openedDoors`（地图 id → 门稳定 key `host>to`）；`state.ts: openedDoorKeys()/markDoorOpened()` 仿已探索格做读写落盘；`openDoor()` 开门即存，`instantiateBoard()` 装配时恢复 `opened`，旧存档无字段回空对象。开门日志 / toast 明示「永久开启」 | 「我希望我们的门是被打开过以后，就永久开启了，回到基地下一次出来探索时，这个门也是开的，我们现在是这样的吗」 |
| `0.14.0-search-door` | 新增**搜集型暗门**（`DoorDef.discoverBySearch`，仅 secret）：宿主格探索过也不显现，必须把本格道具搜完、再多搜一次才搜出暗门（搜暗门单耗一次搜集骰 + 灵力，没有道具的格子也能搜）；未发现前连线/方向/托盘全隐藏；发现状态跨局永久（存档 v9 `SaveData.discoveredDoors` + `markDoorDiscovered`）；发现后通行仍需材料开门。`ui.canSearch` 放宽、搜空后给「再搜一次」提示；校验限制仅 secret 可用；默认 t21→t31 作示例 | 「部分暗门需要开启条件，需要通过搜集才能发现暗门，未搜集到暗门时通路不显示，暗门一定是这个地区最后一个可以被搜集出来的东西，一定是搜集完道具才会搜集出暗门」 |
| `0.15.0-search-door-progress` | 搜集型暗门改为**需要搜集进度**：`DoorDef.searchNeed`（缺省 8）是发现门槛，`BoardDoor.discoverProgress` 是本局累计（不进存档、每局归零），只有本格道具清空后的搜集才计入，道具阶段进度不赠送；达标才 `markDoorDiscovered` 落盘永久显现，未达标给「暗门进度 X/Y」反馈；UI 格子面板显示紫色暗门进度条。编辑器在开启「靠搜集发现」时显示进度输入，校验要求 ≥1；默认 t21→t31 示例配 8 | 「暗门需要搜集进度」 |
| `0.16.0-clear-save` | 配置台顶栏新增红色「清除游戏存档」：清的是玩家进度 key `mistfall-save-v1`（探索 / 背包 / 开门 / 心法养成），与配置草稿 `soushenbang-config-draft-v1` 互不影响；二次确认后 `localStorage.removeItem(SAVE_KEY)`，重新打开游戏页从零开始。存档 key 抽到 `data/keys.ts` 供游戏与编辑器共用，避免编辑器加载游戏运行时模块 | 「在编辑器给我加一个功能，清除当前游戏进度存档」 |
| `0.16.1-one-click-launch` | 新增 Windows 一键启动入口：`启动游戏.bat`（双击）+ `start-game.ps1`（逻辑）。先扫 5173–5180 用 ASCII 特征 `btn-move` 认出本游戏服务，命中就复用、不新开进程；未命中才启动 Vite 并加 `--strictPort` 锁死 5173，杜绝端口顺延多实例。Node 用本机内置路径（PATH 无 node/npm），失败日志写 `%TEMP%`。纯开发体验工具，**不改 `spec.ts` / `GAME_SPEC` / 游戏行为** | 「做一个能一键启动游戏的入口，启动之前先检查服务有没有运行，有就不新开、没有才新开」 |
| `0.16.2-editor-launch` | 新增编辑器双击入口 `启动编辑器.bat`；`start-game.ps1` 加 `-Editor` 开关复用同一套探测/启动逻辑（编辑器与游戏同属一个 Vite server，仅入口路径不同：游戏 `/`、编辑器 `/editor/index.html`），有服务则复用、无服务才启动并打开编辑器页。纯开发体验工具，不影响游戏与规格 | 「再做一个编辑器的启动器」 |
| `0.16.2-portable-node` | 修复一键启动脚本在别的电脑上报错 `Node executable not found: C:\Users\huyw\...`：去掉写死的开发机 Node 路径，改为动态探测——PATH → 当前用户 `%USERPROFILE%\.workbuddy\binaries\node\versions\`（先读 `current` 版本，再按路径倒序）→ `%LOCALAPPDATA%\Programs\nodejs` / `C:\Program Files\nodejs`；找不到时给安装提示。根因：双击 bat 继承的持久 PATH 没有 node/npm | 「帮我查查这个报错，这个开启工具是在另一台电脑上开发的，如果是因为环境不同导致的原因，解决一下这个问题」 |
| `0.16.3-env-proxy-dedup` | 继续修复同一台机器上的第二个环境差异：`HTTPS_PROXY` 与 `https_proxy` 同时存在时，`Start-Process` 复制环境到大小写不敏感字典会抛 `Item has already been added`，Node 进程未拉起且日志为空。启动前去重（保留大写变量），并加 `try/catch` 打印启动失败原因；同时 `$ProgressPreference='SilentlyContinue'` 去掉中文进度条 | 「帮我查查这个报错，这个开启工具是在另一台电脑上开发的，如果是因为环境不同导致的原因，解决一下这个问题」 |
| `0.17.0-iso-art` | **等距视角 + 美术接入**：viewport 改为 2:1 等距投影（`projX/projY`、反解 `screenToWorld`、按 `col+row` 深度排序）；10 张地块 PNG 抠底导出到 `public/art/tiles/`（锚点 0.5,0.55），玩家立绘导出到 `public/art/character/player.png`；`MapTileDef.art` / `BoardTile.art` / `layout.board.heroArt` + 校验正则；渲染：地块图像 / 雾菱形 / 标签与移动箭头按屏幕坐标重排、纸娃娃优先用立绘（无图退回程序绘制）。逻辑世界坐标、玩法与存档不变 | 「地块美术资源放好了，看一下视图，对应修改游戏中的视角；人物资源也导入进去」 |
| `0.17.1-tile-spacing-links` | 地块不再贴靠：等距步长 `ISO_X = ART_W × 0.72`（`screenToWorld` 反解同步）；连线改画在地块美术之上、从台面菱形边缘连到边缘并带端点圆点（颜色 / 门态不变）；导出统一台面宽度为图片宽 88%、台面中心锚点 (0.5,0.55)，消除各地块高低 / 大小不一；`PLATE_HALF_W = ART_W × 0.88 / 2` | 「地块高度不一致、靠在一起；需要通过连线让玩家知道能通向哪里」 |
| `0.17.2-scene-sky` | `美术资源/gpt生成素材/sky.webp` 复制为 `public/art/sky.webp` 作场景底图；新增 `layout.board.sceneArt`（校验允许 png / webp）；`drawBackdrop()` 按 cover 居中铺满底图并叠压暗（rgba(4,8,12,.58)）+ 径向暗角，保持地块与文字对比度，未配图退回纯色暗底 | 「把 sky.webp 作为场景底图」 |
| `0.17.3-launcher-autoclose` | `启动游戏.bat` / `启动编辑器.bat` 去掉无条件 `pause`：成功打开网页后批处理直接结束、cmd 窗口自动关闭；只在 `start-game.ps1` 返回非 0 时由 `if errorlevel 1` 进入暂停并提示错误。纯开发体验工具，不改游戏行为 | 「启动器在网页打开之后让 cmd 窗口自动关闭」 |
| `0.18.0-asset-library` | **编辑器资源管理**：新增「资源」页（`src/editor/assets.ts`）与 Vite dev 中间件 `/__assets/list·upload·rename·delete`（写 `public/art/{icons,dice,tiles,scenes,character}`，批量导入 / 重命名同步引用 / 删除提示引用）；`GameConfig.assets.diceFaces` 按语义类型映射骰面图，`icon` 支持 `art/` 路径（`ui.ts: iconHtml / symbolHtml / diceSVG` 渲染图片，静态骰与 3D 骰面同步换图）；地图页加「地块样式」、全局页加「角色小人 / 背景底图」下拉；道具 / 敌人 / 心魔图标列改资源选择器；`validate.ts` 统一 `ART_PATH_RE` 校验 | 「在编辑器里面加一个资源管理功能，可以从本地批量导入美术资源，在美术资源库里进行管理，道具的图标、骰子的骰面、地块的样式、背景的底图、角色小人，这些美术资源都需要管理」 |
| `0.18.1-click-move-links` | **移动交互简化 + 连线状态色**：去掉投移动骰后的底部结果托盘（`renderDice()` 对 move 直接隐藏，搜索骰托盘保留），改为直接点相连地块移动；`drawLinks()` 默认连线改灰色，投出移动力后（`pendingMp>0`）与当前格相连的可走连线变蓝并叠加缓慢流动的渐变流光（白色核心最亮、向两侧逐渐减弱回深蓝，约 3.9 秒一轮，从当前格流向目标格；明暗只由位置决定、不再随时间呼吸），移动结束恢复灰色；删除可走方向的箭头 / 数字圆标（`drawMoveArrows()` → `drawBlockedArrows()` 仅保留未开启门的虚线箭头提示） | 「投掷移动骰后把这个弹窗去掉，改成直接点击地块移动，地块之间的连线默认为灰色，投掷移动骰后，与当前地块相连的连线变为蓝色且有流动和呼吸效果，指示这是当前可以移动的方向」；后续微调「流动效果太硬，两个颜色做成渐变过渡、流动速度慢一些」 |
| `0.18.2-observed-persist` | **已观察跨局持久化**：存档 v10 新增 `SaveData.observedTiles`（地图 id → 配置态格子 id）；`observeAround()` 把本格 / 相连 / 十字一格的 `observed` 地块经 `state.ts: markObserved()` 落盘，`instantiateBoard()` 按 `observedIds()` 恢复 `observed`；已观察但未探索的格子下局仍只显示「? 未知」 | 「已经观察到，但是未探索过的地块也要记录下来」 |
| `0.19.0-bag-equipment` | **背包尺寸规则 + 五槽装备栏拖拽**：`EquipSlot` 改为 `weapon/armor/shoes/trinket/backpack`，`RunState.equipped` 直接存 `ItemInstance`（装备后不占背包格）；默认背包 3×3（`layout.bag`），`ItemDef.bagCols/bagRows` 让背包道具装备后替换尺寸（储物戒 5×5、新增粗布行囊 4×3 / 雾纹行囊 4×4），卸下恢复 3×3 且超出边界的道具经 `dropOverflowToFeet()` 丢在原地；去掉进图自动穿戴，改为装备栏拖拽穿戴（`ui.ts` pointer 拖拽 + `main.ts: onDropItem()`），拖出背包 / 点 ✕ 丢在当前脚下 `loot` 中；头部槽位与相关道具改为鞋子，校验 / 编辑器 / load 归一化同步 | 「背包规则调整，角色默认背包大小为3*3，角色可以装备道具来获得新的背包大小……背包上方加入一个装备栏，玩家最多装备一个武器，一个衣服，一个鞋子，一个饰品，和一个背包道具，道具拖入装备栏后才生效，拖入装备栏后不占用背包格子，如果把道具拖出背包，则把道具丢在原地」 |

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
