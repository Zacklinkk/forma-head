# 素材来源与署名

[返回相形 Forma](../README.md)

## 代码与演示

[MIT 许可](../LICENSE)适用于 Forma 贡献者的原创程序。依赖库、数据集、模型、照片、音频和相应作者的作品保留各自的许可。代码仓库不分发人像原片、训练集、拟合权重、语音包或整套制作素材。

- [MakeHuman hm08](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj) 提供三维示例使用的中性底模。模型文件标明 CC0，列明的原作者为 Data Collection AB、Joel Palmius 与 Jonas Hauquier。详见[随附资产的许可说明](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md)。示例读取头颈与眼部辅助面，转换坐标、细分和裁切，随后应用相形的脸侧形变。仓库根目录的 [Forma.html](../Forma.html) 内嵌了该头颈与眼部子网格，保留 CC0 标注，不包含完整原始 OBJ。
- [实验截图](face-lab.png) 展示独立示例。示例导出的 OBJ 只有当前头颈表面与眼部辅助网格，坐标按场景毫米写入。颈底开口，无材质、动画或绑定。
- [拟合截图](photo-fit.png) 来自完整制作版。输入是上述底模的合成正面图，只修改了脸侧参数。系统只收到一张二维图像。右侧是本次拟合结果的斜侧视图，未使用侧面输入。
- [首页展示图](portrait.png) 使用相形 7.6 完整制作版「精修」预设，在 WebGL 2 中从三个机位渲染。图中保留编辑后的角色外观。人像原片、个人参数文件和贴图文件未随仓库分发。
- [分层渲染](layers.png) 沿用首页的精修脸型，关闭头发和眼镜，在同一机位下切换显示层。[Z-Anatomy 图谱](https://github.com/Z-Anatomy/Models-of-human-anatomy/blob/9a4ec0a5c449c1594404eb8cf37634cb29e43379/Readme.md)经过头颈结构筛选、坐标变换、三角化、配准、材料调整与重新绑定。本图依 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 提供。原作者及机构未对相形作出背书。

### 视频与第三方代码

- [产品演示与试用教程](https://github.com/Zacklinkk/forma-head/releases/tag/v7.7.1) 的产品镜头基于 7.6 精修制作版。讲解角色使用新版目光与转头动作。片尾展示 7.7.1 公开试用页，GitHub 操作与鼠标指针为教学重绘，头模画面取自试用页。计算等待时间经过剪辑。二维对齐数字只表示片中单张照片的投影偏差。
- 演示使用项目提供的 AI 生成人像。普通话旁白由 Qwen 的 Andre 音色合成，动作音效单独制作。图谱镜头的改编内容按下方 CC BY-SA 4.0 许可共享。素材和输出的使用范围请按各自权利核对。
- [相机与关键点处理](../src/photo/gnm-perception.js) 参考 [Google GNM Prediction](https://google.github.io/GNM/prediction/index.html)，以 JavaScript 实现图像边缘权重、拍摄距离估计与外部数据读取等逻辑。[Google GNM 源码](https://github.com/google/GNM) 的[许可文本](GNM-LICENSE.txt)随附。此仓库不附带 GNM 模型或权重。

### 解剖图谱

- **Z-Anatomy — The libre 3D atlas of anatomy**，Gauthier Kervyn、Marcin Zielinski 及项目贡献者，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)。
- **BodyParts3D — The Database Center for Life Science**，Kousaku Okubo。Z-Anatomy 标注的上游许可为 [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/)。另见[原数据库署名说明](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)。
- 上游图谱另列颅孔参考 **Cranial Nerves and Foramina**，University of Dundee, CAHID，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

## 完整制作版的依赖与研究数据

- 三维显示使用 [Three.js](https://github.com/mrdoob/three.js/)，图标使用 [Lucide](https://lucide.dev/license)，打包使用 [esbuild](https://github.com/evanw/esbuild)。依赖和版本见 [package.json](../package.json)。
- 检测和分割使用 [MediaPipe](https://github.com/google-ai-edge/mediapipe) 和相关视觉模型。离线封装入口见 [vision.mjs](../engine/vision.mjs)。整理完整发行包时请逐项核对随包文件的署名和许可。
- 形状预测的开发数据包括 [AST-Face](https://github.com/zhaopu99/AST-face) 的公开几何、[Digital Reality Lab 的 HSRD-100](https://huggingface.co/datasets/digitalrealitylab/HSRD-100) 和 [Multiface](https://github.com/facebookresearch/multiface)。研究过程包含几何配准、重渲染、图像特征提取与参数拟合。HSRD-100 标注 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，Multiface 包含[非商业使用条件](https://github.com/facebookresearch/multiface/blob/main/LICENSE)。
- [BIWI Kinect Head Pose](https://huggingface.co/datasets/ETHZurich/biwi_kinect_head_pose)，ETH Zürich，Fanelli 等，用于实拍图与独立深度参照的对照测试。README 中的数字来自 7.6 既有记录，按人等权汇总。复核需要原有的许可数据和中间结果，见[指标计算](../tests/learn/score_blind.py)与[核验程序](../tests/learn/verify76.py)。

制作游戏资产时，请记录实际采用的底模、贴图、图谱、训练数据与肖像来源。将原创工具用于自有资产，与分发研究版内含的衍生资产，涉及的材料和许可条件可能不同。
