# 我的房间

在浏览器里走进东京的一间公寓。白天，这里有晒进来的太阳、床上看书的妹妹和走廊尽头的邻居；到了晚上，有人敲门，声音和她一模一样。

**[▶ 在线试玩](https://yan-xiangu.github.io/my-room/)**，不用安装。请用电脑上最新版的 Chrome 或 Edge 打开，第一次要下载约 35 MB，再准备半分钟左右的画面，之后会快很多。建议戴耳机。

[![下午的房间](docs/images/room.jpg)](https://yan-xiangu.github.io/my-room/)

第一人称 3D 小游戏，用 Three.js 和 WebGPU 写成。家具、天气、音乐和音效都由代码生成。人物说日语，配中文字幕，**语音由 AI 生成**。

## 在本机运行

需要 Node.js 22.12 以上，以及支持 WebGPU 的桌面浏览器（新版 Chrome 或 Edge）。

```sh
git clone https://github.com/Yan-Xiangu/my-room.git
cd my-room
npm install
npm run dev
```

然后打开 <http://localhost:5327>。

## 三种玩法

| 模式 | 内容 | 时长 |
|---|---|---|
| **进屋** | 日常模式，没有目标。和妹妹、画家聊天，换天气，坐电梯，上天台 | 随意 |
| **第一夜** | 恐怖模式。妹妹和画家有一个不是人，天亮前找出是谁 | 约 12 分钟 |
| **第一天**（试玩） | 白天和妹妹相处，晚上门里门外各有一个她，靠白天的记忆认出真的 | 约 13 分钟 |

两个恐怖模式里有突然的巨响、追逐、扭曲的人体和闪烁的灯光，没有血腥画面。开始前可以把惊吓强度调成“减弱”。建议戴耳机。

| | |
|---|---|
| ![妹妹在床上看书](docs/images/reader.jpg) | ![夜里的天台](docs/images/roof.jpg) |
| ![电梯自己上来了](docs/images/lift.jpg) | ![从猫眼往外看](docs/images/peephole.jpg) |

## 按键

| 按键 | 作用 |
|---|---|
| WASD / 鼠标 | 走动 / 环顾，按住 Shift 加快 |
| E | 坐下、开关门、拿东西、和人说话 |
| 1 – 5 | 选择要说的话 |
| Z / 滚轮 | 放大查看 |
| C / M | 蹲下 / 静音 |
| T / R / G | 黄昏和夜晚 / 换天气 / 天空事件（仅日常） |
| F / Tab / 空格 | 手电 / 笔记或守则 / 屏住呼吸（仅恐怖模式的夜里） |

屋里能做的事和两个恐怖模式的规则见 [玩法说明](docs/guide.md)，里面有剧透。

## 开发

| 命令 | 作用 |
|---|---|
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 类型检查并构建到 `dist/` |
| `npm run check` | 用真实按键检查日常模式 |
| `npm run check:night` | 检查第一夜 |
| `npm run check:days` | 检查第一天 |
| `npm run bake` | 改了家具、尺寸或灯位后，重新计算间接光（约 10 分钟） |
| `npm run shots` | 输出各角度截图到 `previews/` |

检查、烘焙和截图需要本机装有 Chrome。

```
src/          日常模式：房间、走廊、楼层、人物、天气
src/night/    第一夜
src/days/     第一天
scripts/      检查、烘焙、截图
public/       运行时用到的模型、贴图、光照和语音
docs/         文档
```

- [改成自己的](docs/customize.md)：每样东西在哪个文件里改，以及更多检查命令
- [结构说明](docs/design.md)：渲染、光照、人物和两个恐怖模式的做法

推送到 `main` 后，GitHub Actions 会自动构建并更新在线试玩版。

## 授权

代码用 [MIT](LICENSE) 授权，基于 [norio/tokyo-platform](https://github.com/norio/tokyo-platform)。

**人物模型和语音不在 MIT 范围内。** 模型来自 VRoid 官方示例，有单独的使用条件；语音由 AI 生成（火山引擎豆包语音），使用时请保留“AI 生成”的标识，也不要直接用于正式商业运营。再次发布或商用前，请先看 [来源与素材](CREDITS.md)。
