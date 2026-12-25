# 搜神榜·桃源记 — 开发文档（AI 接手指南）

> **给下一位 AI 的第一句话**：读完本文件即可开始修改本工程。不要凭记忆推测设计，不要"顺手优化"下面的机制——
> 很多看起来很怪的写法，都是被玩家体验反复推翻后定下来的，第 7 节逐条写了原因。

- 工程路径：`C:\project\gamejam`（从 `https://github.com/shiro1212121/gamejam` 克隆）
- 桃源小筑接入[三章主线](设计文档/主线任务大纲.md)、[任务奖励与精英钥匙](reports/taoyuan/行囊与精英钥匙.md)。当前存档 v19，支持 v13～v18 自动档和床边手动档。家园与开灶的历史方案见[设计决策](局外养成设计决策记录.md)。
- [分阶宝箱与整组重骰实测](reports/taoyuan/宝箱分阶与整组重骰/实测.md)记录逐件品质、同箱上限和沿途搜集后的胜率。[巡逻、行囊与区域练度实测](reports/taoyuan/巡逻与区域练度/实测.md)保留地图和固定配装依据。`node tools/check-patrols.mjs 2000` 检查成品地图，`node tools/simulate-region-balance.mjs 2400` 对照八派练度，`node tools/simulate-encounter-gear.mjs 1000` 复跑分段出发和沿途整备。三个命令都可以再传一个输出目录。
- 当前斗法参数见 `src/data/game.json`，敌人专属机制见 `src/enemyRules.ts`。[装备升阶与叠甲实测](reports/taoyuan/装备升阶与叠甲/实测.md)包含升阶对照、练功桩及分段遭遇。用 `node tools/check-gear-growth.mjs` 核验技能成长与骰面，`node tools/check-gold-balance.mjs growth 1600` 比较单件升阶，`node tools/simulate-encounter-gear.mjs 1200` 从空装新档按进度测试。
- 首版斗法、器灵、搜集与练功桩彩蛋的[数值与验证记录](reports/taoyuan/斗法与器灵-首版/数值与验证.md)和[八流派试算册](reports/taoyuan/斗法与器灵-首版/八流派试算册.html)保留供历史对照。
- Vite 开发环境的[试武场](tools/duel-play.html)支持直接试打选定的装备、器灵和关主。子页面使用内存存档，默认读随包配置，勾选后可单独读同源配置台草稿。批量对照用 `node tools/balance-schools.mjs 2048`，加 `--swaps` 比较单件穿戴、献祭和散件。
- 最后核对于 2026-12-24。桃源阶段实施、测试和参数选择见 [报告目录](reports/taoyuan/README.md)。历史版本说明仅供追溯。
- 本文中的行号仅作**定位参考**，版本演进后会漂移；**以函数名 / 选择器名为准**。

---

## 0. 怎么读这份文档（元指令）

### 0.1 四份"事实来源"，不要互相复制

| 文件 | 唯一职责 | 禁止做什么 |
|---|---|---|
| **`DEV_GUIDE.md`（本文）** | 工程思路、架构、维护方式、验证闭环 | 不要在这里写具体数值或完整玩法规则 |
| `src/ui.ts` 和 `src/ui/` | 入口、操作文案、交互反馈 | 提示应与实际行为和当前配置一致 |
| **`src/data/game.json`** | **全部**可调数值、内容表、路网与随机组（随包发布） | 不要手写流程逻辑；不要手改 `dist/` 里的副本 |
| **`src/config.ts`** | 把配置装配成各模块在用的常量名 + 无法 JSON 化的派生函数 | 不要在这里写死数值或内容；不要写流程逻辑 |

数值、内容和地图在 `game.json` 修改，面板文案在对应的 `src/ui/` 模块维护。
`src/data/load.ts` 负责加载与本地草稿覆盖，`src/data/validate.ts` 是唯一的不变量校验实现。

### 0.2 每次开工的标准动作

1. 阅读本指南，从 `src/entry.ts` 的 `start()` 跟到 `src/main.ts` 的 `boot()`，核查实际入口和本次需求。
2. 明确这次要改的是**配置 / 机制 / 表现 / 流程**中的哪一类，再按第 8 节找到唯一该改的文件。
   只改数值 / 内容 / 地图 → 用配置台（第 8.11 节），不要动源码。
3. 动手前先读那个文件的**当前内容**（不要引用上一次对话的记忆）。
4. 改完跑第 10 节的验证闭环，按第 13 节同步文档。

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

> **命名约定（2026-12-24）**　游戏全名为「搜神榜·桃源记」，主标题「搜神榜」，副标题「桃源记」。标语沿用「搜神夺宝，一掷上榜」。
> 游戏首页、分享标题、配置导出和试玩物料使用全名。地图「桃源 · 三关行记」和战斗动作「斗法」保留原意。
> 主标题由搜打撤的「搜」、神仙题材的「神」和异步 PVP 的「榜」组成。神仙主题转译为修士渡劫
> （灵力＝修为、Boss 门＝劫关、撤离＝飞升）。「雾撤 / MISTFALL」「一骰登仙」都是历史名。
> 旧名 `MISTFALL` / `雾撤` 仍出现在两处**故意不改**的内部标识：
> `localStorage` 键 `mistfall-save-v1`（改了玩家存档会丢）和 `window.__MISTFALL__*` 调试句柄
> （第 10 节的验证脚本依赖它）。**这不是漏改，不要为了"统一命名"动它们。**

---

## 2. 技术选型与理由（不要随便换）

| 选型 | 为什么 | 换成别的代价 |
|---|---|---|
| Vite + TypeScript（无框架） | 网页提交、无程序、AI 全实现；`tsc` 能挡住大部分低级错误 | 上 React/Vue 会引入运行时依赖与构建复杂度，对 Canvas 游戏没有收益 |
| Canvas 2D | 地图、人物纸片、斗法台、相机与选路 | `src/render.ts` 和 `src/render/` |
| DOM + CSS | 气血灵力、选项、背包、回合读数和投骰 | `src/ui.ts`、`src/ui/`、`src/styles/` |
| **CSS 3D** 做掷骰动画 | 参考工程 `yangyihai/Loader_104`，`transform-style: preserve-3d` 即真实立方体，零依赖 | 上 WebGL / Three.js 对 Jam 是过度工程 |
| `localStorage` 存档 / 配置草稿 | 无后端，编辑器改完能立刻刷新游戏页试玩 | 见第 11 节，真实异步 PVP 后端是 Jam 之后的事 |
| **JSON 配置 + 原生 DOM 编辑器** | 「所有内容可配置、可视化」但不加运行时依赖；配置台是第二个 Vite 入口 | 上任何 UI 框架都会破坏零依赖约束 |

**表现层分界线（务必遵守）**：
棋盘按列行投影，命中测试也使用同一组函数。斗法沿用同一套贴图。弹窗、气血、灵力和读数由 DOM 排版。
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
  HOME["ui/title.ts + ui/opening.ts + ui/room.ts + ui/camp.ts<br/>标题 / 开场 / 房间 / 家具面板"] --> U["ui.ts<br/>DOM 弹窗 / HUD / 掷骰动画"]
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
3. **`ui.ts` 不 import `main.ts`**。`boot()` 用 `UI.initUI(actions)` 注入玩法回调。
   `ui.ts` 的 `onClick` 分派 `data-act`，就地处理面板切换、重播和床边存读档。
4. **状态只有一个 `G`**（`state.ts` 导出的 `{ save, run }`）。`data/load.ts` 的 `CONFIG` 是**只读配置**，
   不是第二份游戏状态；编辑器里 mutate 的是编辑器自己的 `state.config`，只在导出定稿时落盘。
   任何模块直接读写 `G`，**不要缓存 `G.run` 的字段到模块级变量**（`main.ts` 里 `combat` / `currentEvent` /
   `fleeCheck` 是仅有的例外，它们是"当前弹窗的临时会话态"，不进存档）。
5. **配置层与表现层分开。** 路网、门、落点、撤离点和关主固定。出发时按配置重排遭遇、抽选对手，奇遇到达时选篇，搜集结算和战胜后才抽物品。流派偏向、前置、保底与重访只筛选已配置的候选。

渲染有两条通道，别混淆：
- **交互后**：`UI.refresh()` → `renderHUD / renderDice / renderTileCard / showBag / renderAll()`。
- `startRenderLoop()` 跟踪移动、贴图加载与镜头刷新。战斗由 `src/ui/battle.ts` 持有独立播放时钟，离开或跳过时取消。

---

## 4. 文件地图

