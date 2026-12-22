# 素材来源与署名

[返回相形 Forma](../README.md)

## 代码与演示

[MIT 许可](../LICENSE)适用于 Forma 贡献者的原创程序。依赖库、数据集、模型、照片、音频和相应作者的作品保留各自的许可。公开版提供浏览器运行所需的资源。请同时阅读[随包许可文本](../src/assets/NOTICE.txt)，在编辑器的「使用说明与依据」中也可以保存。

- [MakeHuman hm08](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj) 提供三维示例使用的中性底模。模型文件标明 CC0，列明的原作者为 Data Collection AB、Joel Palmius 与 Jonas Hauquier。详见[随附资产的许可说明](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md)。示例读取头颈与眼部辅助面，转换坐标、细分和裁切，随后应用相形的脸侧形变。[独立几何实验](../examples/Face-Lab-Standalone.html) 内嵌了该头颈与眼部子网格，保留 CC0 标注，不包含完整原始 OBJ。
- [实验截图](face-lab.png) 展示独立示例。示例导出的 OBJ 只有当前头颈表面与眼部辅助网格，坐标按场景毫米写入。颈底开口，无材质、动画或绑定。
- [拟合截图](photo-fit.png) 来自完整制作版。输入是上述底模的合成正面图，只修改了脸侧参数。系统只收到一张二维图像。右侧是本次拟合结果的斜侧视图，未使用侧面输入。
- [首页展示图](portrait.png) 使用相形 7.6 完整制作版「精修」预设，在 WebGL 2 中从三个机位渲染。图中保留编辑后的角色外观。人像原片、个人参数文件和原始图层未随仓库分发。
- [分层渲染](layers.png) 沿用首页的精修脸型，关闭头发和眼镜，在同一机位下切换显示层。[Z-Anatomy 图谱](https://github.com/Z-Anatomy/Models-of-human-anatomy/blob/9a4ec0a5c449c1594404eb8cf37634cb29e43379/Readme.md)经过头颈结构筛选、坐标变换、三角化、配准、材料调整与重新绑定。本图依 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 提供。原作者及机构未对相形作出背书。

## 7.9 公开版实际包含什么

[清单](../kit/manifest.json) 记录每个资源的字节数、SHA-256 和所在分包。仓库里的脚本与独立 HTML 里的相应资源相同。

| 资源 | 来源和处理方式 |
| --- | --- |
| `body.js` | 基于 MakeHuman hm08 的通用网格和项目制作的形变场、眼眉、口腔等运行数据。皮肤外观使用项目提供的 AI 合成人像参考，经处理和 UV 烘焙形成两份 WebP 材质。保留通用角色外观，未内嵌原始照片。 |
| `anatomy.js` | Z-Anatomy 改编的头颈结构。几何部分沿用 CC BY-SA 4.0，署名与修改说明见下文及随包文本。 |
| `groom.js`、`style1.js` 至 `style5.js` | 项目制作的发束与发型几何。19 款造型共用这些数据和[梳理算法](../src/lib/groom-pipeline.js)。 |
| `vision.js` | Google MediaPipe Face Landmarker、BlazeFace、SelfieMulticlass 图像分割器与 WASM。运行时解压，分割模型使用有损分块压缩。详见[下载来源](../src/assets/NOTICE.txt)、[Apache 2.0 许可](../src/assets/mediapipe.LICENSE.txt)和[官方模型说明](https://github.com/google-ai-edge/mediapipe-samples/issues/407)。 |
| `glr.js` | Google 提供的 [GLR-Small v4.0](https://huggingface.co/google/glr-v4)，无损打包的 FP32 TFLite 权重。 |
| `litert.js` | [LiteRT.js](https://github.com/google-ai-edge/LiteRT) 2.6.0 的兼容版 WebAssembly、[Google GNM v4.0](https://huggingface.co/google/gnm-v4) 裁剪量化后的 663 点三维基底、5,023 顶点的中性外脸曲面，以及项目用合成图训练的参数映射和形状分布统计。发布物不含完整 GNM 网格。 |
| `solver.js` | 项目的三维投影和网格响应表，加上[在合成渲染图上训练的回归参数](../engine/open/README.md)。这套参数可在本地重训。 |
| `example.js` | 公开底模的起始预览和同一示例角色的三个实渲染视角。[生成脚本](../tests/make-examples.mjs)及[单图拟合实测截图](studio-fit.png)。 |
| `voice.js` | 千问 qwen3.5-omni-plus 的 Andre 男声合成示例和中文音节，详见[音色资料](https://www.alibabacloud.com/help/en/model-studio/omni-voice-list)。自定义离线语音通过音节重拼生成，未提供在线合成服务、语音模型权重或服务凭据。 |

[相机与头部参数表](../src/lib/)包括网格投影、发型响应和基于 NIOSH Respirator Users 人体测量资料的头部尺寸汇总统计。照片标记、单人参数文件和原始逐人测量记录不在运行包内。用户自行添加的照片不会被写入发行文件。照片肤纹可能出现在导出的完整项目、截图和模型中，分享前请确认授权。

### 视频与第三方代码

- [59 秒短片](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Short.mp4)和[产品演示与上手教程](https://github.com/Zacklinkk/forma-head/releases/download/v7.9.0/Forma-Feature.mp4)的精修讲解角色、特写与分层镜头来自制作版。单图求参计时、投影偏差和换角度预览使用 7.9 公开编辑器。九款发型为实际三维渲染，片中用编辑器同一组配准参数，将三视图按手机屏幕逐个角度展示。发型匹配示范用 AI 设计稿的正面画面作输入。GNM 示范使用内置三维渲染图。GitHub 操作按竖屏重排，等待与镜头切换经过剪辑。新增台词沿用 Qwen Andre，配乐和音效为本片合成。影片另附同名中文字幕。
- 首页的[发型动图](turn.webp)来自 7.9 的九款发型转头实录，截取其中三款并排播放。[下颌联动动图](jaw.webp)取自制作版三维动画的骨骼、肌肉与皮肤画面，重新排版并配上层次名称。图谱源自 Z-Anatomy 和 BodyParts3D，改编动图沿用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)，作者与来源见[解剖图谱](#解剖图谱)。
- [早期产品演示与试用教程](https://github.com/Zacklinkk/forma-head/releases/tag/v7.7.1) 的产品镜头基于 7.6 精修制作版。讲解角色使用新版目光与转头动作。片尾展示 7.7.1 公开试用页，GitHub 操作与鼠标指针为教学重绘，头模画面取自试用页。计算等待时间经过剪辑。二维对齐数字只表示片中单张照片的投影偏差。
- 演示使用项目提供的 AI 生成人像。普通话旁白由 Qwen 的 Andre 音色合成，动作音效单独制作。图谱镜头的改编内容按下方 CC BY-SA 4.0 许可共享。素材和输出的使用范围请按各自权利核对。
- [相机与关键点处理](../src/photo/gnm-perception.js) 参考 [Google GNM Prediction](https://google.github.io/GNM/prediction/index.html)，以 JavaScript 实现图像边缘权重、拍摄距离估计与外部数据读取等逻辑。[Google GNM 源码](https://github.com/google/GNM) 的[许可文本](GNM-LICENSE.txt)随附。7.9 起，另有 GLR、GNM 模型节选和 LiteRT 运行时。三者的上游许可均为 Apache 2.0。[版本、改动和校验方法](gnm.md)。
- [梳发实录截图](comb.png)使用内置三维示例，经 7.9 的单图拟合后调整下巴与颊部，再换成法式波浪并拖动一束头发。可以用[操作测试](../tests/quick-start.mjs)复查。
- [耳边发束对照](ear-locks.jpg)全部使用项目的公开三维头模。三列共用同一相机、脸形和光线，只改动两项发型控制值。
- [九款发型设计对照](salon.md)的原始三视图由图像生成工具根据公开头模合成。头发网格、引导线、额角与肩部曲线由项目代码计算。`groom.js` 中的 `plates.bin` 收录九份缩略设计稿与二维轮廓用于三视图校对，另存原尺寸正面裁切图供照片捏脸演示。网页渲染由三维资源驱动。独立对照页另含参考原图与网页实渲图。

### 解剖图谱

- **Z-Anatomy — The libre 3D atlas of anatomy**，Gauthier Kervyn、Marcin Zielinski 及项目贡献者，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
- **BodyParts3D — The Database Center for Life Science**，Kousaku Okubo。Z-Anatomy 标注的上游许可为 [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/)。另见[原数据库署名说明](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)。
- 上游图谱另列颅孔参考 **Cranial Nerves and Foramina**，University of Dundee, CAHID，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

## 依赖与历史研究数据

- 三维显示使用 [Three.js](https://github.com/mrdoob/three.js/)，图标使用 [Lucide](https://lucide.dev/license)，打包使用 [esbuild](https://github.com/evanw/esbuild)。依赖和版本见 [package.json](../package.json)。
- 检测和分割使用 [MediaPipe](https://github.com/google-ai-edge/mediapipe) 和相关视觉模型。离线封装入口见 [vision.mjs](../engine/vision.mjs)。Three.js、Lucide、pinyin-pro、毛发着色参考代码和视觉库的许可保存在 [src/assets](../src/assets/) 中。
- 早期研究版形状预测的开发数据包括 [AST-Face](https://github.com/zhaopu99/AST-face) 的公开几何、[Digital Reality Lab 的 HSRD-100](https://huggingface.co/datasets/digitalrealitylab/HSRD-100) 和 [Multiface](https://github.com/facebookresearch/multiface)。研究过程包含几何配准、重渲染、图像特征提取与参数拟合。HSRD-100 标注 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，Multiface 包含[非商业使用条件](https://github.com/facebookresearch/multiface/blob/main/LICENSE)。原始数据、配准中间文件和原有混合训练权重不随 7.8 发行。公共网页不依赖这些文件。
- [BIWI Kinect Head Pose](https://huggingface.co/datasets/ETHZurich/biwi_kinect_head_pose)，ETH Zürich，Fanelli 等，用于实拍图与独立深度参照的对照测试。README 历史评测表中的数字来自 7.6 既有记录，按人等权汇总。复核需要原有的许可数据和中间结果，见[指标计算](../tests/learn/score_blind.py)与[核验程序](../tests/learn/verify76.py)。

制作游戏资产时，请记录实际采用的底模、贴图、图谱、训练数据与肖像来源。将原创工具用于自有资产，与分发研究版内含的衍生资产，涉及的材料和许可条件可能不同。
