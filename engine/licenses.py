from pathlib import Path
m=Path('src/assets')
text="""Forma · 相形 ｜ 第三方资产与署名

皮肤模型来自 MakeHuman CC0 核心数据、用户参考图衍生外观及自建的映射与修正。
https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482
https://www.makehumancommunity.org/about/license.html
头部拓扑经过裁取、样条拟合、闭合修正和 Catmull-Clark 细分，使用部分表情形变数据作为权重参考。
普通话音频由 LibInfer 的 qwen3.5-omni-plus 生成，声音为 Andre。示范整句和重合成的离线中文音节都来自该模型。
参考 https://www.alibabacloud.com/help/en/model-studio/omni-voice-list
UI and runtime include Three.js, Lucide, pinyin-pro and MediaPipe Tasks Vision 0.10.32 (Google, Apache License 2.0).
SelfieMulticlass 256x256, Google, Apache 2.0. The application includes a block-compressed variant; model weights are approximate.
https://huggingface.co/litert-community/MediaPipe-ImageSegmenter-Selfie-Multiclass
https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/1/selfie_multiclass_256x256.tflite
The JS glue module has been wrapped for local ES module loading. Model inference runs on the local CPU.
https://github.com/google-ai-edge/mediapipe
https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker
https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
""" 
text+='\n'+Path('build/atlas-credits.md').read_text()+'\n图谱几何经进一步配准、裁剪、材质调整和重新绑定。导出的头颈图谱几何依 CC BY-SA 4.0 共享。\n'
for p in sorted(m.glob('*.LICENSE.txt')):text+='\n\n'+p.name+'\n\n'+p.read_text()
(m/'NOTICE.txt').write_text(text)

