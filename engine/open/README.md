# 用公开头模训练单张照片预测器

[返回 Forma](../../README.md) · [训练脚本](fit.py) · [本次对照结果](fit-summary.json) · [资源清单](../../kit/manifest.json)

直接使用或构建编辑器都无需训练。此目录用于研究、复现和替换照片参数预测器。它不训练底层人脸检测器。

## 输入与输出

1. [解包程序](assets.mjs) 从公开运行包取出通用网格投影、参数响应、节点定义与 MediaPipe 检测器，生成不含训练权重的 `base.gz` 和几何定义 `schema.json`。
2. [样本生成器](generate.mjs) 用整数编号确定随机种子。改变 113 项控制值、底模、99 个局部节点的三维偏移、表情、视角、光照和部分遮挡。用编辑器的 WebGL 场景渲染 400 × 460 像素图像，再用[网页同一套特征提取代码](../../src/photo/estimate.js)测量 468 个点的位置、相机信息和 38 个局部亮度块。
3. [训练程序](fit.py) 按渲染编号分组。0–999 用于拟合，并在这组内做左右镜像增强。用前 800 张拟合和随后 200 张验证局部偏移的增益，再用全部 1,000 张训练岭回归，压缩为秩 160 的 16 位矩阵。另一个输出估计渲染时的底模滑杆位置。它不表明真实人物的身份或性别。
4. 照片导入时，回归预测给出初始造型。[联合求解器](../../src/photo/solver.js)再用可见轮廓、五官重投影与用户补充的角度进行修正。可在界面切换「单图预测」和「联合拟合」观察区别。

## 怎么解读结果

以下是编号 1000–1151 的 152 张合成图，未参与权重拟合。比较对象是以训练集平均值为每一张图作预测。数值为应用滑杆限幅、图像联合修正之前的均方根误差，使用各自参数的原始单位。

| 输出 | 固定平均值 | 公开预测器 |
| --- | ---: | ---: |
| 113 项形状参数 | 0.23577 | 0.19815 |
| 其中 15 项主要参数 | 0.34272 | 0.25579 |
| 99 个节点的位移分量 | 0.40056 | 0.40086 |

15 项涵盖眼睛大小、眼距、眼位、倾斜度、口位、口宽、眉高、鼻翼、鼻梁、鼻尖、脸宽、下脸、下巴宽度、下颌高度和面颊饱满度，具体键名见 `fit.py` 中的 `error`。局部偏移在初次检查时比均值差，之后增加了训练集内验证与降权，并再次检查同一组留出图。此处属于开发对照，不能视为独立盲测。很细的凹凸仍无法可靠预测。

这些图片由同一套底模和渲染器生成，未衡量真实人群、特定人群或未见扫描个体的误差。网页显示的像素偏差只衡量当前视图的投影。真人三维精度需要独立扫描参照。

## 重新生成

在仓库根目录操作。示例环境使用 Node.js 22、Chromium 和安装了 NumPy、SciPy 的 Python 3。建议在独立的干净工作副本中运行。首次训练会渲染 1,152 张图，耗时取决于硬件。

```sh
npm ci
npx playwright install chromium
node engine/public.mjs --qa
node engine/open/assets.mjs
node engine/open/generate.mjs 0 1152 1
python3 engine/open/fit.py
```

- 生成器参数依次为起始编号、结束编号（不含）和步长。先试两张可用 `node engine/open/generate.mjs 0 2 1`。生成器会复用 `qa/train/learn/` 已有的同编号记录。换配置或换底模时请改用干净目录。不同浏览器、光栅化方式与数值库可能带来差异。
- 查看 `qa/train/fit-summary.json` 和 `qa/train/photo.bin`。若使用带图形加速的本地机器，运行测试时仍默认选择软件 WebGL 以便复现。
- 要重新生成练习用的角色图，可运行 `node tests/make-examples.mjs qa/train/input`，只使用公开版内置的造型与渲染器。

确认训练结果后，以下命令将更新工作副本中的运行资源和网页。打包程序仅读取固定清单中的文件。

```sh
node -e "require('node:fs').copyFileSync('qa/train/photo.bin','qa/train/input/photo.bin')"
node engine/pack-kit.mjs qa/train/input
npm run build
npm run offline
npm test
npm run test:browser
```

调试页 `qa/editor.html` 附带测试接口。发布时使用根目录 `Forma.html` 加 `kit/`，或仅分发 `deliver/Forma.html`，请保留[署名与许可](../../docs/credits.md)。
