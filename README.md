# Piggy Doru

<img src="piggy-doru/assets/piggy.svg" width="220" alt="卷尾小猪">

给这只卷尾小猪换装的 AI skill。给 AI 一张参考图或一段描述，它会用纯 SVG 画出穿搭、配饰和动作，导出矢量图、透明 PNG 或 GIF。不需要生图模型。

## 需要什么

- 一个支持 skill、能读写文件和运行命令的 AI 工具，例如 Claude Code 或 Codex。要参考图片时，模型得能看图。
- [Node.js](https://nodejs.org/) 22。

## 安装

1. 下载最新的 [`piggy-doru.zip`](https://github.com/kimilime/piggy-doru/releases/latest/download/piggy-doru.zip) 并解压，得到 `piggy-doru` 文件夹。
2. 把整个文件夹放进工具的 skills 目录。Claude Code 是 `~/.claude/skills/`，Windows 上是 `C:\Users\你的用户名\.claude\skills\`。其他工具请查它的说明。
3. 在放好的文件夹里安装依赖：

   ```sh
   cd ~/.claude/skills/piggy-doru
   npm ci
   ```

4. 重新打开工具，让它读到新的 skill。

放好后，`SKILL.md` 应该在 `skills/piggy-doru/SKILL.md`，中间不要多套一层文件夹。更新时先删掉旧文件夹，再重复上面的步骤。

## 使用

直接跟 AI 说想要什么，附上图片更好：

> 用 piggy-doru，参考这张照片给小猪换装。

> 用 piggy-doru 画一只穿黄色雨衣、戴渔夫帽的小猪，要透明底 PNG。

> 用 piggy-doru 给刚才那只做一个走路的 GIF。

在 Claude Code 里也可以输入 `/piggy-doru`，后面写要求。

几个小提示：

- **参考图：** 全身照看整体，再加一两张近景看细节，效果更好。
- **重点：** 有一定要保留的部件就直接说，例如“帽子和披风必须有”。没说的细节，AI 会为了小猪好看做取舍。
- **动作：** 默认只出静态图，要动图得说明。自带眨眼、待机、行走和跳跃，其他动作可以描述给 AI，让它另写动画。
- **修改：** 告诉 AI 哪里不对就行，它会在 `design.svg` 上继续改。

## 会得到什么

| 文件 | 用途 |
| --- | --- |
| `design.svg` | 衣服的设计源文件，以后修改用它 |
| `名字.svg` | 穿好衣服的小猪，矢量图 |
| `名字.png` | 透明底图片，可以做贴纸 |
| `名字-check.png` | 验收图：白底、深底、剪影、小尺寸和动作关键帧，给 AI 检查用 |
| `名字-动作.gif` | 白底动图，只在要求动画时生成 |
| `名字-动作.svg` | 矢量动图，用浏览器打开播放 |

## 不用 AI，直接渲染

已经有 `design.svg` 时，可以在 skill 文件夹里自己运行：

```sh
node scripts/render.mjs 路径/design.svg still 输出目录/名字
```

`still` 可以换成 `blink`（眨眼）、`idle`（待机）、`walk`（行走）或 `jump`（跳跃）。把 `design.svg` 的路径换成 `bare`，会得到没穿衣服的原始小猪。

## 参与开发

| 目录 | 内容 |
| --- | --- |
| `piggy-doru/` | skill 本体 |
| `tests/` | 自动检查，`placement/` 里是用来回归的穿搭案例 |
| `tools/` | 重新生成结构图、灰块示例和灰块测试案例 |

```sh
npm ci --prefix piggy-doru
node tests/run.mjs
```

改了 `assets/piggy.svg` 或 `assets/anatomy.svg` 后，运行 `node tools/figures.mjs` 更新参考图。

发布新版本时，先提交并推送，再打包并挂到新的 Release，把 `新版本号` 换成实际的号码：

```sh
git archive --format=zip --output=piggy-doru.zip HEAD piggy-doru
gh release create 新版本号 piggy-doru.zip
```