| 文件 | 行数 | 职责 | 关键导出 / 定位锚点 |
|---|---:|---|---|
| `index.html` | 88 | 游戏页静态骨架、所有容器 ID、按钮 `data-act` | `#world` `#minimap` `#right-rail` `#tile-bar` `#vital-*` `#roll-layer` `#modal-root` |
| `editor/index.html` | 44 | 配置台独立入口骨架（顶栏含全局搜索框） | `#ed-topbar` `#ed-search` `#ed-nav` `#ed-main` `#ed-side` |
| **`src/data/game.json`** | 配置表 | **唯一**数值 / 内容表 / 路网与随机组事实来源 | `balance` `layout` `rings` `dice` `diceColors` `diceDefs` `items` `techniques` `styles` `enemies` `ghosts` `events` `maps` `lootPools` |
| `src/data/types.ts` | 137 | 配置态类型 | `GameConfig` `MapDef` `MapTileDef` `GhostDef` `UpgradeDefData` |
| `src/data/load.ts` | 190 | 加载 / 旧草稿结构归一化 / 导入导出（旧槽位 `head` → `shoes`） | `CONFIG` `CONFIG_SOURCE` `defaultConfig()` `parseConfig()` `readDraft()` `saveDraft()` `exportConfig()` `activeMap()` |
| `src/data/validate.ts` | 335 | 唯一的不变量校验实现（编辑器与运行时共用），含 `art/` 路径、`assets.diceFaces`、槽位与背包道具 `bagCols/bagRows` 校验 | `validateConfig()` `ConfigIssue` `ART_PATH_RE` |
| `vite.config.ts` | 210 | Vite 构建 + dev server 中间件 `/__assets/list·upload·rename·delete`（批量导入写 `public/art/**`，`watch.ignored` 屏蔽 art 热重载） | `assetApiPlugin()` |
| `src/editor/*.ts` | 3011 | 可视化配置台（外壳 / 状态 / 字段 / 表格 / 地图 / 全局 / 资源库 / 搜索 / CSS） | `store.ts` `schema.ts` `fields.ts` `tables.ts` `mapview.ts` `global.ts` `assets.ts` `search.ts` `main.ts` `editor.css` |
| `src/types.ts` | 366 | **全部**运行时类型定义，无逻辑 | `BoardTile` `BoardLootItem` `LootPoolDef/Entry` `TileLootRoll` `RunState` `SaveData` `DiceDef/DiceFace` `DiceColorDef` `TechniqueDef/Condition/FormulaTerm` `CombatState` |
| `src/config.ts` | 139 | 把 `game.json` 装配成常量名 + 派生函数 | `CONFIG` `ITEMS` `LOOT_POOLS/LOOT_POOL_MAP` `DICE_DEFS/DICE_MAP` `DICE_COLORS` `TECHNIQUES` `BASE` `BOARD` `BARE_DICE` `UPGRADE_DEFS` `SLOT_LABEL` `EQUIP_SLOTS` `diceByIds()` |
| `src/discovery.ts` | 怪物招式 | 实际地块圈层与敌人招式绑定，胜后不向玩家发放心法 | `enemyPractice()` |
| `src/technique.ts` | 125 | **怪物招式求值**（编辑器预览 + 战斗结算共用） | `rollContext()` `checkCondition()` `evalFormula()` `resolveTechniques()` `conditionLabel()` `formulaLabel()` |
| `src/packing.ts` | 逻辑 | 按顺序试排矩形，行前试排与局内整理共用 | `planBag`、`state.ts` 中 `departurePlan` 和 `floorPlan` |
| `src/loot.ts` | 逻辑 | 地区候选、开箱、定向掉落与战斗替代 | `makeChest`、`chestEntries`、`openTileChest`、`victoryDrops` |
| `src/chestRoll.ts`、`src/data/chestRules.ts` | 逻辑 | 头冠、器灵和基础骰，翻找与品质判定 | `SearchRoll`、`ChestRoll`、`registerChestQualities` |
| `src/progression.ts`、`src/food.ts`、`src/ui/meals.ts` | 修行与备餐 | 逐级核价、按阶扣料、制作和食用 | `upgradeQuote()`、`payUpgrade()`、`cookFood()`、`packFood()`、`eatFood()` |
| `src/stacks.ts`、`src/packing.ts` | 背包 | 同款合堆、实物清点、网格排布 | `stackIds()`、`groupStackEntries()`、`planBag()` |
| `src/signature.ts` | 逻辑 | 守卫与关主预告、强招回合与整组换骰 | `signatureTurn`、`foePool`、`signatureRange` |
| `src/progression.ts`、`src/schools.ts`、`src/duelResolution.ts` | 逻辑 | 修行、回合准备、逐击和状态结算 | `upgradeQuote`、`opening`、`assess`、`receive` |
| `src/data/gearDice.ts`、`src/data/duelFields.ts`、`src/editor/duel.ts` | 配置 | 编译装备骰、校验、斗法与器灵编辑 | `compileDice`、`equipDice`、`checkDuel` |
| `src/spirits.ts`、`src/dummy.ts` | 家园 | 金装献祭、器灵装配、练功桩挑战与红装 | `offerPlan`、`spiritDie`、`startChallenge`、`awardChallenge` |
| `src/landmarks.ts`、`src/encounters.ts`、`src/ui/journal.ts` | 分模块 | 地标、事件条件、见闻与流派页 | `encounterAt`、`checkChance`、`journalContent` |
| `src/defense.ts`、`src/ui/defense.ts` | 分模块 | 本场防御合计与逐轮记录，实际攻击才能算全挡，降神另记耗星 | `guardTotals`、`defenseDetail` |
| `src/data/checkContent.ts` | 校验 | 流派、事件、区域、道具来源与材料 | 由 `validateConfig` 调用 |
| `src/data/story.ts`、`src/editor/story.ts` | 主线配置 | 任务与场景编号、地图校验、原版旧图迁移、配置台主线页 | `checkStory()`、`migrateStoryMap()`、`renderStoryEditor()` |
| `src/story.ts`、`src/storyGoal.ts` | 剧情与引导 | 记录玩家行动、核对交付、安排演出、计算目标和路标 | `storySignal()`、`finishStory()`、`fieldTask()`、`guidedStep()` |
| `src/ui/fieldGuide.ts`、`src/styles/fieldGuide.css` | 新手引导 | 首次移动、搜集、斗法、获得装备，各自随档记忆 | `scheduleGuide()`、`battleGuide()` |
| `src/ui/story.ts`、`src/art/story.ts`、`src/render/story.ts` | 任务表现 | 房间、书桌、地图、结算、插画和短演出 | `missionDesk()`、`storySheet()`、`drawStoryMap()` |
| `src/ui/title.ts`、`src/art/title.ts`、`public/art/title/` | 标题 | 朱门、角色、菜单、读档和主线彩蛋 | `showTitle()`、`coverGirl()`、`bedContent(true)` |
| `src/ui/opening.ts`、`public/art/opening/intro.mp4`、`src/render/arrival.ts` | 开场 | 播放、控制按钮、首次飞入地图 | `UI.startStory()`、`playOpening()`、`launchIntoMap()` |
| `src/ui/room.ts`、`src/ui/camp.ts` | 房间 | 五处常驻入口和两处修行解锁入口、出发与养成面板 | `roomContent()`、`campPage()`、`baseContent()` |
| `src/ui/practice.ts`、`src/ui/practiceTree.ts` | 小筑练功桩 | 木牌、分支、逐重预览、扣款反馈与横竖屏切换 | `practiceContent()`、`bindPractice()`、`readCourses()` |
| `src/art/strawman.ts`、`src/art/practice.ts` | 修行美术 | 家园和修行共用八件桩饰，圆窗、木牌与绳结单独绘制 | `strawman()`、`ornaments`、`complete()` |
| `src/ui/bed.ts`、`src/ui/desk.ts`、`src/ui/wardrobe.ts` | 家具 | 存读档、任务与见闻、储物箱和随身背包 | `bedAction()`、`deskContent()`、`wardrobe()` |
| `src/state.ts` | 524 | 存档、`G`、派生属性、网格背包 / 装备栏算法（动态背包尺寸、拖出丢原地） | `G` `loadSave()` `saveGame()` `startingHp()` `manaSaveChance()` `activeTechniques()` `techniqueSlots()` `bagCols/bagRows()` `placeInBag()` `equipFromBag()` `unequipSlot()` `dropFromBag()` `dropOverflowToFeet()` |
| `src/board.ts` | 383 | 棋盘装配、移动判定、骰池与投掷 | `instantiateBoard()` `curTile()` `observeAround()` `moveOptions()` `blockedOptions()` `equippedDice()` `dicePool()` `combatDicePool()` `rollIconDice()` |
| `src/expedition.ts`、`src/data/routes.ts` | 逻辑 | 出发时分配本趟内容、检查无门通路与相邻遭遇 | `dealContents()`、`shuffleGroups()`、`openRoads()` |
| `src/combat.ts` | 235 | 战斗状态构造、双方投骰、自选重投与回合结算 | `startCombat()` `prepareCombatRoll()` `rerollCombat()` `previewCombatRoll()` `rollTurn()` |
| `src/ui/combatRoll.ts` | — | 左右攻守栏、骰子飞行和选骰 | `combatRollPanel()` `combatExchange()` `dealMotion()` `combatSelection()` |
| `src/render/clash.ts`、`src/render/impact.ts` | — | 用同一组接触时刻驱动攻守计数、护盾、血条、纸偶、镜头和打击音效 | `clashAt()` `clashDuration()` `reaction()` |
| `src/render.ts` 和 `src/render/` | 分模块 | 世界地图、角色、相机、小地图、战场 | `projection`、`actor`、`map`、`minimap`、`battle` |
| `src/art/` | 映射 | 路径解析、图集锚点、图片缓存 | `refs`、`resolve`、`images`、`cast`、`taoyuan.json` |
| `tools/import-taoyuan.mjs` | 开发工具 | 从交接目录核对并导入分件 | 运行时只读取 `public/art` |
| `public/art/*/taoyuan/` | 32 张 | 交接原件，含双空景与纸偶 | 全局页 `assets.overrides` |
| `public/art/character/taoyuan-extra/` | 5 张 | 追加的四动作图集 | `assets.portraits` |
| `src/ui.ts` 和 `src/ui/` | 分模块 | 事件委托、弹窗、房间、骰子、HUD、行囊、战斗 | `UIActions`、`refresh`、`presentBattle` |
| `src/presentation/` | 分模块 | 一次性播放和合成音效 | `playback`、`audio` |
| `src/style.css` | 入口 | 分组件引用样式 | 见下表 |
| `src/main.ts` | 904 | 流程编排、输入、结算、`UIActions` 实现（装备拖拽落点）、调试句柄 | `doMoveRoll()` `stepTo()` `onEnter()` `onDropItem()` `finishRun()` `actions` `boot()` |

### 4.1 样式与美术

| 位置 | 对应界面 |
|---|---|
| `styles/theme.css` | 文字、墨线、纸签、弹窗和轻提示 |
| `styles/map.css` | 气血、灵力、右上小地图、移动力显示框、搜集与移动主按钮、行动切换、拾回与撤离 |
| `styles/atlas.css` | 行路图弹窗、缩放按钮、地图图例与窄屏排版 |
| `styles/title.css` | 标题页三套构图、门扇、纸偶、风吹花瓣与推镜 |
| `styles/panels.css` | 开场、局外面板、物品详情、拖影、奇遇、门、结算 |
| `ui/inventory.ts` 与 `styles/inventory.css` | 行囊、仓库、脚下物品、钥匙库的共用网格、装备槽与布局 |
| `styles/room.css`、`styles/bed.css`、`styles/desk.css` | 房间布景和点击范围、存读档、任务与见闻 |
| `styles/dice.css` | 立方骰、弹跳、定面 |
| `styles/treasure.css` | 翻箱特写、骰子站位、场景中央的获得提示 |
| `styles/battle.css` | 双方状态、逐次起盾和攻守战报 |

各文件末尾包含自己的窄屏适配。地图地块使用 640×396 画板、中心 (320,176)、步距 (302,170)。格子的连接、费用和探索状态来自 `board.ts`。局内不依赖交接包、整段视频或混音文件。

#### 搜集演出与光球

- `src/art/chest.ts` 绘制箱背、开合盖板和前板。人物画在前板后方。常驻地图和撤离界面从 `art/refs.ts` 读取 `public/art/icons/taoyuan/props/lacquer-{closed,open}.png`。静帧由同一绘制函数在 672×672 透明画布上生成，调用 `lacquerChest(ctx,336,661,648,open)`，闭合取 0，打开取 1。交接包的 32 张原图仍可独立重新导入。
- `render/gatherer.ts` 复用原始 g1 的头部与马尾，分别驱动躯干、双腿、靴子、衣袖、托掌和腰间武器。`render/treasure.ts` 负责当前地块特写、扬尘与光球。所有摆动只读取显示时钟。
- `art/held.ts` 按实际穿戴武器取图，`render/map.ts`、`render/actor.ts`、行囊纸偶和局内剧情共用。地图闲置时以脚底为支点轻微转动和缩放，移动、搜集、投骰以及减少动态效果模式停用。家中整理行装时只预览能带入的第一件武器。
- 低级箱用原地图镜头与比例，保留气血、灵力、小地图和周围地块。中高级箱推近脚下地块。三档都翻找、掷骰、举球，`render/map.ts` 在演出中隐藏原角色与本格常驻箱子，防止重复绘制。
- `ui/treasure.ts` 负责投骰、选择、揭晓、收尾。`ui/reroll.ts` 只在有额外机会时出现。暂停期间点背景和后台超时都不会默认收下。最后一投或直接收下才调用 `collect`，一次性缓存入包、服用和溢出物品。暗门和奇遇使用普通投骰。
- `ui/loot.ts` 将同款同品质物品合并到场景中央。光球、物品边框和开箱小结共用 `art/lootLight.ts`。宝箱装备按白、蓝、金逐件定品。光球优先取本箱最高装备品质，纯补给箱按补给品质显示。四部位流派装备使用品质色。非宝箱奖励可在「道具 → 非开箱光球等级」指定 1 到 6，依次为白、绿、蓝、紫、金、红。缺省跟随 `grade`，未分阶的旧道具按普通、稀有、史诗取 1、2、3。

- `ui/loot.ts` 用 `holdMs` 管理从纸签上屏到开始退场的时限。点击在捕获阶段先交给已有纸签，随后正常执行玩家操作。第一下点击只缩短等待时间，早于下限会预约退场。退出动画结束后再显示下一批，重新出发才强制清空。打开行囊、投骰和结束一趟都保留退场过程。

### 4.2 三个容易混淆的"骰子"

| 名称 | 在哪 | 是什么 |
|---|---|---|
| `DiceDef / DiceFace` | `types.ts`，`game.json` 的 `diceDefs`、`dice.bare` 和 `duel` | 每颗六面。支持空面、复合图标、神符点数和暴伤加值。装备骰按原款编译，怪物等可直接引用骰库 |
| `DiceColorDef` | `types.ts` / `game.json: diceColors` | **颜色预设**：id + 名称 + hex；骰面与怪物条件 / 公式都按 id 引用 |
| `TechniqueDef` | `types.ts`、`game.json` 的 `techniques`、`technique.ts` | 怪物招式的条件树与效果公式，按未封敌骰的图标或颜色计数 |
| `RollDieView` | `types.ts`，由 `board.ts: rollIconDice()` 产出 | **一次投掷结果**：`faces[6]` 全量 + `faceIndex` + `hit` + `faceColorId/faceColorHex` |
| `cube()` 与 `settled()` | `ui/dice.ts`、`styles/dice.css` | 飞行过程用六个平面纹样，落地后只显示对应静帧。|

`assets.diceFaces` 仅供单面图案。`assets.overrides` 可替换整骰。敌我依靠青玉与朱砂区别，语义色由骰面自身的颜色配置决定。

---

## 5. 核心数据模型

### 5.1 双层状态

- `G.save`（`SaveData`）当前 `version = 18`，随包自动档使用 `localStorage` 键 `mistfall-save-v1`。
  含 `exploredTiles`（地图 id → 配置态格子 id）/ `observedTiles`（地图 id → 跨局已观察格子 id）/
  `searchFinds`（按地图和地块记录实际搜出的流派装备，旧档缺失时从空记录开始）/
  `exhaustedLoot`（地图 id → 已实际开箱的「格子id#配置序号」，
  refresh=false 的库跨局耗尽）/ `materials`（灵钱）/ `upgrades`（`bag`、`health`、`rare`、`technique`、`search`、`mana`、`cooking`）/
  `stock`（分阶用料）/ `focus`（搜集方向）/ `encounters`（已选事件）/ `revisit`（约定下集或重访）/
  `unlockedTechniques`（已献祭的金装原款 ID）/ `techniques`（已装配的器灵原款 ID）/ `stash`（储物箱）/ `vault`（行囊实物）/ `worn`（穿戴实物）/ `unlockedRing` /
  `keyring`（每张图已取得的钥匙）/ `openedDoors` / `discoveredDoors` / `introSeen` / `guides`（已读新手引导）/ `runs` / `wins` / `story`（任务、读过的场景与补领凭据）。

新手引导共四项，旧档缺少 `guides` 时从空数组开始。出发剧情后教投骰选路，首次可搜集时教开箱或探门，斗法在第一手落骰后教攻防与重投，首件新装备入包后等获得纸签退场再教穿戴。关闭只记当前引导，跳过全部会记下四项。开发服打开 `/tools/guide-check.html` 可用独立内存档检查三种视口、主操作和重载后的行为。
- `G.run`（`RunState`）：单局状态，**不进存档**。含 `mapId` / `doors` / `board` / `cur` / `prev` /
  `hp` / `mana` / `searchRetries` / `bag` / `broughtUids`（带入装备） / `equipped`（`Record<EquipSlot, ItemInstance | null>`，直接存实例、不占背包格）/
  `techniques` / `log` / `pendingMp` / `unreadBag` / `lastRoll` / `outcome`。
- `techniqueSlots()` = `BASE.techniqueSlots(0)` + `upgrades.technique`；`activeTechniques()` 按槽位截断。

默认优先有效配置草稿，`?config=bundled` 强制当前页使用随包配置。草稿自动档键为 `mistfall-save-v1:draft:<地图ID>`，首次可读取随包进度。若缺少旧档中的装备或 v19 器灵定义，`readProgress()` 使用按配置来源和地图隔离的 `sessionStorage` 临时副本，存储受限时仅留内存。

`loadSave()` 按字段迁移。`migrateTraining()` 将 v13～v15 的 `rare` 等级分别继承为强身和练剑，翻找与养气从零开始。取消随身件数升级，每级按 10、17、24、31 灵钱退还，升级到 v16 后不再退款。v17 新增 `worn` 和 `upgrades.cooking`，旧档从空穿戴、未学备餐开始，v18 把旧档仍在装配的心法记为已领悟。v16～v17 已买首槽按旧价退还 12 灵钱和 1 桃丝，已购扩槽仍保留。v19 保留已开槽位，清空旧心法及装配，所有器灵需要重新献祭。`spiritSeen` 记录可献祭金装的首次获取，`dummyDefeated` 记录本档唯一一次胜利。旧档已完成问答或出发过时视为已看开场。`normalizeConfig()` 继续清理旧问答和词条配置。

