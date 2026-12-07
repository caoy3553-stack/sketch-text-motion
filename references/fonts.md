# 中文手写字体

本技能内置小赖字体的比例版，用于简洁的中文手写文字动画。字体由 [LXGW 的官方 kose-font 项目](https://github.com/lxgw/kose-font)发布，随附完整 SIL Open Font License 1.1，无需购买字体或调用付费字体服务。

## 固定来源

- 发布版本：[v3.126](https://github.com/lxgw/kose-font/releases/tag/v3.126)，2025-09-10。
- 标签对应提交：[`58beef8eceeab3ed51d5da173e016842dd5681fd`](https://github.com/lxgw/kose-font/tree/58beef8eceeab3ed51d5da173e016842dd5681fd)。
- 上游原始文件：[Xiaolai-Regular.ttf](https://github.com/lxgw/kose-font/releases/download/v3.126/Xiaolai-Regular.ttf)。
- 官方发布校验值：[该版本的资产列表](https://github.com/lxgw/kose-font/releases/expanded_assets/v3.126)。
- 完整许可证：[该提交的 OFL.txt](https://raw.githubusercontent.com/lxgw/kose-font/58beef8eceeab3ed51d5da173e016842dd5681fd/OFL.txt)，原样保存在 [`assets/fonts/OFL-Xiaolai.txt`](../assets/fonts/OFL-Xiaolai.txt)。

仓库将字体保存为 [`assets/fonts/XiaolaiSC-Regular.ttf`](../assets/fonts/XiaolaiSC-Regular.ttf)，兼容示例使用的文件路径。上游当前文件名为 `Xiaolai-Regular.ttf`；这里只使用本地文件名别名，字体二进制、字形、内部名称与格式均未修改，也未做子集化。内部 family 和 PostScript name 均为 `Xiaolai`，字重为 `Regular`，内部版本为 `Version 3.126;September 10, 2025`。

## 文件校验

| 本地文件 | 字节数 | SHA-256 |
| --- | ---: | --- |
| `assets/fonts/XiaolaiSC-Regular.ttf` | 22,220,806 | `e2f68daf0e72777a8cf58bc83de1b98634b251e537ddbfca24b0ae50d1802da2` |
| `assets/fonts/OFL-Xiaolai.txt` | 4,432 | `0df7e09be4c2c850a48bd8beb9cd64b343aad49cd5d3f6cfb2ad2e3d28a56ca4` |

字体约 21.19 MiB，低于 100 MB。字体的 SHA-256 与官方发布资产列出的值一致。

## 中文覆盖检查

读取字体的 Unicode `cmap`，排除映射到 `.notdef` 的码位后验证：

| 范围 | 已覆盖 / 检查数量 |
| --- | ---: |
| GB2312 全部已分配字符 | 7,445 / 7,445 |
| 其中 GB2312 汉字 | 6,763 / 6,763 |
| CJK 统一汉字基本区 U+4E00–U+9FFF | 20,992 / 20,992 |
| CJK 统一汉字扩展 A 区 U+3400–U+4DBF | 6,592 / 6,592 |

字体共包含 44,917 个 glyph，Unicode `cmap` 映射 44,871 个码位。常用中文标点及示例用字检查无缺字；这些结果不表示覆盖所有 Unicode 字符。图中的细箭头由绘图代码绘制，不依赖字体的箭头符号。

## 随项目分发

字体文件继续使用 SIL OFL 1.1，项目代码的许可证不替代字体许可证。上游许可允许将字体嵌入、捆绑并随软件再分发；分发时应保留随附的版权声明与完整 OFL 文件。字体文件本身不得单独出售，衍生字体仍须遵守 OFL，包括适用的保留名称条款。使用字体生成的图片、动画或视频不因此要求采用 OFL。

本包未包含 Apple HanziPen、圆体等系统字体，也未包含用户的演示文稿、照片、视频或语音素材。
