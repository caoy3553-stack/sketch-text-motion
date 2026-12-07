# sketch-text-motion · 手写文字动画

把口播中的关键词，做成浅蓝底、中文手写字、细箭头逐步展开的动画。适合讲解视频里的短动画插入，也可以作为 PPT 风格的动态画面。

这是一个可供 Codex 等支持 `SKILL.md` 的智能体调用的技能，同时提供独立命令行渲染器。动画在本机生成，无需付费 API。默认使用可分发的小赖体；自己的录音、字体和文案均可替换。

![三种文字关系的示例](assets/demo-preview.png)

[查看 14 秒示例视频](assets/demo.mp4)

## 安装与使用

需要 **Node.js 20 或更新版本**。导出 MP4 还需要 [FFmpeg](https://ffmpeg.org/download.html) 在 PATH 中；只生成 PNG 预览则无需 FFmpeg。

下载本仓库后，在仓库目录运行：

```sh
git clone https://github.com/caoy3553-stack/sketch-text-motion.git
cd sketch-text-motion
npm ci --ignore-scripts
node scripts/render.mjs --input examples/demo.json --out output/demo.mp4
```

会输出 MP4、每幕的 PNG 和同名 `demo-manifest.json`。视频编码完成后会完整解码验证帧数。加上 `--stills` 只导出 PNG。

### 作为 Skill 使用

把仓库目录放到 `~/.codex/skills/sketch-text-motion`，并在该目录执行一次 `npm ci --ignore-scripts`。重新打开客户端或刷新技能列表后，可以这样说：

> 使用 $sketch-text-motion，把这段口播做成手写文字与细箭头动画。关键词依次入场，配浅蓝底，不加底部字幕；收到录音后按分句调整时间。

其他支持 Skill 的工具，请放入该工具指定的技能目录。技能入口为 [SKILL.md](SKILL.md)。

### 使用自己的文案和录音

复制 [examples/demo.json](examples/demo.json)，替换关键词、总时长和各项的 `at` 时间。所有时间以动画起点为零，单位为秒。

```sh
node scripts/render.mjs --input my-cues.json --out output/my-clip.mp4 --audio narration.wav
```

可选参数：

| 参数 | 用途 |
| --- | --- |
| `--stills` | 只生成各幕 PNG，不调用 FFmpeg |
| `--audio` | 加入录音，较短时补静音；超出时轴超过一帧则报错 |
| `--font` | 使用自己的 TTF / OTF 字体 |
| `--ffmpeg` | 指定 FFmpeg 可执行文件，也可设置 `FFMPEG_PATH` |

相对路径以运行命令时的目录为基准；随包字体始终从技能目录读取。每个输出使用独立文件名；相同输出文件名会覆盖上一次结果。Windows PowerShell 也使用相同的 `node` 命令。

## 三种关系，自由组合

| 场景 | 适合表达 |
| --- | --- |
| `sequence` | 理解需求 → 拆解问题 → 形成方案 |
| `branch` | 一组基础能力延伸出多个方向 |
| `merge` | 客户目标 + 业务约束 → 服务方案 |

无需固定使用三幕。文字保持简短，完整解释交给口播；相同对象沿用相同 ID，可以在顺序与分支布局之间连续移动。配色、字号、画幅、留白和蓝色细框均可调整。

完整字段和口播同步方法见 [时轴配置](references/timeline.md)。

## 开发验证

```sh
npm test
```

测试覆盖时间约束、词组关系、输入文件保护、PNG 导出、音频长度和 MP4 完整解码。没有 FFmpeg 时，视频集成测试会跳过。

## 许可

代码、技能说明与示例采用 [MIT License](LICENSE)。随包的中文手写字体采用 [SIL Open Font License 1.1](assets/fonts/OFL-Xiaolai.txt)，来源、版本和字形覆盖情况见 [字体说明](references/fonts.md)。使用其他字体时请遵守对应授权。

仓库中的示例为通用文案，不含原项目的照片、录音、课件或视频。