- `balance.cookingSurplus` 表示扣除未购修行用料后，解锁小灶还需富余的桃丝。开灶只检查余量，手动制作时才消耗食材。修行和小灶共用 `remainingStockNeed()`。
- `balance.techniqueStartRing` 默认 1。怪物的 `techniqueId` 对应怪物招式。封印后只用实际生效的敌骰求值。旧字段 `techniqueChance` 不再影响玩家掉落。`G.run.techniques` 在出发时记录所选器灵，`activeSpirits()` 按原款解锁记录和槽位数取出有效骰。
- `migrateDiscoveries()` 为旧草稿补齐开灶门槛和首槽，原装怪物骰池补携带者配置，仅对原版敌人调档。旧草稿缺 `duel` 时补全武器、衣服、头冠、鞋子、重投与箱档规则，并检查桃溪原版敌人的气血和骰池是否同时匹配，再同步新值。保留自定义敌骰、改过的气血和后续扩槽价格。

床边三个手动槽使用 `mistfall-save-v1:manual:<配置来源>:<地图ID>:<槽号>`，临时模式下写入 `sessionStorage`。自动保存不改手动槽。覆盖或读取已有进度需确认，载入时先校验，再写入自动档，成功后才替换 `G.save` 并清空 `G.run`。

### 5.2 地形记忆、本趟内容与门

| 状态 | 含义 | 玩家看到什么 |
|---|---|---|
| 未知 | 既没有观察过，也没有到过 | 世界与小地图都不画轮廓 |
| `observed` | 看见地块，跨局存 `SaveData.observedTiles` | 只显示地块、可见的路和通行条件 |
| `explored` | 曾经到达，跨局存 `SaveData.exploredTiles` | 记住地形，本趟未到仍为问号。桃溪旧路 1 点，云桥和灵台按本趟足迹计费 |
| `visited` | 本趟已经落脚。只存在于 `RunState.board` | 允许显示该格内容。宝箱只标骰子图标和数量，开箱后才揭晓物品 |

- **已观察的定义**：到达某格后，所有与它直接连接的格子，加上网格坐标**十字距离一格内**
  （`|Δcol| + |Δrow| ≤ 1`）的格子，都成为已观察并立刻落盘（`board.ts: observeAround()` →
  `state.ts: markObserved()` 写入 `SaveData.observedTiles`）；下局 `instantiateBoard()` 按存档
  恢复地形记录，只有出发格在本趟开始时就标记 `visited`。
- `stepTo()` 在 `walk` 完成回调中更新位置、步数、`visited` 与足迹，再调用 `observeAround()` 和 `onEnter()`。移动力不足或正在走动都不揭晓目标。
- 小地图上未亲临的已知格一律为空心点，连线须可见且至少一端曾经走过。已发现的箱子、待拾物、撤离点、敌人与奇遇只能在本趟到过后标记。
- 主地图、行路图、选路签、路线提示、强招预告、门的说明和内部记录遵守同一条件。`locationLabel()` 负责门另一端的名称。不可按 `explored` 猜测本趟事件、敌人或搜集结果。
- `render/minimap.ts` 共用地形与门的可见性规则。小窗按附近地形取景，轻点打开 `ui/atlas.ts` 的全览，拖动直接平移镜头。弹窗独立缩放与平移，点选已知格才定位场景相机。不要让大图变换覆盖小窗坐标，或让地图操作调用 `stepTo()`。
- **门**（`MapTileDef.doors` / `RunState.doors`）：门位于某格中、与相邻格连接之处，
  `to` 必须在该格 `links` 里。普通材料门检查并消耗行囊中的指定材料。`keyGuard` 绑定精英原型的门只核对钥匙库，钥匙永久保留。
  开门条件由 `state.ts` 的 `hasDoorCost()` 和 `consumeDoorCost()` 处理，永久记录由下列入口写入。
  `main.ts: openDoor()` 开门时 `markDoorOpened(mapId, key)` 落盘到 `SaveData.openedDoors`（地图 id → 稳定 key `host>to`），
  `instantiateBoard()` 装配时据此恢复 `opened`，回基地下次出来门仍是开的。
  未开启时 `moveOptions()` 过滤掉整条连接；`linkVisible()` 管连线画不画。
  - 普通门：两侧都能看到门和连线。
  - 暗门：只有**门所属格被探索过**才显现（`doorVisible()`），此前门与连线都不画。
  - **搜集型暗门**（v0.14，`DoorDef.discoverBySearch`，仅 secret）：藏得更深，宿主格探索过还不够。
    判定顺序：`board.ts: pendingDiscoverDoor(tileId)` 找本格挂着的、未发现的搜集型暗门；
    `doorVisible()` 在 `discoverBySearch && !discovered` 时直接 false（连线、方向、托盘全不泄露）。
    `main.ts: doSearch()` 先看本格未开宝箱，再看地上的实物。两者都空时才可探查暗门。
    **发现进度**（v0.15）：`DoorDef.searchNeed`（缺省 8）是发现所需进度；`BoardDoor.discoverProgress`
    是本局累计，每局从 0 开始。开箱命中数不计入暗门探查。
    每次搜暗门都消耗搜集骰 + 灵力，达标才 `d.discovered=true` + `markDoorDiscovered(mapId, key)` 落盘到
    `SaveData.discoveredDoors`，`instantiateBoard()` 装配时恢复。进度未达标时沿用普通搜集反馈。
    发现后仍是门，通行照旧走 `openDoor()` 耗材料。
    发现前主按钮统一显示「搜集」，提示与日志都不透露暗门。
    配置校验：只有 `kind=secret` 才允许该标记，`searchNeed` 必须是 ≥1 的数字。历史地图 t21→t31 的暗门作示例（8）。
  - **通行提示**（v0.11）：`DoorDef.message` 多行文本 → 装配进 `BoardDoor.message`。
    `board.ts: blockedOptions()` 列出「看得见且未开启」的门方向（暗门未显现的不列，避免泄露），
    `render/map.ts` 的圆签用移动骰图标配实际费用或「已上锁」，可见门锁画在连接上。`pickMoveTarget()` /
    `pickMoveByDir()` 都把它们并入候选（移动骰不再有结果托盘）；`stepTo()` 拦下后调 `ui.ts: showDoorMessage()`
    弹出配置文案、开启消耗，材料够还能用 `door-open` 直接在弹窗里开门。
    `message` 留空时，试走只给短提示，点门标仍能直接开门。投骰后只有门方向可选时 `pendingMp` 不会被清零。

### 5.3 背包与装备栏（默认 3 列 × 3 行 = 9 格；装备背包道具可替换尺寸）

- `ItemInstance` 在背包里时自带 `x/y`；穿在装备栏里时不占格子、没有坐标（`RunState.equipped[slot]` 直接存实例）。
- 占格尺寸由 `itemSize()` 决定，可用 `ItemDef.w/h` 覆盖。
  护甲 `2×2`、武器 `1×2`、鞋子 `2×1`、饰品 / 背包道具 / 材料 / 食物 `1×1`。材料与食物按原款合堆，每格至多 10 件。桃核舍利每枚一格，桃核糕可叠放。`defId` 记首件，`stack` 存其余每件的版本 ID，结算时保留各自品质。
- **五个装备槽**：`EQUIP_SLOTS = ['weapon','armor','shoes','trinket','backpack']`，各最多一件。
  装备穿入对应槽位才生效（`ui.ts` 指针拖拽 → `main.ts: onDropItem()` → `state.ts: equipFromBag()`）。
  换下的旧装备优先放回新装备原来的格子，放不下就丢在原地。
- **动态背包尺寸**：`bagCols()` / `bagRows()` 在装备了背包道具（`slot='backpack'`，带 `bagCols/bagRows`）时
  直接返回该道具的尺寸，否则回退 `layout.bag`（3×3）+ `upgrades.bag` 行。
  `equipFromBag()` 穿上背包后、`unequipSlot()` 脱下背包前（先恢复尺寸）都会调
  `dropOverflowToFeet()`：把超出新边界的道具从背包移除并丢在当前格 `loot` 里；卸下的背包道具本身放不进新背包也会丢在原地。
- `ui/bag.ts` 处理鼠标和触摸拖放。拖向脚下物品区或面板外的地图空白处，或从详情选「放在脚下」，调用 `dropFromBag()` 或 `unequipSlot(slot, true)`。
  `dropInstanceAtFeet()` 向 `curTile().loot` 写入脚下实物。不可叠放物品保留 UID，可叠放物品按具体品质单独计数。
  右栏只读本格已揭晓的 `loot`。`pickGround()` 先验证条目和落点，放好才减一。全部拾取走 `collectReadyLoot()`。重新摆放走 `reposition()`，都不扣灵力。
- 房门和房间 B / I 打开单栏随身背包。储物箱同时展示背包和仓库。在家点击或拖放即可穿戴、换装、卸至行囊或存入仓库。`changeHomeGear()` 先按换好后的容量试装，换下的旧件默认回行囊。空间不足则保留原状。局内换小包、卸装仍可能落地。
- `placeInBag()` 自动拾取时优先补同款未满的堆，再找能放下 `w×h` 的连续空位。指定落点时优先检查能否合堆。整包放不下返回 `null`。
- `compactBag()` 合并同款零散堆并重排，给脚下大件预留连续空位，保留装备 UID。
- 搜出但装不下的物品留在当前格 `loot` 中，自动打开行囊提示整理和拾取。
- 行囊条由 `ui/shared.ts: bagMeter()` 统一渲染。分子是物品占据的网格面积，分母是当前总格数。出发预览只算实际预装的物品。
  占用不足 30% 用绿色，30% 至 60% 用蓝色，60% 至 80% 按比例在蓝红之间取一个 RGB 颜色，达到 80% 用红色。填充区始终为纯色。
- `BoardTile.chest` 包含箱级、可抽取的库与是否开启。`BoardTile.loot` 只存已知实物，每条包含 `id / count / rollKey`，放下的实物另存 `uid`。清空地面不会重置宝箱。

### 5.4 装备骰、器灵与怪物招式

- 两大类四小类：战斗骰 `attack ⚔ / defense ⛨`，资源骰 `move ➜ / search ⌕`；
  还有 `crit` 暴击、`critUp` 暴伤、`poison` 火、`seal` 封、`star` 星、`divine` 神符等战斗图标。
- `duel.faces` 以流派、骰种、品质和阶数选六面。`duel.counts` 规定各阶颗数。`duel.effects` 规定分部位技能，`duelFields.ts` 提供配置台的字段名称和一阶启用规则。`gearText.ts` 读取实战参数生成说明。`diceDefs` 仍供怪物与普通装备
  按 id 引用，可多枚；`equippedDice()` 汇总装备上的所有骰子。`dice.bare` 是没有 id 的徒手基础骰。
- **`diceColors` 是颜色预设**（`id / name / hex`），`DiceFace.color` 只存 id；空面也可带颜色。
  怪物招式条件与公式参数按同一套 id 统计。
- 在「斗法与器灵」页调整玩家骰色、装备六面、技能和上限。白金共用骰面，蓝单独配置，红限四阶。头冠与鞋子只填各阶有效面数。普通怪物骰在「骰子」页编辑。
- `rollIconDice(pool, wanted)`：每枚骰子随机落在 `0..5` 某一面，统计命中 `wanted` 的面数，
  同时把整枚骰子的 6 个面交给 UI 做 3D 还原；`RollDieView` 带上投中面的颜色。
- `rollResource()` 只加对应图标数和 `resourceBase(type)`。移动与搜集分别取 `BASE.moveRollBase`、`BASE.searchRollBase`，奇遇概率预览共用该基数。
- `combatDicePool(gear)` 汇总实穿或试穿的战斗骰。武器提供攻击骰时替换徒手攻击骰，衣服提供防御骰时替换基础防御骰。缺哪一类就补对应的 1 颗基础骰。然后附加已装配的攻击、防御器灵。地图、行囊、试穿和开战读取同一个函数。
- 移动骰只允许移动图标或空面。`cleanMoveFaces()` 负责旧草稿迁移和配置台切换类型，保留颜色与原命中序号。配置校验同时覆盖基础骰和骰子库。
- **怪物招式**：`TechniqueCondition` 递归树（`always` / `icon` / `color` / `and` / `or` / `not`），
  `TechniqueEffect.terms` 是 `+ - * /` 串起的项序列，项可为 `const` / `icon` / `color`。
  `src/technique.ts` 的 `rollContext()` 统计本次掷骰，`checkCondition()` 判树，
  `evalFormula()` 从左到右求值，`resolveTechniques()` 汇总伤害 / 护盾与触发日志。
  编辑器里的条件小结与公式预览调用同一份 `conditionLabel()` / `formulaLabel()`。
- **怪物也掷骰**。`startCombat()` 装配 `CombatState.enemyDice`。`prepareCombatRoll()` 按回合从普通或强招骰池掷出敌方骰面，之后只允许玩家重投我方选中的骰子。
  `enemyPips()` 汇总未封骰面的两个图标。攻击计 1，暴击计 2，盾计 1。普通敌人、关主、旅人和强招都从 0 起算，空面或全封不出伤。撤退单独取 `retreatDamage`。

### 5.5 道具库、地区品阶与开箱品质

- `GameConfig.lootPools`：`LootPoolDef { id, name, entries[] }`，
  每组 `LootPoolEntry { itemId, count, weight }` —— 抽中一组就产出 `count` 件 `itemId`，权重决定被抽中概率。
