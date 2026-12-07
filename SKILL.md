---
name: sketch-text-motion
description: Create handwritten Chinese text-and-arrow animations as MP4 and PNG, optionally synchronized to a user's narration. Use for PPT-like explainer inserts, sequential text reveals, branching ideas, or inputs merging into a result. This is a motion style and renderer, not a full PowerPoint editor.
---

# 手写文字动画

把讲解中的关系做成清楚的文字动画：轻手写字、浅蓝底、细箭头逐步擦入，随口播展开。使用随包提供的开源字体，也可指定自己的字体文件。

## 先确定内容和声音

- 从用户最终确认的文字或实际录音提取关键词。图中写短语，完整说明交给口播；不要自行重复加一层阶段大标题。
- 有录音时，以录音的实际时长和分句为准安排入场、停留、收尾。先处理明确的重说，再定时轴；不要把整段录音硬压进预设秒数。
- 没有录音时，可先做明确标为预览的无声动画。说明时长暂定，收到录音后再对齐。不要默认合成、克隆声音。
- 只在用户要求时添加逐句字幕；关键词和字幕是独立层。现有视频要求无字幕时，保持底部空白。

## 选关系，而不是套卡片

渲染器提供三种可组合场景，可重复使用，不必固定三幕：

| 场景 | 适合表达 | 输入 |
| --- | --- | --- |
| `sequence` | 顺序、工作流程、逐项递进 | 2–4 个节点 |
| `branch` | 从现有内容延伸出几个方向 | 左侧来源与右侧目标，各 1–4 项 |
| `merge` | 多个条件结合成一个结果 | 2–3 个输入与一个结果 |

并列条件用加号或汇合表达；不要为了画箭头改变原本的因果或分工关系。相邻场景中相同的对象沿用 `id` 和文字，便于连续移动。

默认视觉为 `#F5FAFF` 浅蓝底、`#1E1E1E` 正文字、`#2D91E7` 重点色、`#C2255C` 细箭头。保持常规字重、正常字距和水平排字；通过字号、位置和揭示顺序组织主次。用户给定的配色或字体优先。

## 生成

在技能目录安装依赖：

```sh
npm ci --ignore-scripts
```

从 [examples/demo.json](examples/demo.json) 复制配置到任务目录，替换文字与时间。详细字段见 [references/timeline.md](references/timeline.md)。所有 `start`、`end`、`at` 都是相对整段动画开头的绝对秒。

先导出静帧检查布局：

```sh
node /path/to/sketch-text-motion/scripts/render.mjs --input cues.json --out output/clip.mp4 --stills
```

静帧模式不需要 FFmpeg。检查通过后去掉 `--stills` 导出 PNG 和 MP4；需要系统 FFmpeg，或用 `--ffmpeg` / `FFMPEG_PATH` 指定它。

```sh
node /path/to/sketch-text-motion/scripts/render.mjs --input cues.json --out output/clip.mp4
node /path/to/sketch-text-motion/scripts/render.mjs --input cues.json --out output/clip.mp4 --audio narration.wav
```

`--input`、`--out`、`--audio`、`--font` 的相对路径均以命令运行目录为准；默认字体相对技能目录定位。音频超过时轴一帧时，渲染器会报错，应延长配置而不是截去词尾。帧数按 `ceil(durationSec × fps)` 计算。

## 检查并交付

查看每幕静帧和最终视频，确认中文字形、文字完整、箭头不穿字、正常阅读停留，以及头尾没有空白闪回。播放录音分句边界，检查实际发声与关键词入场。

保留生成的同名 `clip-manifest.json` 供核对帧数和时长。交付可播放的 MP4；需要放进 PPT 时一并提供 PNG。合入现有视频时，按实际新增时长更新后续时间点和进度条；保留用户选择的人物画面、原声和字幕状态。

字体来源与许可证见 [references/fonts.md](references/fonts.md)。不要从其他工程复制系统字体、个人录音或头像充当可分发素材。
