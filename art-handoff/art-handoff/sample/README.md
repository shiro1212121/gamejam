# 桃源样片复查

直接观看 ../reference/taoyuan.mp4 即可。这个目录是独立的 Node.js 样片工具，和游戏工程分开使用。画面脚本只调整了外部素材路径，音乐脚本补了输出文件夹创建。以下命令都在 sample 目录执行。

## 复查画面

安装 Node.js 22 或 24 后，运行 `npm install`，再运行 `npm run stills`，会在 shots 生成 10 张预览。单独查一个时间点可用 `node motion.cjs proof 15.3`。终端命令支持小数秒。首次安装依赖需要联网。系统字体不存在时使用 font 里的 Noto CJK 字体子集，许可见同目录 LICENSE.txt。字库只覆盖样片用字。

## 复现动画

让 FFmpeg 可通过命令行调用并支持 libx264，再执行 `npm run video`。这个命令重画全片，配入 ../reference/mix.wav，写入 final/preview.mp4。原参考片分段编码，完整重渲的压缩结果可能略有差异。重复运行会替换 sample 中同名预览，不改 reference 中的成片。音频附有原生成脚本，另装 Python、NumPy 和 SciPy，执行 `python music.py` 可得到 work/mix.wav。重渲视频默认仍使用 reference 里的原混音。

## 查找对应实现

- 地块与图标可查 motion.cjs 的 boardTile、tile、chest、ring、bag、stair、fieldHUD。
- 角色可查 showFighter、girl、tiger 和 flip.cjs 的 paper。g0、t0 是运行时索引，对应 girl.png 和 tiger.png。
- 翻滚可查 dice.cjs 的 drawDie，输入包含结果面、阵营、投掷后经过的秒数和姿态种子。种子只控制演出。绘制器有未在成片正面使用的符号分支，勿据此新增玩法。
- 斗法演出可查 duelDice、plate、strike、settle。人物、数字和投骰结果是按样片秒数编排的。落地时让本地游戏的真实状态驱动它们。
- 本目录不含游戏实现、旧游戏素材、第三方游戏截图或参考视频。图像素材清单与锚点见 ../assets.json。