- `MapTileDef.lootRolls`（多条，按顺序）+ `lootMax`（本格最多抽取几次），取代旧的写死 `loot[{id,need}]`。
  每条 `TileLootRoll { poolId, chance(0..100), refresh, max? }`。
- `instantiateBoard()` 经 `dealContents()` 调用 `makeChest()`，按配置顺序判定出现概率并预留抽取次数。达到 `lootMax` 后停止。此时没有物品 ID 和品质。`refresh=false` 只在确认开箱后通过 `markLootExhausted()` 按原配置 ID 和条目序号跨局耗用。离开尚未开的箱子不会耗用。
- 地块的 `ring` 决定 `rings[].chestGradeMax`，桃溪 1、云桥 2、灵台 4。未分阶的旧物品按一阶参与过滤。只从本格引用的库中保留当地允许的普通原款。排除事件专属后再施加流派偏好。候选为空会触发配置错误，运行时跳过该条。战斗、奇遇与门钥匙的产出路径独立。
- 地块 `chestTier` 为 `low / medium / high`。同地区同级箱按候选库调换。低级箱在地图播放，中高级给特写。`chestDice` 按头冠的搜集骰加已装配的搜集器灵，未穿头冠则用一枚徒手搜集骰打底。
- 材料与补给沿用 `balance.chestQualityByHits`，以 0 到 8 面为下标，末档覆盖超量。随包值为 `[1,3,3,5,5,5,5,5,5]`，0 面白，1–2 面蓝，3 面及以上金。只计实际命中的搜集骰面，暗门、奇遇的基础眼力不参与。
- `balance.chestGearQuality` 的蓝线 / 金线从一阶到四阶依次为 58 / 118、107 / 154、141 / 190、147 / 193。零命中全白。其余每件独立抽 1～100 点，加每个命中 30 分。达到蓝线可出蓝及以上，达到金线且原始点数大于 70 才进金装候选，单件金装概率封顶 30%。同箱有金装候选时随机留一件金装，其他候选转蓝。全局和斗法页共用 `editor/chestSettings.ts`，预览每件装备在同箱限额前的概率。
- 最终确认时 `openTileChest(tile,roll)` 才按权重抽取原款。先按每条的数量展开装备，再用 `gearQualities()` 统一处理同箱限额。以稳定 ID `@箱{品质}_{原款ID}` 在 `ITEM_MAP` 注册版本，保留地区品阶、部位和流派。原始 `items` 配置和旧库存 ID 保持可用。`searchFinds` 记原款，一般材料门按原款核对，精英钥匙独立入库。
- `registerChestQualities()` 编译同款同阶各色骰。白蓝各阶给 1、2、3、4 颗，金多一颗。旧绿紫装备按蓝、旧橙红装备按金，原 ID 仍可读。彩蛋红装另用 `@赤_` 前缀，只给四阶武器或衣服。品质提高前三阶材料价值或食物回灵量，舍利只计件。
- `migrateMomentum()` 识别旧桃源草稿的原始装备列表、骰面、敌人和旅人字段。原款和宝箱装备的物品 ID 不变。回归入口为 `node tools/check-chests.mjs`。
- `normalizeConfig()` 兼容旧格子 `loot[]` 和未设置开箱表的草稿，移除旧道具搜集需求，保留暗门需求。桃源的四处旧定向库会按地点迁移，本地自配的概率、抽取次数和刷新选项保持原值。

---

## 6. 玩法循环与函数链

```mermaid
flowchart LR
  LOAD["加载页 → 下载程序和样式 → 解码首屏图片"] --> BOOT["boot()"]
  BOOT --> TITLE["朱门标题页 showTitle"]
  TITLE -->|开始游戏| INTRO["startStory → playOpening"]
  INTRO -->|结束、跳过或播放失败| GEN
  TITLE -->|继续游戏或确认读档| BASE["桃源小筑 showBase"]
  BASE -->|房门| TRAVEL["选择出发地点"]
  TRAVEL -->|onStartRun| GEN["instantiateBoard(startRing)<br/>装配路网，重排本趟内容"]
  GEN -->|首次开场| ARRIVAL["飞入起点 → 婶婶的差事"]
  ARRIVAL --> MR["点移动<br/>doMoveRoll → playDiceRoll"]
  GEN -->|从房门出发| MR
  MR -->|"onDone: pendingMp += N"| DIR["玩家选方向<br/>stepTo(id) → walk"]
  DIR -->|"不够，改道"| DIR
  DIR -->|"不够，补投"| MR
  DIR --> ENTER["onEnter<br/>揭晓内容 / 触发事件"]
  ENTER -->|"enemy / ghost / gate"| INIT["startCombat 自动投骰"]
  INIT --> FIGHT["等待选择"]
  FIGHT -->|"选中我方骰并确认重投"| REROLL["rerollCombat 扣一次"]
  REROLL --> FIGHT
  FIGHT -->|"战斗"| RESOLVE["rollTurn 结算"]
  RESOLVE -->|"未结束"| DEAL["prepareCombatRoll"]
  DEAL --> FIGHT
  ENTER -->|event| EV["showEvent"]
  ENTER -->|"可搜集"| SEARCH["doSearch → playDiceRoll<br/>最后一次投骰 → 按地区与品质开箱"]
  ENTER -->|"尚有余点"| DIR
  ENTER -->|"移动力已用完"| MR
  FIGHT -->|"撤退，保留余点"| BACK["退回上格"]
  BACK -->|"有余点"| DIR
  BACK -->|"无余点"| MR
  RESOLVE -->|"胜利领奖"| ENTER
  RESOLVE -->|"战败"| DEAD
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
   移动力显示在底部主按钮正上方。路签省去编号与地名，数字快捷键仍按 `moveOptions()` 和 `blockedOptions()` 的顺序选路。
2. 玩家直接点地块选方向：`pickMoveTarget(clientX, clientY)` / `pickMoveByDir()` / 数字键 `1-9`
   → `stepTo(id)` → 校验与扣点 → `walk` → 落脚后记录位置、足迹和视野 → `onEnter()`。

即使只有一条路也由玩家选方向。成功通过时只扣目标格的 `entryCost()`，余点留给角色选下一格。桃源的云桥每格 2 或 3 点，灵台 4 或 5 点。两地入口、撤离点和本趟折返只收 1 点，下一趟恢复原价。同地连续补投约 190 毫秒，逐次选择、逐次结算耗灵。
不足时 `showMoveShortage()` 只更新提示。未开门、未解锁和点数不足都不扣点，也不向目标格写入进度。
`canRollMove()` 控制按钮和快捷键能否投骰。有余点时，须有一条已解锁的相邻路费用高于余点才能补投。
`ui/hud.ts` 的 `renderMapActions()` 将 `pendingMp` 写入独立的 `#move-balance`，包括 0 点。显示框接住点按，防止误选下方地块。余点够走且无搜集目标时，移动按钮置灰。搜集和补投共用同一套数字与不足反馈。
普通地块和门口不显示底卡。`renderTileCard()` 只保留拾回和撤离。门锁与路签直接在地图上操作。`render.ts` 的 `followPoint()` 让正下方已知捷径避开操作区。手动拖图仍沿用玩家选定的镜头位置。

### 6.2 搜集

`board.ts: searchTarget()` 供主按钮与 F 键共用。进入有待搜目标的地块时，大按钮默认显示「搜集」。
有余点可直接点地块跳过搜集，允许投骰时下方能切换为移动或补投。切换只影响本次停留，不扣灵力。
若脚下仅有已发现的物品，F 打开行囊，允许整理后免费拾回。
行囊按钮位于主操作左边。新物品成功入袋时将实例 UID 加入 `unreadBag`，仅尚在袋内的实例点亮红点。打开行囊清空本趟未读标记。

落脚后未开箱只显示箱级。路牌、选路、行囊、悬浮说明和房间不能提示未发现的物品。随机地图的流派页按地区记录实际见过的装备。

宝箱、探查暗门和奇遇共用 `RunState.searchRetries`。翻找每级每趟加 1 次，捞星漏勺每趟首次穿戴生效。`ChestRoll` 和 `SearchRoll` 都只能整组重骰，不可保留旧面。每次搜集最多重骰一次，成功重骰立刻扣一次翻找，直接结算不扣。战斗重投另算。

`collectReadyLoot(t,drawn)` 只领新开出的物品。材料与食物都先尝试入包，大件放不下仍继续处理后面的小件。溢出时 `openReplaceBag()` 提示整理。`collectReadyLoot(t)` 按脚下实物免费拾回，按实际入包数量扣减地面记录。

宝箱、战斗与奇遇均可产出装备。获得时确定品阶、品质和骰子，家中可比较、换装、回收。旧存档保留实物，旧配置迁移时移除装备升阶链和价目。

`balance.upgradeDefs` 保存八项修行的 `costs`、`needs` 和气血、灵力、调息的 `gains`。随包配置共 22 级，点满需 320 灵钱、7 桃丝、13 云絮、12 月片、2 舍利。强身从 20 血升到 23、26、30，养气从 20 灵升到 23、26、29。练剑前两级将每场战斗重骰从 2 次增至 3、4 次，末级的 `trainingBonus()` 在有攻击或暴击的回合给总攻加 1，多面和追投不重复加。

调息 `recovery` 的基础值为 0，旧存档缺项按 0 级读取。每级增加 1 点，满级 4 点。升到四级需 32 灵钱、3 云絮和 2 月片，不消耗舍利。三项均足额才扣款。获胜收拾战利品时 `recoveryOnClaim()` 将修行增量限制在当前缺少的气血内，战败和撤退无此收益。治疗骰、食物和事件独立结算。

`Landmark.returnPath` 记录局部折返路径，末项是目标。门后的路径需经过门口。`src/landmarks.ts` 要求本趟到过观察点，首段路可见且能走或能开门。提示只指向对岸或门后。全部连接可见且可通行才给出步数，开门资格由 `hasDoorCost()` 判断。

`src/art/itemSigns.ts` 保存道具矢量小图标。`ItemDef.icon` 可选 `item/` 开头的内置键或 `art/` 图片路径。现有汉字值仍按栏位或类别选图。储物箱、局内、修行和配置台共用组件，配置不承载绘图代码。

`src/trails.ts` 提供书桌的区域进度与结算足迹。`firstSteps` 只记本趟。出发页只留随身背包入口，搜集偏好从储物箱进入。桃源主线交回酱油、留足修行用桃丝并达到富余门槛后，在练功桩免费学备餐。小灶每做一份食物才消耗 1 件对应材料，做好后放进行囊，放不下不扣料。首次获取可献祭金装时显示器灵分支。首槽免费修行，开槽后显示家园入口和眉玉。`homeUnlocked()` 统一判断入口和功能权限。

练功桩沿用 v19 的 `save.upgrades`。`practicePaths()` 和 `practiceLevels()` 在首次取得金装前隐藏器灵，旧档已付费的扩槽仍保留。房间和修行只从有效等级绘制桩饰。点木牌选择下一重，点绳结或卷轴上的重数只作预览。`upgradeQuote()` 读取当前配置，`upgradeConflict()` 在库存副本上试算练完后的缺口。只有确认当下可练的下一重才会调用 `payUpgrade(key, rank)` 并存档。单击靶纹不弹面板。按 `duel.dummy` 的间隔连点会让桩生气。全修行满级且四个战斗装备栏均穿四阶金装时进入挑战，背包不参与。切磋失败不影响装备。胜利只发一次红装，带入地图死亡丢失。

`launchInventory()` 将穿戴和实际装下的物品从家中转入本趟。`broughtUids` 和 `broughtIds` 用于提示与比较。`carriedHaul()` 统计穿戴与整包实物。`finishStory()` 核对剧情物后，`settleInventory()` 只在成功撤离时按最终位置归还实物。倒下时带入装备和包中物品一起丢失。储物箱、容量外的留家物品、钥匙库与永久奖励都保留。

`storeCarry()` 仅在玩家主动操作时入仓，可存一件、一叠、所有材料或整个行囊。穿戴单独操作。装备、食物按实物存放，材料按具体品质和品阶结算灵钱及用料，桃核舍利只计用料。途中写自动档时只记出发时的原物，扣除已用的门费与随身食物，避免未撤离就带回新物。结算后清除出发记录。存储写入失败时，`watchSaveStatus()` 提供重试，重试只写当前进度。

`EventOption.fromChoice` 按前一集原始选项从 1 编号。`followsChoice` 将它与旧档从 0 编号的 `choice` 比较。配置台会显示前集原文，界面只列符合条件的分支，两次提交检查都不能跳过。重选前集的记录只影响下次遇到的剧情。故事已发布的选项仅在末尾追加。

`src/collection.ts` 通过 `rememberGear` 记录实际搜到或战胜获得的流派装备。`knownSources` 在随机地图上只按地区和获得方式汇总，兼容旧版按格记录的搜集历史。撤离归还实物前调用 `collectionGains`，按流派和栏位对比最高阶，同阶再比品质。

储物箱筛选用 `stockRows` 按型号聚合展示。实物顺序和唯一标识仍各自保留。家中对比以 `worn` 为准。`src/equipment.ts` 的 `vaultExchange` 以新旧实物 UID 复核后对换，不折算材料。`compareGear` 与游戏共用 `styleRanks`、`dicePool`。

局外预览和进图均用 `departurePlan` 按 `bagSize()` 摆放。`trainedBag` 先取穿戴背包或默认底板的宽高，再把行囊修行等级加到行数。穿戴比较和修行预览也调用它。按随身背包次序取舍，点优先可把一件调至队首。局内首次拾取仍按原顺序在空位找位置。主动整理时 `floorPlan(false)` 允许重排包内已有物品，为脚下已发现的物品试留空位。点击捡起时 `floorPlan(true)` 把现有摆法锁住。自定义大网格的回溯有上限，无法找到新摆法时保留原行囊。

### 6.3 战斗 / 绕开

