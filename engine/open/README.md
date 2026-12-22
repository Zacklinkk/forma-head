# 用公开头模训练单张照片预测器

[返回 Forma](../../README.md) · [训练脚本](fit.py) · [本次对照结果](fit-summary.json) · [资源清单](../../kit/manifest.json)

直接使用或构建编辑器都无需训练。此目录用于研究、复现和替换照片参数预测器。它不训练底层人脸检测器。

## 7.8 基础预测器的输入与输出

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

## 重新生成基础预测器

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

## 7.9 的 GNM 辅助映射

[原理与边界](../../docs/gnm.md) · [未缩放增量对照](transfer-summary.json) · [部署增量对照](installed-summary.json)

将基础预测、约束后的头形与表情系数、相机参数、可见点投影和局部残差作为输入，用正则化回归学习到 113 个控制值与 1 个造型系数的修正。没有改变原有 99 个局部节点输出的布局。使用独立随机种子产生 2,048 张图，前 1,536 张拟合，随后 256 张用于选项比较和正则化选择。选定配置后用前 1,792 张重新拟合。编号 1792–2047 共 256 张留作评估。每张合成图具有已知参数，同一个生成器可能反复使用同一种基础拓扑和皮肤。

以下命令复用公开包中的原始预测器和已裁剪的 GNM 资源。需要上节的依赖，建议用新的工作目录。渲染记录在 `qa/train/dual/`，三维拟合特征在 `qa/train/features/`。改变输入模型后请重新生成对应的缓存。不同软件环境的渲染细节和特征检测可能有小幅差异。

```sh
node engine/public.mjs --qa
node engine/open/assets.mjs
node engine/open/generate.mjs 0 2048 1 --dual
node engine/open/measure-gnm.mjs 0 2048 1
python3 engine/open/transfer.py --validation-only
python3 engine/open/transfer.py
node engine/open/evaluate-gnm.mjs qa/train/transfer.bin
```

最后一步使用 [adjustEstimate](../../src/photo/estimate.js) 里的实际增量。结果写到 `qa/train/installed-summary.json`。省略输入参数时评估已发版的权重。若希望替换它，先核对报告，再把 `qa/train/transfer.bin` 复制到 `qa/train/input/`，重新执行上节的资源打包和构建步骤。

### 从 Google 的原始模型重新提取

通常不需要重新下载。为验证裁剪程序，可让 [gnm.py](gnm.py) 读取以下固定版本。输入文件须通过脚本中的 SHA-256 校验。LiteRT 的兼容版 WASM 来自 npm 锁文件所指定的版本。

```sh
mkdir -p qa/models/gnm-v4/v4_0 qa/models/glr-v4/v4_0/tflite/glr_head_small qa/compiled
curl -fL https://huggingface.co/google/gnm-v4/resolve/e79c193317f634d9d608118cd15035fe7ed69a03/v4_0/gnm_head.npz -o qa/models/gnm-v4/v4_0/gnm_head.npz
for name in model.tflite metadata.json
do
  curl -fL "https://huggingface.co/google/glr-v4/resolve/e7139c988ea7c1c6f0fc481fc0a5d7198f0f217a/v4_0/tflite/glr_head_small/$name" -o "qa/models/glr-v4/v4_0/tflite/glr_head_small/$name"
done
python3 engine/open/gnm.py qa/models qa/compiled qa/train/features
gzip -n -9 -c node_modules/@litertjs/core/wasm/litert_wasm_compat_internal.wasm > qa/compiled/litert.bin
```

第三个参数是上节生成的 2,048 条特征所在目录。[face_support.py](face_support.py) 仅从编号 0–1535 的训练部分估计形状系数的分布，并压缩中性外脸三角面和前 48 个形状方向。没有合成图时可以先省略第三个参数，只编译 663 点观测模型和检测器。生成特征后再带上第三个参数重跑，复制编译产物到资源输入目录并重新打包。两次提取的观测模型相同。

## 检查应用、保存后的下巴与眉形

在根目录执行。用独立工作副本保留输入版本，保持两边接收的图片相同。在 7.8 工作副本运行 `npm ci` 和 `node engine/public.mjs --qa`。将下面的 `../forma-78` 替换为其路径。新工作副本先构建并运行 `node engine/open/assets.mjs`。

```sh
node engine/open/faces.mjs ../forma-78
node engine/open/refit.mjs ../forma-78/Forma.html old
node engine/open/refit.mjs Forma.html base example,studio,round,long,boy,broad,slim,soft,thin,strong,angular,smile --no-gnm
node engine/open/refit.mjs Forma.html now
node engine/open/compare-faces.mjs old base now
node engine/open/roundtrip-report.mjs
node engine/open/roundtrip-board.mjs
```

`qa/roundtrip/summary.json` 保存各组误差。`board.jpg` 和 `board-all.jpg` 分别展示一组和全部 12 组输入与输出。原图和本机生成的参数只保存在 `qa/` 下。`old`、`base` 与 `now` 分别为 7.8、7.9 关闭辅助拟合、7.9 默认辅助拟合。

[12 组固定的合成造型](faces.mjs)用已知参数生成。每次向照片窗口提交一张图，点击应用并保存参数。按相同顶点编号比较静态形状，先求各头模区域内顶点欧氏距离的均方根，再对每一例等权求平均。下巴、下颌与脸部区域按静止网格坐标选取，可在[测量脚本](compare-faces.mjs)查看范围。眉宽指标来自双侧各 6 个控制截面的上下宽度之和，不包含照片像素与视觉浓度。这组图参与过开发，仅用于回归排查。对发型的检查见[三视图流程](../../docs/salon.md)。
