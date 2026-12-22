# 相形 Forma

**从一张照片生成可编辑的 3D 头部模型。** 在浏览器里调整五官、梳理发型、查看解剖分层，最后让角色转头、微笑和说话。

[**下载 Forma.html**](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma.html)　·　[**复制 AI 助手提示词**](#让-ai-助手打开编辑器)　·　[下载编辑器与两份对照页](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-7.9.0.zip)

在电脑上双击下载的 `Forma.html`，点「试用三维渲染示例」，等右侧出现头像后点「应用模型」。想用自己的照片，直接点「选择正面照」。照片在本机处理。

[看 59 秒竖版短片](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Short.mp4)　·　[看 2 分 49 秒操作教程](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Feature.mp4)　·　[看九款发型转头实录](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Motion.mp4)

[![相形 Forma 的精修头部模型，保留发丝、眼镜和皮肤纹理的三个视角](docs/portrait.png)](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Short.mp4)

*点击上图下载短片。讲解角色来自 7.6 制作版，做过手工精修。下面的自动拟合、影片中的九款发型和结尾的操作演示使用 7.9 公开版。*

[更多下载方式](#先动手) · [视频里的操作](#跟着视频试一遍) · [照片拟合原理](#从照片到参数) · [发型与引导线](#发型与引导线) · [建模与贴图](#几何贴图与光照) · [实测与局限](#单张照片能还原多少) · [素材与许可](#素材与许可)

## 让 AI 助手打开编辑器

把下面这段复制给能操作你电脑的 AI 助手。

```text
请从 GitHub 浅克隆 Zacklinkk/forma-head 到本机新文件夹，保留 kit 目录。
用桌面 Chrome 或 Edge 打开根目录的 Forma.html，点「试用三维渲染示例」。
拟合完成后点「应用模型」，带我试调下巴、换发型，再教我保存参数。
我的照片只在本机处理。
```

<details>
<summary>继续试梳发束、对照三视图和导出 GLB</summary>

[下载完整提示词](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Agent.txt)。

```text
如果我已经解压了相形 Forma，就使用解压目录。否则请把 https://github.com/Zacklinkk/forma-head 浅克隆到本机新文件夹，保留 kit 目录。
用支持 WebGL 2 的桌面浏览器打开该目录的 Forma.html。
点「试用三维渲染示例」，查看 GNM 辅助拟合的点位，然后返回编辑。
在右侧展开「发束对照」，分别开关前发弧度、耳侧发束和整体蓬松，让我看看变化。恢复全部匹配，再点「应用模型」。
带我试调「塑形 → 轮廓 → 颊部转折」，再切换到「发型」，选「法式波浪」，打开「分屏对照」试梳一束头发。
打开「三视图校对」，拖动「滑动对比」，让我看看当前模型和设计稿的正面、侧面及背面。
最后告诉我怎样导入自己的正面照、保存参数和导出 GLB。我的照片只在本机处理。
```

</details>

## 先动手

用新版桌面 Chrome 或 Edge 打开。需要 WebGL 2 和 WebAssembly SIMD，推荐开启硬件加速。**编辑和照片拟合可以断网运行，无需安装开发环境、注册账号或配置 API 密钥。**

| 你拿到的文件 | 怎么打开 |
| --- | --- |
| [编辑器与两份对照页](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-7.9.0.zip) | 完整解压，打开 `Forma-Hair.html`。选一个发型，点「在编辑器中调整」开始梳理。保留旁边的 `Forma.html`。 |
| [遮挡下的头形](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Headshape.html) | 双击 `Forma-Headshape.html`。选定同一款发型，查看换头形或换光线后，模型推测的轮廓与原始三维头形相差多少。 |
| [单文件版，约 140 MB](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma.html) | 下载后双击 `Forma.html`。这一份已经内嵌模型、识别程序和语音。 |
| Git 克隆或 [Code → Download ZIP](https://github.com/Zacklinkk/forma-head/archive/refs/heads/main.zip) | ZIP 先完整解压。双击项目根目录的 `Forma.html`，保留旁边的 `kit/` 文件夹。两种发行方式运行同一套编辑器。 |

自己用 Git 也可以。克隆后打开 `forma-head/Forma.html`。

```sh
git clone --depth 1 https://github.com/Zacklinkk/forma-head.git
```

1. **先试一张图。** 首屏点「试用三维渲染示例」，左边出现识别标记，右边生成可旋转的头像。拖动标记可微调眼角、唇缘和耳位。点「加入示例的左右斜侧照」试试多视角拟合。
2. **换成自己的照片。** 点「清空」再「选择正面照」。尽量拍全下巴、头顶与双耳。可补充约 25° 到 60° 的斜侧照，或在「多张照片或转头短视频」导入一段 3 到 5 秒的转头视频。照片在本机处理。
3. **把结果变成你的角色。** 点「应用模型」，打开「塑形 → 轮廓」，调整「颊部转折」。在「解剖」看肌肉和骨骼，在「发型」试梳发，在「语音」播放示范台词。想从底模开始，可以直接关闭照片窗口。再次进入用「塑形 → 常用 → 照片捏脸」。
4. **保存成果。** 点「保存参数」留一份可继续修改的 JSON。用「导出 → 导出三维快照」生成静态 GLB。

![7.9 公开编辑器断网实测，左侧为内置示例和检测点，右侧为单图拟合结果](docs/studio-fit.png)

*两侧分别是输入图与拟合结果。内置示例由同一组三维参数渲染，点击后实际运行检测和拟合。眼睑、唇线和下巴仍能看到差异。*

## 跟着视频试一遍

[完整教程](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Feature.mp4)和[竖版短片](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Short.mp4)都配有普通话旁白和画面字幕。也可以另存[教程字幕](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Feature.srt)或[短片字幕](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Short.srt)。

| 教程时间 | 可以自己试的操作 |
| --- | --- |
| 00:06 | 放入照片，检查眼角、鼻翼、唇峰的标记。切到斜侧面，看看下巴向前的距离。 |
| 00:36 | 应用结果，分别调整鼻梁、鼻尖、眉尾和上下唇。 |
| 00:59 | 推动下巴，打开「解剖」，对比骨骼、肌肉和皮肤的变化。 |
| 01:12 | 试换发型，用「三视图校对」看侧面和后脑。打开引导线，梳理一束头发。 |
| 01:43 | 保存参数，到「语音」播放示范台词，观察眨眼和转头。 |
| 02:03 | 搜索项目、复制上方提示词，或直接下载单文件编辑器。 |

**怎样理解片中的数字。** 教程 00:17 起的计时和换角度预览取自 7.9 公开编辑器。使用同一张 960 × 960 正面照，在同一桌面浏览器中断网导入四次。第一次求参 6.81 秒，后三次分别为 9.50、8.26、8.17 秒，中位数为 8.26 秒。这里从读取照片计到求出参数，未计入三维绘制和打开编辑器的时间。139 个面部标记点在这张照片上的平均投影偏差从 6.37 降至 1.34 像素。这个数只描述当前视角的二维对齐，无法验证看不见的侧面和后脑勺。电脑配置和输入照片都会影响结果。

<details>
<summary>我看到的视频里只有六个滑杆</summary>

[早期横版演示](https://github.com/Zacklinkk/forma-head/releases/download/v7.7.1/Forma-Director.mp4)的最后 43 秒展示旧版六项调节。现在根目录直接打开照片捏脸，旧版仍可在 [Face Lab](examples/Face-Lab-Standalone.html) 单独使用。

</details>

## 可以用来做什么

相形把照片里的眉眼、鼻唇和轮廓转成一组造型参数。自动拟合完成后，仍然可以拖动鼻尖、调整眉尾，或把下颌角往后移一点。换个角度，切到肌肉或骨骼层，就能观察同一次调整如何影响相邻结构。

| 用途 | 操作示例 |
| --- | --- |
| 照片建模 | 导入近正面照，检查内外眼角、鼻翼和唇缘。补一张同表情的实拍侧照，校正鼻尖前突、下巴和后脑。 |
| 角色捏脸 | 从同一个底模派生几个角色。分开调嘴宽、上下唇厚度与前突，拖动眉尾，给同一张脸试寸头、油头侧分、高马尾等 19 款发型，再让角色眨眼、说话、转头。 |
| 医学、医美与生物教学 | 固定机位，分别改变颧部支撑和面颊软组织的饱满度。让学生先猜轮廓会怎样变，再打开切面和位移热图核对。 |
| 游戏美术 | 保存一套可编辑的角色参数，导出静态 GLB 到 Blender 做比例检查和造型迭代。进入游戏前，按目标引擎处理拓扑、材质、骨骼绑定与不同精度的模型。 |

教学时请把切面读数理解为**当前模型内的距离**。软组织厚度和骨骼形态属于建模假设。项目未经临床验证，不能用于诊断、手术规划或个人术后效果预测。

## 从照片到参数

1. **用已知形状训练。** 基础预测器由 Forma 自己的头模生成训练样本。随机改变面部参数、表情、发型、镜头与光照，渲染出有已知答案的图片，并训练从图像特征到造型参数的映射。[生成样本](engine/open/generate.mjs) · [训练代码和复现实验](engine/open/README.md)
2. **在浏览器里读照片。** MediaPipe 检出 478 个面部关键点。形状预测分支取其中 468 个，结合局部亮度、对比度和边缘方向。头发、可见皮肤和遮挡分开处理，减少把蓬松发型算进颅顶的情况。
3. **把表情和脸形分开。** 打开「GNM 辅助拟合」后，浏览器会在本地定位另一组最多 663 个参考点，标出不确定性。多张实拍可以共享头形，每张保持独立的表情和相机参数。可一键关闭辅助拟合做对照。[GNM 如何接入 Forma](docs/gnm.md)
4. **把三维模型投回原图。** 预测器给出 113 个形状控制量和一组局部三维位移。对齐相机后，比较眼角、唇缘和外轮廓，再检查眉弓、颧部、面颊和下颌从正面转向侧面的弧度。一个投影点可以对应多种深度，真实侧照能提供额外约束。由同一张照片生成的侧视图只作低权重参考。
5. **人工校正。** 先核对「造型基底」。眉毛可以分开调整粗细、密度和眉色明度。在「照片捏脸」中拖动标记，检查遮挡，切换正面、斜侧和侧面。点击「应用模型」继续精修。照片检测与求形在浏览器本地执行。

**检查侧脸时**，在联合拟合里切换「参考 GNM 面部深度」。模型需要补足深度时，会比较鼻梁、面颊和下巴附近的三维曲面。手动修改标点、设置起始深度或加入正侧照后，保留你的输入。[如何判断这层参考是否启用](docs/gnm.md)

**检查眼睛时，先把形状和外观分开。** 眼睑阴影、睫毛和镜框都可能改变图像中的深色边缘。即使外轮廓重合，眼睛的开合和眼眶深度也可能有偏差。建议先关掉表情，核对内外眼角和上下眼睑，再检查肤纹和光照。

## 发型与引导线

<a href="https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Motion.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/salon.jpg">
    <img src="docs/turn.webp" alt="同一头模的空气短卷、层次大波浪和高马尾，从正面转至侧面和背面">
  </picture>
</a>

**[看九款发型转头和摆动的 25 秒实录](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Motion.mp4)**　[九款造型总览](docs/salon.jpg)　[下载九张三视图设计稿](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Designs.zip)

在编辑器里点 **发型 → 三视图校对**，上排是设计参考，下排是你刚调好的头像。拖动「滑动对比」的滑块，三个角度同步显示设计稿与模型的差别。切到「叠加轮廓」可以检查发根高度和后脑外形。点击侧面图，回到头像继续梳头。选「仅看模型」可以保存没有辅助线的三视图。

试试把「过耳短发」换成「法式波浪」，再打开 **发型 → 毛流检查 → 分屏对照**。一边看发丝，一边看引导线。先用「丰盈」托起外层，再调额角、露耳程度和发尾方向。切换马尾后，发圈与下面的自由发束可以分开观察。选择「顺梳」「挑松」或「压低」，拖过一小束头发，转到侧面检查效果。[看一次实际梳理](docs/comb.png)

照片拟合时，六款短发和披发还能分别估计两侧耳朵被头发遮住的程度。先选「自动」，再用「露耳程度」和「左右耳后收束」调整。切到侧面，能看到发束经过耳廓的路径。[查看遮耳与露耳对照](docs/salon.md#耳边的头发随照片变化)

在照片面板的「发型」下展开 **发束对照**。五种分缝发型可以从额头和发丝的交界处估计前额高度、额角后移、前额垂落。可分别开关前发、耳侧发束和整体蓬松度，观察同一个头模上的变化。边界被裁掉或角度太大时，面板只列出有充分依据的选项。[查看前发对照](docs/salon.md#从额头看出前发弧度)

**[下载发型对照页](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Hair.html)**　九款发型各有一张 AI 设计三视图，可对照 7.8、7.9 的同机位渲染、发束轨迹、俯视图和正面照片自动拟合截图。把对照页与 `Forma.html` 放在同一目录。选「照片拟合 → 用正面图重新拟合」即可让编辑器从一张图开始。选「拟合后三视图」查看自动结果，或从「理想三视图 → 在编辑器中调整」直接打开同款发型。[三视图如何反推引导线](docs/salon.md)

**[试试同款发型换头形](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Headshape.html)**　先选「颅顶与头宽」，看模型能否还原被头发遮挡的高矮与宽窄。再选「只改蓬松度」，观察同一个头模换了发量，预测轮廓会漂移多少。每张测试图都可以单独下载，拖进照片面板复测。[实验条件和结果](docs/salon.md#头发挡住了多少信息)

## 几何、贴图与光照

**编辑器运行在 Three.js 和 WebGL 2 上。** Python 负责离线几何处理和预计算。Blender 用来制作和检查原生场景，包括骨架、形态键、毛发曲线和 Cycles 渲染。日常捏脸时无需启动 Blender。

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/layers.png">
  <img src="docs/jaw.webp" alt="同一组张闭口动作中的下颌骨、肌肉图谱与皮肤">
</picture>

*制作版三层同步演示。留意下颌向下转动时，下唇和下巴的轨迹。试着在「解剖 → 分层观察」切换显示，比较同一个动作。片段使用通用解剖图谱，改编动图按 [CC BY-SA 4.0](docs/credits.md#解剖图谱) 分享。*

<details>
<summary>查看精修头模的白模、肌肉、骨骼和表面位移热图</summary>

![精修模型在同一机位下的白模、肌肉、骨骼和表面位移热图](docs/layers.png)

*隐藏发型和眼镜后，观察同一「精修」模型的四种视图。从左到右是白模、肌肉、骨骼与软骨、表面位移。热图中，暖色表示相对初始形状移动得更多。内部结构来自配准后的通用图谱。*

</details>

编辑器的皮肤网格有 **125,234 个顶点、249,856 个三角面**。同一张脸上有些细节由网格决定，有些来自贴图，还有些在每一帧绘制时计算。

| 看到的效果 | 实现方式 | 可以读的代码 |
| --- | --- | --- |
| 鼻尖抬高、下颌转动、脸侧弧度改变 | 移动三维网格顶点。用预计算的弹性位移场与局部附着权重，让邻近组织以不同幅度跟随。 | [弹性求解](engine/elastic.py) · [实时变形](src/rig.js) |
| 皮肤、肌肉、软垫和骨骼切面 | 将图谱与头模配准，求切平面和三角面的交线。九个软垫近似表示局部脂肪分布。 | [图谱](engine/atlas.py) · [软垫](engine/adipose.py) · [切面](src/section.js) |
| 肤色、唇色和照片上的局部肤纹 | 把可见区域的颜色映射到皮肤网格的 UV 坐标。多视角可按可见性融合。 | [颜色](src/photo/color.js) · [纹理融合](src/photo/fusion.js) |
| 毛孔感、细纹、鼻尖高光 | 着色器在渲染时计算细小的表面法线变化和光照反射。换灯会移动高光，鼻尖的空间位置保持不变。 | [皮肤着色](src/shaders.js) |
| 说话时的唇形与表情 | 按语音时间轴混合相邻音节的口型，分别控制唇部闭合和下颌开合，并叠加表情动作。 | [语音](src/speech.js) · [动作](src/motion.js) |
| 头发蓬松、梳理与转头时的摆动 | 引导线决定发束走向，发根跟随头皮，发丝纹理补充细节。分区计算转头时的惯性。 | [毛发流程](src/lib/groom-pipeline.js) · [动态](src/lib/hair-motion.js) |

**一个课堂对照实验**　固定相机和头模，只移动光源。颧部亮斑会移动，横截线保持原样。接着还原光源，只调「颧弓前后弧度」，再看亮斑和截线如何一起变化。让学生比较两次结果，讨论仅凭一张照片能否确定颧弓深度。

## 保存与导出

编辑器有三种主要导出格式。

| 格式 | 适合做什么 | 保留的内容 |
| --- | --- | --- |
| JSON | 下次接着捏 | 原生参数、推拉和梳理记录。需要保留照片肤纹时，选择「完整参数含肤纹」。 |
| GLB | 在其他三维软件中打开 | 当前姿态的静态网格和材质。网页中的控制器、动作和自定义着色不会完整迁移。 |
| PNG | 制作设定图、课件和对照图 | 当前相机下渲染的画面。 |

完整制作环境还可通过 [Blender 脚本](engine/create_blend.py) 创建带绑定的 `.blend` 场景。这条流程与网页的 [静态 GLB 导出](src/export.js) 分开。

## 单张照片能还原多少

**照片导入到保存**　固定 12 张有原始三维造型的合成图，在 7.8 和 7.9 中分别导入。新版的下巴误差在 10 例中减小，眉宽误差在 12 例中减小。[同一张图的新旧对照](docs/roundtrip.jpg) · [局部退步的样本和原因分析](docs/gnm.md#旧示例里的下巴)

**发量会被算进头形吗？** 同一款发型盖住两个不同的头模，固定五官，只改头宽和颅顶。九款发型中，默认设置都能分出哪个头更高、哪个更宽。反过来，固定头模只改蓬松度，估计的颅顶高度仍然平均相差 2.41 模型毫米。遇到很蓬松的造型，可以在「轮廓依据与读数」附近关闭「参考相似发型的蓬松度」，先调好头形，再到「发型轮廓」调整发量。[108 张合成图对照](docs/salon.md#头发挡住了多少信息) · [另换灯光、相机和梳理方式的 36 张检查](docs/salon.md#换场景后的交叉检查)

**7.9 辅助拟合**　在另外 256 张留出的合成图上，初始 113 项参数的均方根误差从 0.19956 降到 0.18895。下巴及下颌相关 14 项从 0.25277 降到 0.24111。这里比较的是同一批图开启辅助映射前后的结果，后续的联合拟合和人工修改不计入。[方法与结果](docs/gnm.md) · [数据](engine/open/installed-summary.json)

**7.8 基础预测器**　1,000 张合成图用于训练，另有 152 张合成图用于对照。113 个形状参数的均方根误差从固定平均脸的 0.236 降到 0.198，15 个主要参数从 0.343 降到 0.256。局部曲面偏移没有改善，约为 0.401。这里比较的是合成图的参数误差，不能换算成真人毫米精度。单张照片看不到的后脑、眼眶深度和皮下结构仍依赖先验。[查看分项和局限](engine/open/README.md)

<details>
<summary>7.6 制作版历史评测，使用另一套预测器</summary>

下表摘自 7.6 的历史测试。每人取一张近正面图，配准后在中央面部采样，计算预测表面到三维参照面的平均最近距离。**同一行内越小越好。**

| 测试输入 | 7.5 单图 | 7.6 单图 | 直接拟合三维参照 |
| --- | ---: | ---: | ---: |
| [BIWI](https://huggingface.co/datasets/ETHZurich/biwi_kinect_head_pose) 实拍，20 人，单位为毫米 | 2.13 | **1.24** | 0.42 |
| [AST-Face](https://github.com/zhaopu99/AST-face) 留出渲染，24 人，单位为脸宽百分比 | 0.96% | **0.53%** | 0.22% |

最右列在拟合时直接读取三维参照，其余两列仅输入单张图片。7.6 采用默认的联合拟合。主指标不覆盖眼裂、口缝、耳朵、头发或后脑，也不衡量人物辨识度。原始数据与历史预测文件未随仓库分发。[查看核验方法](tests/learn/verify76.py)

</details>

## 开发入口

日常使用直接打开 HTML。修改代码请用 Node.js 22 和 npm。

```sh
npm ci
npm run build
npm run offline
npm test
npm run test:groom
```

`build` 重建根目录页面，`offline` 生成含全部资源的 `deliver/Forma.html`。发布版无需重新训练。运行 `npx playwright install chromium` 和 `npm run test:browser` 可在断网浏览器中检查照片拟合、分层切换、语音及导出。也可设置 `CHROME` 指向已安装的 Chromium。运行 `node tests/quick-start.mjs` 可以复查页面开头的操作，从照片示例、下巴滑杆和梳发到三视图对照、保存及重新打开。

- **公开构建**　[页面打包](engine/public.mjs) · [资源清单和校验值](kit/manifest.json) · [离线测试](tests/browser-public.mjs) · [训练及样例生成](engine/open/README.md)

- **照片拟合**　[检测](src/photo/detect.js) → [预测](src/photo/estimate.js) → [联合求解](src/photo/solver.js) → [头部轮廓](src/photo/head-fit.js)
- **交互与显示**　[编辑器](src/app.js) · [三维场景](src/stage.js) · [表情与动作](src/motion.js) · [毛发](src/hair.js)
- **离线制作**　[几何依赖](engine/requirements-geometry.txt) · [Blender 入口](engine/blend) · [网页构建清单](build.mjs) · [视觉模型清单](engine/vision.mjs)

历史研究脚本 `npm run research`、Blender 场景制作和 7.6 评测需要另备相应源数据。公开网页和上述开发命令只用仓库已附的运行资源及 npm 依赖。

<details>
<summary>重建旧版六项几何实验</summary>

用 Node.js 22 和 [MakeHuman hm08 的原始 base.obj](https://raw.githubusercontent.com/makehumancommunity/makehuman/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj) 运行 `node examples/face-lab.mjs ./base.obj`。输出 `qa/face-lab.html` 对应 `examples/Face-Lab-Standalone.html`。

</details>

## 素材与许可

- 自研源码采用 [MIT 许可](LICENSE)。示例底模、图谱、研究数据和第三方依赖分别遵循其原许可，详见[来源与署名](docs/credits.md)。
- 公开版随附运行所需的头模、材质、图谱、标定表、检测模型、语音和合成训练的预测器。原始肖像、个人预设、外部扫描和旧回归权重未随包提供。
- 历史研究版使用过带非商业条件的 [Multiface](https://github.com/facebookresearch/multiface/blob/main/LICENSE) 数据。商业游戏制作请使用具有相应用途授权的模型、素材和肖像，另行核对输出涉及的权利。
- 请使用有权处理的照片。分享含肤纹的 JSON、模型或截图前，请确认当事人同意相应的用途和公开范围。