- `src/ui/battle.ts` 在首次遇敌展示「战斗开始」，敌方血条下预告本轮或下轮强招。撤退按钮显示剩余血灵，有致命分支时需确认。`src/combatCosts.ts` 只预览省灵的可能结果，不抽随机数。
- 选骰时点攻盾算式可展开「骰池与战报」，查看流派来源、伤害分项、绕行与强招。胜负页仍可查末轮。简播偏好单独保存，`battleSequence()` 分别判断刚结束的回合与新一手，首轮、强招、伏身和末轮结算完整播放。
- `src/ui/buildAdvice.ts` 阅读实穿装备、候选装备和器灵骰，给出试穿前后的技能来源。`styleRanks()` 只归类展示。所有装备效果由对应部位触发，没有套装或流派档位加成。
- 首次遇敌（`onEnter`）**必定** `startCombat()`。
- 撤退后格子打 `fled` 标记；再次进入走 `openFleeCheck()`，投全部移动骰，
  `total >= fleeCostOf(tier)` 即绕开（Boss 门 `kind === 'gate'` 不可绕）。
- `startCombat()` 会把**实际遭遇**的 `tier` 写回格子，绕开难度跟着这个敌人走。
- 心魔（异步对手）的生命和成长骰枚数由 `GhostDef` 的强度匹配系数算出，分别由 `hpCap` 和 `diceCap` 封顶。携带装备、奖励与名称来自 `gear`、`rewards`、`name`。
  旅人使用配置原型中的 `refId`。出发时决定是否出现及落点，战斗开始时读取对应构筑。

### 6.4 输入锁

- `canAct()` 要求局内、无弹层、无战斗/事件/绕行、未投骰且不在移动中。
- 有余点时可选路、按条件补投、搜集、开门、整理行囊或在撤离格撤离。行动演出期间保持输入锁。
- `UI.isRolling()` 和 `isTraveling()` 分别保护投骰和落脚。`UI.battlePlaying()` 保护战场。跳过只推进表现，胜负必须再确认。
- `consumeClickSuppressed()` 排除拖相机产生的点击。行囊拖拽取消时不派发落点。
- `UI.dismiss()` 优先关闭物品详情。房间面板点遮罩、关闭按钮或按 Esc 返回房间。局内可收起行路图、行囊和门提示，局外可取消折算。

### 6.5 快捷键（`main.ts: bindInput`）

`空格 / Enter` 投移动骰 · `方向键 / WASD / 1-9` 选方向 · `F` 搜集 · `B / I` 背包 ·
`E` 撤离 · `M` 展开或收起行路图 · `Esc` 收起可关闭面板 · 空格或回车跳过正在播放的骰子或回合。

---

## 7. 设计决策清单 —— 「为什么」，防止好心改回去

**这一节是本文档最重要的部分。** 下列现状都是被明确推翻过至少一次的，改动前请先读理由。

| 现状 | 曾经的方案 / 被否决的改法 | 为什么定成现在 |
|---|---|---|
| 大富翁式**线性分岔棋盘**（18 层、主干 + 分叉 + 死路） | 自由网格地图 | 要"一条往深处走的路"和岔路抉择，自由网格读不出推进感 |
| **灵力**软时钟 | 雾压（硬性倒计时） | 雾压逼玩家赶路，削弱「再贪一格」的犹豫。灵力归零仍可行动但每次掉血：不禁止贪，只让贪越来越贵 |
| 网格背包按底板和行囊修行共同计算，道具占不同尺寸 | 列表背包 / 只数格子 / 固定大小 | 大件需要连续空位。换背包后保留修行增加的行数，背包填满时仍需考虑整理和撤离。 |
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
| 桃源布局 | 气血灵力在左上 | 右上显示区域和可展开的小地图。移动和搜集共用主按钮，移动力在上，切换在下。行囊显示容量条。 |
| 「回到自身」**仅自身离屏时出现** | 常驻按钮 | 常驻按钮是噪音；`isPlayerOffscreen()` 按角色屏幕坐标判断 |
| 「撤离」**仅站在撤离点时出现** | 常驻禁用按钮写「撤离点未到」 | 不该让玩家一直看着一个用不了的按钮 |
| 房间家具承载局外操作 | 常驻营地页签 | 房门选出发点，床存读档，储物箱整理行装，稻草人修行，书桌查看任务和见闻，解锁后用小灶备餐、器灵架献祭金装与装配骰子 |
| 内部行动记录 | 右上角日志按钮、L 键和日志浮窗 | 保留 `addLog()` 供开发排查，玩家界面移除日志及快捷键。 |
| 前期怪物 / 幽灵强度**刻意压低** | 原始数值 | 初始行装取自 `balance.initialStash`，难度靠圈层倍率、Boss 门、构筑深度逐步抬 |
| 首战必打、撤退后可投移动骰**绕开** | 撤退后反复强制再战 | 单线路上被同一个敌人反复卡死会毁掉节奏；等级越高绕开越难，Boss 不可绕 |
| **固定路网与分区随机遭遇** | 每格对应固定内容 | 每趟出发先排巡逻，按区域补足遭遇，再安放奇遇与散箱。道路、门、撤离点与关主维持可达性 |
| 按配置选择旅人 | 随机生成身份和装备 | 位置与是否出现可以变化，遭遇中的身份、装备与胜利奖励互相对应 |
| **跨局已探索 + 跨局已观察**（相连 + 十字一格） | 每局重置 `revealed` 的逐格驱雾、全图雾块轮廓；已观察只记本局 | 探索要有可积累的记忆：走到过与看到过的地块下局都记得；未观察过的地块不该连轮廓都露出来 |
| **地形可记，本趟落脚才揭晓内容** | 走过一次就知道以后每次的内容 | 上一趟走过的格子保留路线，下一趟重新从问号开始。小地图只标记本次已发现的内容 |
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
| 局外升级项与价格、初始装备 | 全局 → 升级项 / 初始装备 | `balance.upgradeDefs`、`balance.initialStash` |
| 道具、敌人、心魔、事件 | 对应的内容页表格 | `items` / `enemies` / `ghosts` / `events` |
| 地图拓扑 / 格子类型 / 移动消耗 / 引用 / 搜集配置 | 地图页画布 + 属性面板 | `maps[].tiles`（每格 `art` = `art/tiles/<名>.png`，缺省退回程序地块） |
| 道具库（多组 道具 / 个数 / 权重） | 内容 → 道具库页 | `lootPools` |

`src/config.ts` 只在**加新字段 / 加派生函数**时才动；它把 JSON 装配成 `ITEMS` / `BASE` / `BOARD` 等既有常量名。

### 8.2 加一件道具

1. 配置台「道具」页点「＋ 新增道具」，填 `id`（唯一）、`kind`、`rarity`、`slot`、`power`、`w/h`，
   需要骰子就在最右侧展开 6 面下拉；`ITEM_MAP` 由 `config.ts` 自动生成，**不用改**。
2. 在「道具库」填原款、数量、权重。地图页选中地块，在搜集配置里选择宝箱等级，设置每箱最多抽取次数和库的概率、刷新、上限。检查全局页的宝箱最高品阶、分阶蓝线和金线、补给命中表。
   战斗奖励仍可直接写进该格 / 敌人 / 心魔的 `rewards`。
3. `kind === 'consumable'` 表示食物，用 `hpRestore` / `manaRestore` 配每份回复量。勾选 `recipe` 时，`grade` 指定制作材料阶数。战斗外可从行囊或脚下直接吃，回复不超过上限，满状态不消耗。

### 8.3 加一个敌人 / 心魔 / 事件

- 敌人：配置台「敌人」页加一条，填写 `hp`、`diceIds`、`retreatDamage`、`tier`、`boss` 与 `rewards`。同一骰子 ID 可写多次，每次引用独立投掷。
  Boss 只需 `boss: true`，**不再要求** `id === 'boss' + ring`，因为地图用 `refId` 直接引用。
- 心魔：配置台「心魔」页加一条（`name` / `icon` / `tier` / 强度匹配系数与上限 / `gear` / `rewards`）。成长骰由 `powerDieId` 选择，留空用徒手攻击骰。追加数量取 `diceBase + 玩家强度 × dicePerPower` 四舍五入再按 `diceCap` 封顶。
- 事件：配置台「事件」页加一条，选项 `effect` 用现有枚举
  （`heal / mana / loot / material / damage / nothing`）。加新 effect 需同步 `main.ts` 的 `onEventPick`。
- 最后去「地图」页把某格的 `kind` 设成 `enemy / ghost / event / gate`，并在 `refId` 下拉里选中它。
  「引用」列会显示它被多少格使用，右侧校验面板会报任何悬空引用。

### 8.4 改标题、开场与房间交互

- [加载页](index.html)在 HTML 内绘制云山、桃花和骰子。[入口](src/entry.ts)动态导入游戏和样式，主包下载期间桃花在纸带起点轻摆。随后按[启动清单](src/art/startup.ts)中成功解码的图片数量显示百分比。清单与标题页和房间共用素材路径，调整横竖屏分界时也要核对这里的媒体查询。
- 新档等待标题、开门云海、落地动作与初始地图素材。继续游戏时优先准备房间、已解锁的家具和已穿戴的武器。片头视频在推门时缓冲，其他武器与战斗图在落地或回家后预取。单张图片超过 15 秒或解码失败会在 450 毫秒后重试一次，仍失败则由玩家点击「重新加载」补齐缺图。
- 运行 `node tools/check-loading.mjs` 检查解码、重试、转屏和旧档。发布时将 `dist/` 中的文件放在压缩包根目录，保持 `index.html`、`assets/` 与 `art/` 同级。可查看[限速启动实录](美术资源/开始界面/加载页实录.mp4)。
- 标题页把主标 `public/art/title/logo.webp` 和副标 `public/art/title/taoyuan.webp` 分成两层。文字全名见 `index.html` 与 `src/data/game.json` 的 `meta.title`。海报和发布标题见[试玩发布记录](美术资源/试玩发布/生成记录.md)。
- `boot()` 展示朱门标题页。点击主按钮或门都能进入，键盘支持回车和空格。新档推门时预载片头，播放结束、跳过或加载失败时，`UI.startStory()` 标记已看，经 `onStartRun(0,true)` 直接进入首张地图。与正常出发共用装包、计数和保存逻辑。
- 已看过开场的玩家选择「继续游戏」回小筑，房内重播只同步声音按钮。「读取存档」复用床边的三个手动档，禁用保存，确认载入成功后进入小筑。仅剩手动档时也保留读取入口。在选定进度后调用 `storySignal('ready')`，避免旧档的奖励提示进入新载入的存档。开发工具的隔离试打页仍直接进入场景。
- 入口没有单独的彩蛋存档。根据当前主线的 `done('soy')`、`done('clock')` 和 `done('home')` 显示酱油壶、铃铛和热饭。替换底图时同步核对 `styles/title.css` 的门缝与屋檐坐标，参见[标题页美术记录](美术资源/开始界面/生成记录.md)。
- 点击动画或按 Tab 显示画面左上角的跳过、声音图标。闲置 3 秒后用 400 毫秒淡出。切换声音重新计时。浏览器连静音自动播放也限制时，中央显示播放图标。
- `launchIntoMap()` 在实际起点绘制 1.75 秒的踹飞、落地与起身动作。播放期间隐藏 HUD、锁住地图操作，结束后由 `tryStory()` 展示未读的 `errand`。开启减少动态时直接展示剧情。若落地前刷新，下次出发补上未读差事。
- 播放器从 `public/art/opening/intro.mp4` 读取 15 秒成片。修改分镜或音轨见[制作说明](美术资源/开场动画/制作说明.md)和 `tools/opening/`。首屏和无障碍标题使用「吾乃绝世剑仙」。
- `ui/room.ts` 的 `objects` 生成家具按钮，`ui/camp.ts` 的 `baseContent()` 选择面板。修行使用全屏练功桩，切换面板时由 `ui.ts` 释放监听和计时器。更换 `public/art/scenes/taoyuan/room*.webp` 后，同步校准 `styles/room.css` 里三套房间的 `.room-figure` 和家具点击范围。木牌、绳结和卷轴的样式在 `styles/practice.css`。
- 正式房间采用 B 版剪纸画风，`art/refs.ts` 中的 `roomArt` 列出三种屏幕比例的背景图。原画和参考图见[剪纸版生成记录](美术资源/房间/剪纸版生成记录.md)。[早期方案](美术资源/房间/方案存档/)只用于美术留档。
- `ui/desk.ts` 从出发、撤离、强化、探索、见闻记录推导长期目标。带主线的地图另从 `ui/story.ts` 读取当前任务、顺路目标与回顾，详见 8.13。

### 8.5 改骰面 / 加一种图标

改骰面（哪几面有图标、基础骰、道具骰）**只需配置台**：全局 → 基础骰面，或道具页最右侧的 6 面下拉。
加一种**新图标**才需要动代码：`types.ts: FaceKind` → `config.ts: FACE_ICON / FACE_LABEL` →
`src/data/validate.ts` 的图标白名单 → `combat.ts: rollStats()` 的 `switch (icon)` →
`ui/dice.ts` 中的 `designs` 和定面映射。`board.ts` 的 `rollIconDice()` 只按命中目标图标计数。

### 8.6 改地图 —— **必须守住连通性不变量**

地图不再由 `generateBoard()` 随机生成，而是 `board.ts: instantiateBoard()` 从 `maps[].tiles` 装配：
`id → 数组下标`、`links` 字符串 id → 下标、`x/y` 由 `col/row` 与 `layout.board` 算，
`tier` 由 `refId` 查敌人 / 心魔配置得到，地图拓扑与对手固定，指定池内容按规则抽取。改地图请用配置台「地图」页：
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
- 样式按 `src/styles/` 内各文件职责维护。
- 页面内容按 `src/ui/` 内各文件职责维护，静态容器同步 `index.html`。
- 新增交互：在元素上加 `data-act="xxx"` → 在 `ui.ts: onClick` 的 `switch` 加 case。
  **若该动作要改游戏状态**，还需在 `UIActions` 接口加方法并在 `main.ts: actions` 实现（接口缺一处会编译报错）；
  **若只是纯 UI 本地状态**（如 `toggle-log` / `close-log` / `close`），在 `ui.ts` 内部处理即可，不要往 `UIActions` 里塞。

