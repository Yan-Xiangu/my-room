# 改成自己的

- 电脑里的项目、音乐、标题：`src/config.ts`
- 家具：`src/furniture.ts`，电脑桌：`src/computer.ts`，阳台：`src/balcony.ts`，走廊：`src/hall.ts`，电梯：`src/lift.ts`，1 楼大堂和 2・3 楼走廊：`src/floors.ts`
- 厨房电器：`src/appliances.ts`，冰箱里的食物包装和配色：`src/pantry.ts`，房间里各种东西的动作：`src/chores.ts`
- 卫生间：`src/bath.ts`，水和蒸汽：`src/water.ts`，镜子：`src/mirror.ts`
- 邻居的三间房：`src/units.ts`，里面的画、照片、地图：`src/pictures.ts`，门锁和机关：`src/neighbours.ts`
- 衣服、被子、靠垫的形状：`scripts/drape.mjs`（布料模拟），颜色和摆放在各家具文件里
- 桌上的小物件：`src/deskware.ts`，副屏内容：`src/editor.ts`，主屏壁纸：`src/wallpaper.ts`，书名：`src/books.ts`
- 401 的画家：`src/painter.ts`（姿势、作画动作、视线、口型）、`src/studio.ts`（对话选项、对换画和关灯的反应，中文字幕直接写在里面）、`src/acting.ts`（每句台词的神情和视线）、`voice-sources/painter/ja.json`（日语台词和读音）
- 妹妹（20 岁，平时在床上看书，可以叫她站起来）：`src/reader.ts`（姿势、视线、表情、手势）、`src/talk.ts`（对话选项、对房间里各种事情的反应）、`src/daily.ts`（日常的路线、步骤和间隔）、`src/lines.json`（中文字幕）、`voice-sources/ja.json`（日语台词和读音）。模型有银紫和墨紫两种配色，在 `src/config.ts` 的 `look` 里选，网址加 `?look=nocturne` 可临时切换。模型的处理步骤见 [design.md](design.md)
- 第一天（试玩）：`src/days/`。六件事、问题和回答在 `memory.ts`，白天的安排在 `day.ts`，晚上在 `door.ts`
- 第一夜：`src/night/`。谁是假的、守则和问答在 `case.ts`，场面的先后和台词在 `night.ts`，它的走法和速度在 `hunter.ts`，样子在 `thing.ts`，声音在 `dread.ts`，照片和画在 `prints.ts`，界面在 `page.ts`，专用语音的字幕在 `lines.json`，日语原文在 `voice-sources/night/`
- 尺寸和灯位：`src/layout.ts`

改了家具、尺寸或灯位后执行 `npm run bake` 重新计算间接光（约 10 分钟，需要本机安装 Chrome）。只改 `config.ts` 不需要。

改了 `scripts/drape.mjs` 后先执行 `npm run drape`（约 1 分钟），再执行 `npm run bake`。

## 检查和截图

`npm run profile` 解除帧率上限，测各场景的真实耗时和贴图显存（`size=2560x1440` 换分辨率，`only=走廊` 只测部分场景）。

`node scripts/walk.mjs` 几秒内检查走路的速度、步频、镜头和碰撞，不需要打开画面。

`npm run check` 用真实按键跑一遍日常模式的全部交互，`npm run check:night` 跑第一夜的各个场面和四种结局（后面加 `-- logic`、`-- scenes`、`-- pacing`、`-- voices`、`-- hushes`、`-- haunts`、`-- omens`、`-- gazes`、`-- endings` 只跑一部分），`npm run shots` 输出各角度截图到 `previews/`，`node scripts/closeup.mjs all` 输出近景特写。`npm run check:days` 检查“第一天”：规则模拟一万局，再用真实按键走完白天、问话和四种结局（后面加 `-- logic`、`-- day`、`-- night`、`-- ask`、`-- ends` 只跑一部分）。`node scripts/bath.mjs` 和 `node scripts/units.mjs` 分别拍卫生间和邻居的房间，`node scripts/home.mjs` 拍厨房、窗帘、相机等交互，`node scripts/floors.mjs` 拍电梯轿厢和 1〜3 楼（含夜景、雨天和门缝灯光）。`node scripts/budget.mjs` 用生产构建量启动各阶段耗时、下载量、显存和第一次去各楼层的卡顿，结果另存到 `previews/budget.json`，加细节前后可以对比。