### 8.8 改存档结构

1. `types.ts: SaveData` 加字段 → `state.ts: defaultSave()` 给默认值 → `version` 加 1。
2. `loadSave()` 显式迁移已知字段和嵌套对象，检查旧数据与新增默认值。同步核对 `ui/bed.ts` 的 `usable()`。
   手动槽按版本和内容校验，不兼容的槽位禁用载入，仍允许确认后覆盖。
3. `SAVE_KEY` 里带 `v1` 是历史命名，**不要靠改 key 来"迁移"**——会让老玩家存档直接消失。
4. 配置草稿（`game.json` 结构）另有一层兼容：`src/data/load.ts: normalizeConfig()` 会把旧草稿里
   内嵌的 `items[].dice` 搬进 `diceDefs` 并补 `diceIds`，把格子上写死的 `loot[{id,need}]` 折成
   专属 `lootPools` 条目 + 100% 的 `lootRolls`，补齐宝箱配置与 `diceColors` / `techniques` /
   `lootPools` / `balance.techniqueSlots` 与升级项；`defaultConfig()` / `parseConfig()` 都过这一层。

### 8.9 改掷骰动画

`ui/dice.ts` 读取既有索引和六面，`styles/dice.css` 定义翻转、触地和回弹。资源骰跳过与自然结束共用回调。`presentation/audio.ts` 在第一次用户操作后启动合成音轨，设置独立保存在 `taoyuan-sfx-v1`。表现不能额外消耗玩法随机数。

### 8.10 改战斗

`startCombat` 读取 `balance.combatRerolls` 和练剑提升，`duel.rerollCap` 限制当场持有数量。基础 2 次，最多持有 5 次，剩余次数跨回合保留，当场累计获得不限。器灵只多投骰。搜集翻找另算。

1. 开战和每轮结束后调用 `prepareCombatRoll`。已有 `pending` 或战斗结束时跳过。每轮只掷一次双方基础骰，神临骰和敌方强招在这一步确定。
2. `rerollCombat` 整批校验下标，只替换选中的我方骰，成功后扣一次。待选阶段 `previewCombatRoll` 用副本计算当前骰面的攻盾、封印和确定的技能预估，不调用随机数，也不写回任何效果。
3. 确认出手后由 `main.ts` 扣费用，`rollTurn` 只消耗当前手牌。追击和暴伤追加骰只在提交时投出。`TurnReport.hits` 按实际顺序记录每段起盾、吸收与扣血。反击骰来自上一轮。持有星跨回合，运势不消耗星。降神时 `receive` 先扣盾后扣星，耗尽星时免除本次溢出。敌方火层按骰位保存，攻防时触发并减一，不穿盾。封印只在本轮生效。
4. `ui/battle.ts` 在开战时播放一次「战斗开始」横幅，随后双方自动投骰。`ui/combatRoll.ts` 和 `styles/combatRoll.css` 按左右半场、上攻下守归位。双面骰只有一个实骰下标，额外防御用圆盾表示。空面与其他功能面也可选。默认「战斗」居中，红色「撤退」在右下角独立显示。演出时左下角可跳过，避免与撤退共用点击位置。选中至少一颗我方骰子才显示「重投」。重投时只让 `pending.changed` 标出的骰位翻滚。跳过动画、减少动态效果和自然播放共用收尾逻辑，均不能重抽骰面或代替玩家确认战斗。

`combat.ts` 的 `rollTurn` 完成一次结算，`TurnReport` 保留初始气血、实际骰面、双方原始攻击、起盾、吸收、余盾与失血。`render/battle.ts` 与 `ui/combatRoll.ts` 共用 `render/clash.ts` 的接触时序。交手时 `rankDice` 只用本轮 `report.hero` 和 `report.foe` 回放攻守原骰，保留追投、封印和关联盾。修行、器灵骰和穿戴技能计入实际攻守数值。每次接触先消耗一攻一盾，盾破才逐点扣血。整侧点数用尽后淡化该栏。每颗命中的追击骰有独立短动作。暴击、盾牌猛击、反击、灼烧、得星与降神各自播放。敌人被击倒时不反击。`main.ts` 在玩家确认获胜时发放战利品、恢复气血和解锁区域。


**命中反馈**。首次撞盾、破盾、首次失血和最后一点各形成一次重音，同一接触点去重。下表对应 70 秒打击感教程的演示顺序。

| 教程时间 | 游戏内处理 |
| --- | --- |
| 10–19 秒，顿帧 | `clashAt()` 从动作时间中扣除停顿。格挡 44 毫秒，破盾 72 毫秒，伤血按力度停 75–103 毫秒，击倒 108 毫秒。攻击者、受击者和武器同时停住。 |
| 20–26 秒，震屏 | 镜头按力度平方衰减，移动擂台和纸偶，保持骰盘、生命栏和操作按钮稳定。 |
| 27–34 秒，闪白 | 伤血时仅将受击者的不透明部分闪白，最长 96 毫秒。格挡沿盾面发亮，盾碎时裂开。 |
| 35–42 秒，击退和形变 | 脚底为支点，接触帧先压扁，解冻后横向弹开，约 0.4 秒恢复。连击时按下一击到达时间缩短回弹。 |
| 43–50 秒，粒子和跳字 | 接触帧出现描边数字和星芒，随后双环、最多 40 片碎屑向外展开。格挡用青色，伤血用金红色。数字累计本轮实际消耗。 |
| 51–57 秒，声音 | `playImpact()` 同步叠加低频鼓点、中频裂响和高频风声。格挡与破盾用不同的金属尾音，击倒带低频余震。 |
| 58–70 秒，组合 | 对照约 64.5 秒的连续命中，先让白闪、形变和数字同时出现，冲击圈随解冻展开。中间点保留扣点和剑痕，避免逐点白闪。 |

旧配置通过 `src/data/load.ts` 一次性转换。旧敌人的固定攻击按原圈层取整后，在普通池和强招池各补对应枚数的抡锤骰。旅人改按强度追加骰子。旧桃源的重拍、披甲、压阵只在骰面与原配完全匹配且未自定义颜色时改成含空面的版本。再次读入不会重复加骰。

### 8.11 配置台工作流（草稿 / 定稿 / 试玩）

1. `npm run dev` → 打开 `http://127.0.0.1:5173/editor/index.html`（构建后在 `dist/editor/index.html`）。
2. 任何编辑都会**自动写入** `localStorage` 草稿键 `soushenbang-config-draft-v1`；
   顶栏状态区分「随包默认 · 未修改 / 本地草稿 · 未导出 / 本地草稿 · 已导出定稿」。
静态发布页的资源列表取自内置分件与增补图集。导入或管理本地文件需使用开发服务器。

3. 点「▶ 试玩」打开游戏页，游戏启动时 `data/load.ts` 优先读草稿，**刷新即可看到改动**（无需重新构建）。
4. 满意后点「导出定稿」：支持 File System Access 时可直接保存到 `src/data/game.json`，
   否则下载 `game.json` 手动放回该目录；有校验错误时拒绝导出。
   **只有这一步产出的文件会进 git / 随 `dist/` 发布**，草稿永远只在本机浏览器。
5. 「导入 JSON」可载入任意配置；「清除草稿」回到随包默认（会二次确认）。
6. 配置台「清除游戏存档」确认后仅删除随包自动档 `mistfall-save-v1`，保留配置草稿、草稿自动档和手动档。
   测试清档前先关闭同一来源的游戏页，防止内存进度再次写回。验证随包新档时可使用独立浏览器上下文和 `?config=bundled`。
7. 「资源」页管理 `public/art/**`：`icons→art/icons`、`dice→art/dice`、`tiles→art/tiles`、
   `scenes→art/scenes`、`heroes→art/character`；支持拖拽 / 多选批量导入（png / webp / jpg / gif，
   单文件 ≤30 MB、单批 ≤200 MB，文件名清洗成小写 `[a-z0-9_-]` 并自动重名加 `-2`），
   可重命名（自动同步配置中对旧路径的引用）与删除（提示引用数与回退效果）。
   该写入能力依赖 Vite dev server 的 `/__assets/*` 中间件——请用「启动编辑器.bat」或 `npm run dev` 打开；
   构建后的静态 `dist/editor/` 只读，资源页会显示提示条。
   绑定位置：道具 / 敌人 / 心魔的图标列（`icon` 可填字形或 `art/` 图片）、资源页的骰面美术映射
   （`assets.diceFaces`，按语义类型 attack/defense/move/search/heal/crit/energy）、地图页选中格子的
   地块覆盖 `tile.art`、默认分件 `assets.overrides` 和敌人立绘 `assets.portraits`。旧草稿的自定义立绘和底图继续生效。

### 8.12 桃源内容维护

- 从地图列表切换当前地图。默认图 `taoyuan` 使用三个出发点与分阶用料，历史图 `map1` 仍可独立选择。格子 `label` 为地名，`waymark` 是本趟到过后才能显示的方向短签，`sign` 是到达时的说明。编辑备注 `note` 留给设计侧。`landmarks` 的两个位置需要分开验证，先看见线索并不意味着可沿它移动。真正可走的边取自 `links` 与门状态。
- 地图配置台显示原型。桃源的 `patrolRoutes` 每行代表一队，队内候选点用逗号分隔。在配置台用分号添加下一队。原型通过 `refId` 与 `enemyVariants` 抽取怪物。起点、传送点、关主和撤离点固定。无巡逻配置的旧地图仍按同区 `shuffleGroup` 重排。
- `expedition.ts` 在出发时确定持钥精英位置，再筛选普通队伍站位。`data/encounterSpacing.ts` 按 `encounterSpacing` 检查分区密度和跨区连续空地，包含可开的捷径。补位队只沿用普通敌人，守现有散箱或当地材料箱。本趟不重刷，抵达渡口即可撤离。
- 抵达交互与搜集独立。战后箱跟队，散箱优先原小区。胜利时发 `rewardRolls`，胜后搜集才按 `lootRolls` 开箱。绕行没有战后箱，回访不重复领。优先搜箱，再清掉地上物品，最后探查暗门。
- `data/keyLocks.ts` 与 `data/patrol.ts` 校验明锁。`keyGuard` 指向同区精英原型，一队只带一把对应钥匙，所有候选点都须无门可达。`state.keyGuard()` 从本趟的 `patrolSource` 找实际持钥者，领奖和提示共用。未配巡逻的旧地图仍校验门外三步范围。`data/migratePatrols.ts` 在主线、随机组与钥匙迁移后识别旧桃源布局。
- 敌人表可选预告招式 `signature`。填名称、首个回合 `at`、正整数间隔 `period` 和攻击／防御骰 `diceIds`。命中该回合时整组替换普通骰，强招也只认本次投出的有效骰面。预告范围由骰面求得，不预投。回合报告另存本次招式，先手击倒会记录未出手。
- 可选的 `signature.halfHp` 指定伏身骰池与变招间隔。双方存活且结算后首次到达半血时，下一轮改为伏身，其后第一轮起按新间隔出招。石狮为第 2、5、8 轮，仙鹤偶数轮出招，白虎初始为第 3、6、9 轮，伏身后每 2 轮一次。
- 装备填部位、阶数和流派后，从 `duel` 编译六面和技能。「流派」页配置名称、搜集偏好和介绍。「斗法与器灵」页管理玩家骰子、触发、颜色、品质和练功桩参数。新增技能要同时更新类型、校验、配置台、结算、装备说明和测试。
- `TileLootRoll.rotating` 用于回访特产，放在空地搜集列表最后，100% 可刷新、上限 1，库中只有一份分阶用料。其他条目单独给出上限，并增大格子总额度给特产留位。`localFind` 用出发前的累计趟数从走过的地区本趟入场的候选中轮换，随箱子移动，出发页不预报位置。库存以阶为单位，同阶多种素材只显示一笔。
- 可在装备池设置偏向流派或定向。偏向只重加权池中现有候选。战利品同时支持固定物品与指定库。精英钥匙一旦持有，`afterUnlock` 就指定后续战胜精英时替换的普通掉落。`exclusiveEventId` 限定物品只能由该事件发出。每条专属给出一条可重复领取的路径。
- 材料填 `refine` 和 `grade`。探索所得留在行囊，撤离后手动存入储物箱才进 `stock`。任务用料在目标完成时直接进 `stock`。地图 `useStock` 决定修行是否还需分阶用料，`upgradeDefs[].costs` 和 `needs` 按当前等级取值，`payUpgrade()` 复查余额与指定阶数，材料跨阶不可抵扣。
- 事件可以继续用固定 `refId`，或选 `eventPoolId`。指定池中按约定下集或重访、未读续集、未读首集、低访问次数短篇的次序处理。`after` 指向前集，同系列衔接。外传第一集需勾选 `sideStory` 并指定另一条系列的结局作为 `after`。每个结局至多开一条外传，解锁前见闻不展示这条线路。外传也可按原结局选项读取回顾。`recaps` 按前集选项序号取文案，改顺序须同步。每局记录已见池内事件。满足前置的未读章节和已读专属事件可约定一个，半途离开不取消，做出选择时兑现。选完就持久化，物品依旧要带出。若有检定则另记 `EventMemory.check` 的实得值和当时门槛，旧档不推断检定结果。选项可有气血或灵力代价、资源骰检定与失败反馈。概率由当前资源骰的实际面计算。`check.loanDieId` 可选配一枚同类资源骰，仅该次检定有效，预览和投掷共用 `checkDice`。`wearStyle` 限制已穿戴对应流派的一件装备，每篇至少留下一个无消耗无穿戴限制的选择。看过的流派短篇可从见闻展开重访。`localStories` 按当前地图各区奇遇点的并集去重，只统计无 `series` 的短篇。专属与流派篇取未读子集，和是否已成功撤离带走道具无关。点地点沿用选区，不改约定。
- 旧存档保留原有地图进度、储物箱与随身背包。新增字段 `stock`、`encounters` 缺失时取空字典，`focus`、`revisit` 允许没有取值。浏览器中已存在的有效配置草稿优先。验收随包配置请开独立浏览器上下文，保存自己的草稿再决定是否清除它。
- 变更后至少复查首次投骰与穿戴、完全格挡与破防、早期击杀、三把钥匙、隔路预告、满包、跨局续集、重访、升级、旧图与历史草稿，并验证错误前置与专属混入产出能被拦截。

---

### 8.13 主线、任务物品与地图

首次交回酱油前，`board.ts` 在 `dealContents` 完成后，按 `mainStory.errandRivals` 替换落在 `paths.errand` 上的指定普通敌人。匹配使用原敌人编号，替换只执行一次，不消耗随机数，不改变格子上的奖励条目。配置台「主线 → 路线」可选对应对手。

1. 在配置台「关卡 → 主线」选择地图。任务页可修改章名、标题、基础目标、回顾、灵钱数、用料阶数和数量，点地名跳到地图。剧情页改旁白、接话和按钮。路线页改地块顺序或精英所在区域，路标页改任务、路口、相邻格和旗字。改完看右栏校验，在临时档试玩，通过后导出定稿。任务条件以实际操作为准，基础目标会随持有物、机关和遭遇状态更新。
2. 随包数据在 `game.json → maps[].mainStory`，用稳定的地块编号关联 `sites`、`paths`、`signs`。无该字段的地图继续自由探索。调整地块时一并检查地标、门的方向、掉落库、随机组和各区起点。改动标题或地名不需要迁移进度。新增判定或修改任务编号时，同步更新 `data/story.ts`、`story.ts` 和存档迁移。
3. `main.ts` 在实际操作成功后调用 `storySignal`。到达剧情地块时，先处理挡路的战斗或奇遇。开箱和探索机关分别结算。地图只提前展示剧情地标和可走的方向。精英所在地点由门锁、任务和钥匙库给出。普通敌人和宝箱内容仍需本趟亲临才公开。
4. `finishStory` 在 `run.active` 清除前核对撤离与实物。酱油和最后带回的铁锅只记在本趟。锅盖是 `quest` 类型的独立实例，来自主动领取，占用实际格子，可放下再拾回。它不参与普通掉落、装备入库、修行用料或折算。不要与已有装备「不服锅盖」合并。
5. 存档 v15 在 `story.done`、`read`、`paid`、`readLock`、`lidAt` 之外增加 `story.rewarded`，按任务编号记已经发过的奖励。`storySignal('ready')` 只补发有完成记录且未领奖的条目。任务奖励写入 `materials` 和 `stock`。`keyring[地图编号]` 独立保存钥匙，`restoreKeyring()` 合并旧档的已开门、背包和仓库记录。v13～v15 手动档先在内存迁移，保留原槽直到玩家确认覆盖。
6. 回归时覆盖提前认锁和开门、满包收钥匙、绕行、死亡保留与禁止重复掉落、空手拿酱油、两条取盖路线、满包放下和失败补领、先打关主、同趟撤离、普通结局后补席、重看与跨版本手动读档。详见[行囊与精英钥匙](reports/taoyuan/行囊与精英钥匙.md)和[主线与地图联调](reports/taoyuan/主线与地图联调.md)。

---

## 9. 不变量与踩过的坑

### 9.1 硬性不变量（编号便于对话中引用）

1. **零运行时依赖**、纯前端、无后端；`dist/` 直接静态托管。
2. 逻辑层不 import 表现层；`render.ts` 不 import `ui.ts`；`ui.ts` 不 import `main.ts`。
3. 状态由 `G` 维护。数值、内容和地图集中在 `src/data/game.json`，`config.ts` 负责装配。
4. 固定地图从起点全图可达（自由连通图，无层级 / 推进方向约束）；每圈至少一个撤离点；
   所有 `refId` / `lootRolls[].poolId` / `lootPools[].entries` / `rewards` 引用有效（由 `validateConfig()` 守住）。
5. `observed` 和 `explored` 跨局保留地形，`visited` 只在本趟公开内容。对照检查主地图、小地图、路签、书桌进度、结算足迹、门和续集。
6. 移动两步制，动画 `onDone` 之后才写 `pendingMp`。
7. 骰面只有图标；`RollDieView` 必须带完整 `faces[6]` 与 `faceIndex`。
8. 立方体投骰定格时按实际落面读数。玩家跳过和自然结束应得到相同结果。
9. 整理时保留装备 `uid` 和堆内实物版本。食物与材料占格，装不下的留在原地。
10. `broughtUids` 只标记带入的装备，撤离时排除这些实例。食物出发时离库，成功撤离按实物带回。
11. 强制选择不允许 Esc 关闭。退出家具面板后焦点应回到房间。
12. 手动读档失败时保留当前进度。自动存档和手动槽均不保存进行中的战斗或地图会话。
13. 编辑器草稿只在 `localStorage`，**导出定稿**才进 `src/data/game.json`；游戏启动时优先读草稿、草稿有错则回退随包配置。
14. 每次抽取必须能追溯到显式引用的库。敌人、地形和连接由地图指定。

### 9.2 历史 bug 表（都修过了，别再踩）

| 现象 | 根因 | 现在的防线 |
|---|---|---|
| 验证脚本读到的状态和页面不一致 | Vite HMR 后动态 `import()` 拿到**另一份模块实例** | 用 `window.__MISTFALL__*` 调试句柄，不动态 import 源码 |
| 外圈 / Boss 门走不到 | 随机墙切断了连线 | 地图固定化后由 `validateConfig()` 的 BFS 可达性守住（8.6）；无层级 / 出入边约束 |
| 幽灵越打越肉 | HP 随玩家 `maxHp` 等比放大 | `GhostDef.hpCap` 限制生命，`diceCap` 限制成长骰数量 |
| 前期连续战斗致死 | 敌人配置与装备成长不匹配 | 检查敌方血量、骰池、基础骰替换、初始装备和修行等级与胜利回血 |
| 编辑器「清除草稿」后改动还在 | `defaultConfig()` 直接返回随包 JSON 对象引用，编辑器 mutate 污染了默认对象 | `defaultConfig()` 每次返回深拷贝；`resetDraft()` 不再立刻 `touch()` 写回草稿 |
| 配置台「＋ 格子」新格压在旧格上 | 只按 `col+1 / 同 row` 放，未查空位 | 从目标列起找第一个空闲 `(col, row)`，最多向后找 5 列 |
| 撤离后装备被复制 | 出发和结算重复保留同一实物 | 检查 `launchInventory()` 是否取走实际带入的 UID、`settleInventory()` 是否仅执行一次 |
| 撤退后敌人反复卡死单线路 | 每次进入都强制再战 | `BoardTile.fled` + 绕开判定（Boss 除外） |
| 满包时搜集队列全卡住 | 一件大件放不下就 break | `collectReadyLoot()` 遍历全部 `loot` 条目，按 `count` 逐件发，放不下的件数 push 回 `remaining` 继续处理 |
| 迷雾太黑 / 远处记忆太暗 | 雾块与已探索格配色 | `drawTile()` 三态分别绘制 |
| 掷骰动画「强行切结果」 | 分段缓动 + JS 定时全量替换 + 二次弹跳 | 单条减速曲线 + `animationend` 逐颗 reveal（7 节） |
| 3D 骰子被压成平面 | 在 3D 上下文里用 `filter` | 各面明暗一律用 `background` 渐变，**不用 `filter`** |
| 骰子停下后标题和骰子挤在一起 | `.roll-dice` 间距不足 | 调过 `gap` / `min-height` |
| 家具标签与画面错位 | 背景图和点击区域使用了不同的宽高比断点 | 对照 `ui/room.ts` 的图片选择条件和 `styles/room.css` 的媒体查询，分别验证家具中心和标签 |
| 动画期间输入串台 | 点击穿透到下层按钮 | `ui.ts: onClick` 在 `isRolling()` 时吞掉绝大多数 `data-act` |
| 战斗 d12 检查时机不对 | 验证脚本在投骰前就断言 | 检查移到投骰后 |
| 窄屏小地图标题换行 | 标题栏内容过多 | 小窗标题只放当前区域名和展开图标，控制与图例放在大图下方 |
| 日志浮窗压住底部横条 | 初始定位在右下 | 挪到左侧中部 `(16,140)`，实测与四个关键 UI 零重叠 |
| B 站视频无法逐帧复刻 | 只能取到标题 / 简介 | 按「微信摇骰子表情包」的效果自行实现，未逐帧照搬 |

### 9.3 旧资源

旧图仍可在资源库中查看。运行时跳过原先十张格图及默认主角、默认背景的旧引用。交接目录和增补图集在配置台受到保护。自定义图片可在资源库中管理。

### 9.4 明确的「不要做」清单

- ❌ 不要把玩法逻辑写进 `ui.ts` / `render.ts`（表现层只负责显示和收集意图）。
- ❌ 不要手改 `dist/`，它永远由 `npm run build` 生成。
- ❌ 不要在 3D 骰子链路上用 `filter`（会破坏 `preserve-3d`）。
- ❌ 不要给棋盘加「随机墙 / 随机断路」而不补连通性兜底。
- ❌ 不要引入 `filter: none` 之类全局改动去"修"某个视觉问题。
- ❌ 不要为了"更完整"擅自把第 11 节的简化项当成 bug 修掉。
- ❌ 新增 DOM 文案时不要直接拼接未转义字符串。使用 `ui/shared.ts` 的 `esc()`。
- ❌ 不要把数值 / 内容写回 `config.ts` 里"图省事"；配置台与 `game.json` 是唯一入口。
- ❌ 禁止跨池抽取或临时生成地图连接。池内抽样与前置规则见 8.12。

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
| `window.__MISTFALL_SKIP_WALK__` / `window.__MISTFALL_SKIP_BATTLE__` | 分别结束落脚和战斗演出 |

### 10.4 检查清单

- [ ] `tsc --noEmit` 无报错；`npm run build` 成功
- [ ] 浏览器控制台零 JS 报错
- [ ] 新档完整播放或跳过开场后直接飞入地图，落地后接差事，刷新后直达房间。验证图标自动隐藏、重播、声音开关、视频加载失败和旧档迁移。
- [ ] 横屏、方屏和竖屏检查五个常驻入口、小灶与经卷架的四种解锁组合。检查储物箱双向拖放、换小包、跨趟穿戴、死亡丢失、材料入仓和旧档载入。床边读档后家具、装备和书桌任务跟随存档。
- [ ] 从房门选择地点，进图投骰、选方向、搜集、战斗、撤退或绕行，撤离结算后回房间，修行后再次出发。
- [ ] 从房间、书桌和经卷架打开修行。点远期绳结仅预览，确认一次只升一重，回到小筑后装饰同步。检查手动读档能从满修恢复到早期造型。
- [ ] 首次获得金装显示器灵修行分支。开首槽、献祭、装配和读档。检查同款防重、死亡保留与四类器灵骰。练功桩连点、条件不足、落败重试、唯一红装与死亡丢失均需覆盖。
- [ ] 六面与落点一致。双方挡下、穿透、未受攻击和击杀未反击都能分辨。
- [ ] 气血灵力随数值变化。小地图、行路图、底部栏和音效开关可用。拖动、缩放、定位和关闭大图不消耗行动。
- [ ] 条件按钮：离屏才出现「回到自身」、撤离点才出现「撤离」、局外不显示背包按钮
- [ ] 760×640 窄屏无溢出、无重叠
- [ ] 工程目录无临时脚本 / 截图残留（`.gitignore` 已列常见前缀）

### 10.5 配置台检查清单

- [ ] `/editor/index.html` 的画布节点数等于当前地图格子数。检查门、地块预览、配置校验和内部名称、备注的可见范围。
- [ ] 顶部 / 左侧轴带每个行列间隙都有小 ＋，点击后坐标顺移、连线与门不变；空白处拖框可多选，拖选中格整组移动；把格子拖出最下面一行会自动追加行
- [ ] 点格子出属性面板；改 `kind` 后 `refId` 下拉跟着换；加 / 删搜集库引用、改概率 / 是否刷新 / 上限 / 箱级 / 抽取次数、加 / 删门与材料消耗行、改门的通行提示、拖拽改列 / 行都生效
- [ ] 门上配了「通行提示」后，投移动骰选被挡方向（画布 / 方向键 / 数字键 / 托盘按钮）会弹出该文案；留空只给短提示；弹窗里可直接开门，开门后方向变为可移动
- [ ] `npm run simulate:home -- 2048 --compare` 比较出金门槛，`npm run simulate:duels -- 600` 复测路线，`npm run simulate:schools -- 2048` 对照八支同装关主与练功桩。
- [ ] 运行 `npm test` 的九组测试。手测开箱自选骰、暗门整组重骰、满包拾回。对照预览和逐击攻守，验证练剑只加一段、退神免溢出。
- [ ] 选中单格右上角出现 ＋，点它再点目标格即双向连线（Esc / 点自身可取消）；点连线可选中高亮，按 Delete 后两端 links 与门一起消失
- [ ] 内容表（道具 / 骰子 / 颜色预设 / 斗法与器灵 / 怪物招式 / 敌人 / 心魔 / 事件 / 流派 / 全局）可编辑，改动即时写 `localStorage` 草稿且状态变「未导出」
- [ ] 内容表页主区不整体滚动；横滚条与常驻自绘滑块固定在视口底部、任何滚动位置都能直接拖；表头吸顶、id 列冻结；Shift + 滚轮可横滑；增删行后横纵位置保留
- [ ] 骰子页每枚 6 面都能改图标 + 预设颜色；颜色预设新增后立刻出现在骰面下拉里；装备 / 敌人的 `diceIds` 可填多个 id
- [ ] 怪物招式页条件树能切换 无条件 / 图标 / 颜色 / 与 / 或 / 非，能包组、加减子条件；效果公式能加项、切数值 / 图标数 / 颜色数与 ＋ − × ÷，下方实时显示公式文案
- [ ] Ctrl+F 激活顶栏搜索；模糊搜 id / 中文名，定义与引用结果全部列出；点结果切到对应页并高亮行 / 选中地图格子；Esc 关闭
- [ ] 中文 id 可写入草稿、不触发校验错误、可被搜索；只有 `.` 空格 `|` `>` 引号等字符会出「id 规范」提醒
- [ ] 「导出定稿」下载 `game.json`；带校验错误时拒绝导出；「清除草稿」能回到随包默认；「清除游戏存档」二次确认后删掉 `mistfall-save-v1` 且保留草稿进度和手动存档
- [ ] 「▶ 试玩」读到草稿。两次进图的地块 ID、坐标、连线、门和关主一致。用多次出发验证随机组出现不同内容。回头走不重抽，未落地不能通过问号、图标、按钮或提示读出结果。
- [ ] 草稿里制造一个错误引用，游戏页应回退到随包配置并在控制台告警，而不是崩溃

---

## 11. 已知简化（**不是 bug**，Jam 之后再做）

| 项 | 现状 | 后续方向 |
|---|---|---|
| 真实异步 PVP | **没有后端**。用配置化的「心魔」代替：`GhostDef` 的强度匹配系数 + 硬上限 + 固定构筑，玩家仍需针对它做决策 | 快照上传 / 匹配换成 Supabase 或 Cloudflare Workers |
| `道具.xlsx` | 仓库里有这个文件，**未接入**，只是原始策划资料（内容已迁入 `game.json: items`） | 需要时作为配置台导入的数据源 |
| 配置台 | 纯前端独立页，草稿存 `localStorage`，导出靠下载 / File System Access | 若要做多人协作配置，再考虑后端 |
| 美术 / 音效 | 桃源纸片图集、场景与图标，Web Audio 合成音效支持开关 | 维护路径与资源覆盖见第 4 节 |
| 移动端 | 只在 `@media (max-width: 760px)` 保证不溢出 / 不重叠，**未专门适配触屏** | 真机适配、指针事件与手势 |
| 平衡 | 按版本记录在 `reports/taoyuan/` | 改动后复查固定路线和随机样本 |
| 存档 | `localStorage`，无云同步、无账号 | 同上，随后端一起做 |
| 净化 / 提纯链条 | 目前只体现在道具命名与「提纯祭坛」事件里，**没有独立的链条玩法** | 这是概念源头，Jam 竖切未展开 |

---

## 12. 版本演进（理解设计是怎么收敛的）

| 版本或日期 | 改动 | 触发来源 |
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
| `0.20.0-taoyuan` | 桃源纸片、逐次防守反馈、营地分区、输入锁和保险来源修复 | 交接手册与本轮需求 |
| `0.21.0-taoyuan-content` | 存档 v11、三地路线、八支流派、分阶修行、前后集与专属装备、配置台校验 | 野外留空、预告回收、成长与连续剧 |
| `0.21.1-waymarks` | 投骰路签、桥板与隔水标记、搜齐回顾和真实补给读数 | 第一轮桃溪实测 |
| `0.21.2-packing` | 行前试排、留营清单、优先带入与整理腾位 | 第二轮跨区装包实测 |
| `0.21.3-synergy` | 配套心法按件数增加档位，流派与心法面板显示四档实值。调整接招与消散文字位置。 | 第三轮混搭实走与同骰序对照 |
| `0.21.4-forecast` | 三名关主有预告招式、独立整组骰与出招表。控制心法按封印数加攻。 | 第四轮跨流派复测 |
| `0.21.5-journal` | 见闻可约下一集或重访专属，回看已选结局与检定，结算列出本趟故事。 | 第五轮风口双线与空袋回程 |
| `0.21.6-encounters` | 新增八支流派各一篇三选一短篇，借骰检定、实际回复量与短篇重访。桃源共 44 篇、97 项选择。 | 第六轮徒手与成型配装实测 |
| `0.21.7-fitting` | 仓库分款筛选与同栏替换，营地预演每栏首件，局内比较实际穿戴和骰面 | 第七轮实测。41 件库存找鞋要滚四屏，同一双鞋营地与实战蓄劲相差 8 点。 |
| `0.21.8-training` | 修行加伤上限按地图配置，展示实得加成、出发气血和心法容量，保留追投与暴击 | 第八轮实测。满配连击过早跳过白虎的接招阶段。 |
| `0.21.9-collection` | 按已知产地查看八流派装备，撤离对比各栏最高阶并可直达仓库 | 第九轮实测。缺武器和饰品时只能靠自己记住产地。 |
| `0.21.10-forge` | 96 条普通装备升阶，仓库和保险库共用逐件确认，新旧骰面对看，价目可配置 | 第十轮实测。桃溪两次鞋池合计仅 12.1% 得到指定二阶鞋。 |
| `0.21.11-return` | 六条末段返程路签，撤离提示未使用钥匙，免费暗门显示已知去向 | 第十一轮实测。云桥已能拿哨，仍容易在回仓前两步直接撤离。 |
| `0.21.12-branches` | 连续剧前情解锁 24 条选择。已读前集可以重约，原选择编号保留。 | 第十二轮茶社双路线实测 |
| `0.21.13-haul` | 撤离点与行囊按实例清点新收获，天梯口、桥头写明跨区与下趟落点，已胜关主改签。 | 第十三轮跨区实测 |
| `0.21.14-sentries` | 夜班鼓亭、碑林、点名处的守卫加入预告招式，可见路牌按真实倍率显示范围。 | 第十四轮取宝支路实测 |
| `0.21.15-icons` | 19 件随身物品使用独立图标，配置台按名称预览，修行、行囊与结算同形。 | 第十五轮小格识别实测 |
| `0.21.16-footprints` | 营地足迹沿已走过的公开通路提示下一格，地图空心点与结算同步首次到达。 | 第十六轮补访支路 |
| `0.21.17-sidestories` | 鲤鱼和追面完结后可从灵台向桃溪追两条外传，6 集、24 个选择与两件专属行囊。 | 第十七轮全图后重游 |
| `0.21.18-guardlog` | 胜负与胜利日志显示累计抵挡，战报先看双方逐轮起盾、吸收、余盾及反击，再看骰池和实投。 | 第十八轮白虎全挡与短屏实测 |
| `0.21.19-specialties` | 已走过的旧路轮换三种地方特产，营地提示地点，现场显示一投到手概率，用料按阶汇总。 | 第十九轮两种行囊同路比较 |
| `0.21.20-touch` | 触屏从物品详情放下，窄屏搜集卡分行，小地图外的掉落提示不再截选路操作。 | 第二十轮 320 宽触控与铃锁仓回访 |
| `0.21.21-localstories` | 见闻按地图统计各区短篇。未读中标出专属篇与流派篇，点已开放地点回出发准备页。 | 第二十一轮走遍地图后仍缺三件专属 |
| `0.21.22-saves` | 配置缺失在仓装备或能力时只试玩标签页副本，随包入口可保留编辑器草稿直接进入。 | 第二十二轮新旧配置交叉回归 |
| `0.21.23-static` | 随包版按页面基准解析营地和战场背景，静态配置台可直接浏览内置图集。 | 第二十三轮生产文件验证 |
| `0.21.24-references` | 配置台区分内置分件和显式配置引用数，避免将默认背景标成闲置。 | 第二十四轮营地和资源页对照 |
| `0.21.25-search` | 地块默认搜集并可切换移动，搜到才揭晓物品，行囊按实际占用显示单色进度条。存档 v12 记录实搜产地。 | 移动与搜集入口、行囊显示反馈 |
| `0.21.26-treasure` | 放大朱漆宝箱，增加探身翻找、投骰、举起六色光球的动作，获得提示移到场景中央。 | 搜集动作与奖励反馈 |
| `0.22.0-chests` | 地区限制原款，3 / 5 / 7 骰按最终命中数生成六档品质，支持选择重骰。低级箱原地翻找，中高级箱特写。 | 前期红品只用本地原款 |
| `0.22.1-battle-ui` | 精简斗法开场、按钮和重复提示。流派按装备件数显示，战报保留触发来源，场上分开显示起盾、抵挡、失血和余盾。 | 当值小灯截图与多流派短屏复测 |
| `0.22.2-weapons` | 小剑仙按武器栏流派切换待机、投骰、跃步、格挡、蓄势、出手和受击。见[动作图集和回放](美术资源/人物/小剑仙-四流派动作/生成记录.md)。 | 横竖屏换装、全挡、破盾和跳过 |
| `0.23.0-combat-reroll` | 战斗开始横幅、自动投骰与旧版回合小结。默认撤退和战斗，选骰才出现重投。好事成双每场多 1 次，神仙替班每次重投当轮加 2 盾。 | 多选、跨轮、换战、追投、跳过演出与原结算对照 |
| `0.23.1-dual-roll` | 左右同时投骰，上攻下守，交手时逐点格挡与失血。守卫、关主、旅人和强招均由实际骰面决定攻守。 | 桃源普通与强招骰池、旧草稿转换、封印、重投、击倒与横竖屏回放 |
| `0.23.2-dice-faces` | 交手沿用攻守原骰，词条加成在起盾和战报中展示。主操作居中，撤退移到右下角并改红，跳过移至左下。 | 旅人战中两枚剑面加锋锐被画成四枚骰子，撤退与战斗并排容易误触。 |
| `0.24.0-expedition` | 桃源分区重排宝箱、怪物、旅人和奇遇。只跨局记地形，落脚后才揭晓本趟内容。宝箱用搜集骰图标配数量。 | [随机探索与地形记忆](reports/taoyuan/随机探索与地形记忆.md) |
| `0.25.0-momentum` | 移动力留存与补投、行囊红点、骰面优先的详情、装备逐阶加骰和敌方重新配装。 | [行囊、连续移动与战斗骰成长](reports/taoyuan/行囊与连续移动.md) |
| `0.25.1-move-hud` | 原位显示移动力，补投、搜集保留余点，放大未探索地块的问号。 | [按钮显示与实测](reports/taoyuan/行囊与连续移动.md#按钮上的移动力) |
| `0.25.2-rewards` | 精简战斗结算。获得提示增加停留下限、点击退场和上飘动效。 | [战后与奖励验证](reports/taoyuan/行路图与奖励反馈.md#领奖时间) |
| `0.25.3-atlas` | 选路提示改用移动图标、费用与门锁。小地图可展开为行路图，移除日志入口与骰数。 | [行路图与选路验证](reports/taoyuan/行路图与奖励反馈.md) |
| `0.25.4-move-display` | 移动力常驻主按钮上方，删除地名和门状态底卡，跟随镜头为下方捷径留出选路空间。 | [移动力显示与路口实测](reports/taoyuan/行囊与连续移动.md#主按钮上方的移动力) |
| 2026-12-21 | 漫画开场与桃源小筑上线，存档升至 v13。移除初始问答、词条、游戏内重置和 `src/spec.ts`。 | 开场、家具交互和手动存读档 |
| 2026-12-21 | 精简出发面板，搜集偏好移至储物箱。书桌的探索链接直接选择对应地区。 | 房门与书桌分工 |
| 2026-12-21 | [主线任务大纲](设计文档/主线任务大纲.md)接入桃源。新增伞下渡、分支取盖、结局和配置台主线页，存档升至 v14。 | [主线与地图联调](reports/taoyuan/主线与地图联调.md) |
| 2026-12-22 | 行囊、仓库、脚下物品支持拖放。武器外观跟随穿戴，任务显示并发放回报，精英钥匙独立保存。存档 v15。 | [行囊与精英钥匙](reports/taoyuan/行囊与精英钥匙.md) |
| 存档 v16 | 六项修行、四阶材料与关主奖励。取消装备升阶，加入备餐、物品堆叠、整组翻找、后两区分段路费及当趟折返。 | [局外养成第七版](设计文档/局外养成第七版.md) |
| 存档 v17 | 穿戴跨趟保留，死亡丢失随身物品。材料手动存入才结算。小灶与经卷架在修行中解锁。 | [桃源小筑的家具入口](开场、家园与战斗表现设计决策记录.md) |
| 存档 v18 | 桃丝富余后可学备餐，云桥起战胜可领悟敌方心法，首门免费开槽，三关气血微调。 | [局外养成第八版](设计文档/局外养成第八版.md) |
| 存档 v19 | 四部位独立技能、白蓝金与彩蛋红装、金装献祭、战斗和搜集骰池重构。 | [斗法与器灵首版](reports/taoyuan/斗法与器灵-首版/数值与验证.md) |

**规律**：几乎每次大改都是「玩家感受」层面的反馈，而不是功能缺失。
新增功能前先核对本轮目标和实际入口。

---

## 13. 交付与协作约定

### 13.1 改动后同步

1. 在对应面板更新操作提示，核对实际配置与功能。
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
> 数值、内容与固定地图在 `src/data/game.json`。入口见 `main.ts` 和 `ui/`，维护方式见本文。
> 逻辑层不许碰表现层、池内随机要有明确的配置来源，地图不许断路，移动必须两步，骰子必须自然停稳后才显图标；
> 编辑器草稿只在浏览器本地，导出定稿才进仓库。改完检查类型、构建和浏览器流程，再同步文档。
