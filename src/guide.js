export const helpBody=`
<p>拖动头像旋转视角，滚轮或双指缩放。按住 Shift 拖动可平移，双击回正。切换到「转头」可观察颈部随动和发梢回弹。</p>
<h3>照片捏脸</h3>
<p>打开网页，点「选择正面照」，或点「试用三维渲染示例」用内置图片练习。拖动右侧头像转动视角，点「应用模型」继续编辑。关闭照片窗口可直接手动塑形。</p>
<p>先看「造型基底」是否合适，尤其注意下巴与下颌转折。可手动切换基底。打开「GNM 辅助拟合」后点「查看点位」，观察脸上的辅助点。青绿色较稳定，橙色有较大不确定性。点「返回编辑」继续拖动标记。用同一人的几张实际照片时，可用视角共用一套头形，表情和姿势分别估计。关闭辅助拟合可比较基础结果。</p>
<p>首次拟合会用照片预测立体形状，再按可见标点作局部修正。选「单图预测」可以观察预测本身。「标点对照」使用旧版标点解法和当前网格。用实拍斜侧照时，保留正面预测并限制自动修正幅度。添加生成视图不能补回照片没有记录的真实深度。</p>
<p>「面部立体形态」可切换正面、斜侧和正侧。点击「转折线」，红色标出脸面向侧面转折的位置，由模型估计。按眉弓、颧部、面颊、下颌分别看截面。在照片上拖动红点可校正，点「还原转折点」单独恢复。</p>
<p>在「塑形 → 常用」选择底模，再点「照片捏脸」。先放入一张近正面人像。远景或多人图可点击照片下方的框选按钮选择要调整的人脸。展开「检查与校正各部位」，点击左右眼、眉、鼻、颊、下颌或唇缘可局部放大。拖动绿色标记后模型重新拟合，双唇内缘可以分开选。点击「还原本组标点」只撤回该组。补充同一成人的斜侧照可改善深度估计。正侧面可试「轮廓预标」，请检查鼻根、耳屏、眼角和下巴。轮廓不明确时可按十处提示手动标点。多张照片尽量保持相同表情和发型，去掉遮挡。可在「多张照片或转头短视频」中一次选入正面、左斜侧、右斜侧，检查分组后再应用。自行生成的侧照用「导入推测图」，两行两列的图可用「拆分四宫格」。推测图的几何权重较低。启用「融合多视角肤纹」后，再次求解或改图会清空旧融合。换人时请先清空参考图。</p>
<p>识别和求解都在浏览器内完成。模型用多角度校准的投影和编辑参数来逼近照片，估计的是可见形态。单张照片不能确定后脑、骨骼或组织厚度。自由推拉会保留在三维预览里，偏差数值只计算参数化模型的投影。「三维轮廓精修」用同一个平滑三维位移场补充造型，表情可单独关闭。点击「复测正面」可重新识别实际渲染，分部位比较。单张近正面照在 100% 强度时会比较多组小幅修正，只在整体偏差减小且各部位没有显著偏离时采用。标点误差不能衡量身份相似度。照片不会上传。关闭照片窗口后不在页面保留导入的原图。常规参数文件含造型和肤色，另选「导出 → 完整参数含肤纹」可将提取的局部色彩细节一并保存。GLB、PNG 和完整参数可能包含人物外观特征。</p>
<p>方法参考 <a target="_blank" rel="noopener" href="https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker">MediaPipe Face Landmarker</a>、<a target="_blank" rel="noopener" href="https://github.com/patrikhuber/eos">eos</a> 与 <a target="_blank" rel="noopener" href="https://zielon.github.io/mica/">MICA</a>。本工具使用 MediaPipe 标点与自建几何求解器。</p>
<h3>全头轮廓</h3>
<p>照片里尽量保留头顶、两耳和下巴。绿色表示可见标点，橙色虚线表示推估的轮廓。点击「遮挡」查看紫色的头发和灰色的配饰或衣物。即使关掉这层颜色，拟合也会避开遮挡。照片分区使用 <a target="_blank" rel="noopener" href="https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter">MediaPipe 多类分割</a>。</p>
<p>点「去发看形」检查三维头型，导出时仍会保留所选发型和眼镜。若有头发被当成皮肤，在「手动排除」里涂掉，可撤回。拖动橙点、耳廓或额头白心点，可手动校正，蓝色表示已修改。「还原头形」清除当前视角的头形校正，排除笔迹可单独清除。</p>
<p>展开「轮廓依据与读数」查看上半头部各区参与拟合的情况。勾选「根据露出部位推估头形」后，综合外露额头、太阳穴、颧部、耳位等比例估计遮挡区域。发型外缘的影响与可见皮肤分开计算。发量或发型不匹配时可关闭「参考相似发型的蓬松度」。单凭正面无法确定后脑深度。补一张能看到后脑轮廓的斜侧照，或在侧面拖动推估点，有助于调整头部前后深度。</p>
<h3>发型与毛流</h3>
<p>照片拟合会推荐几款接近的发型。头顶或发尾被裁掉时，可以换一张拍到肩膀下方的照片。正面看不清扎发位置时，补一张能看到发圈的侧照。进入「发型 → 毛流检查 → 分屏对照」可以一边看发丝，一边看引导线。试调「左右耳后收束」和「卷度起点」，转到侧后方检查耳廓和肩膀处的弯曲。</p>
<p>「发型」有 19 款预设。「女士」集合包含 9 款，任何底模都能试。在「发型轮廓」点「三档同看」，会用当前模型、头型和梳理结果渲染贴服、自然、丰盈三张图。可以切换角度，保存对照，点选一张应用，或关闭保留现状。通过「蓬松度」调整整体外形，也能单独调整发顶、两侧和后脑。过耳短发、过肩长发和扎发都有「吹整与层次」。先用「蓬松吹整」托起发根，再用「大卷弧度」和「脸侧碎发」调整外层，用「马尾散开」独立调整扎点以后的发量分布。选「油头侧分」时，调节「横向侧梳」控制左右方向，「定型后梳」控制回梳程度。短发可调发际与头顶稀疏度。选「轻短寸头」或「轻盈短碎」，在「短发与发旋」里点「俯视发旋」，可移动旋心、改变旋向，或调节渐淡高度。偏分、侧梳、松散短发和刘海可在「头顶与前发」调节横向侧梳、前落与后梳、前发抬升。对照俯视图和侧面图更容易掌握发束的走向。过耳短发和长发可用「分缝位置」重新梳开顶部。「额角与脸侧」可调额角蓬起、脸侧碎发的长度和方向。过肩长发和法式波浪还有「颈侧垂落」，控制发束在肩前和肩后分开的高度。两种马尾的发圈高度可单独改变。在「毛流检查」中选择「查看引导线」检查方向，青色为发根，橙色为发尾。选「分屏对照」后可以拖动画面中的白线。保持这个视图并点击「左右转头」，发丝和引导线会共用同一套头部动作。为避免遮挡，显示的是按分区抽样的真实发束。稀疏、标准、密集只改变引导线的显示数量。可按前额与顶、两鬓、后脑或发圈以下分别检查。切换视角时还可以用手势旋转和缩放。</p>
<p>在「局部梳发」选「顺梳」，按住头发沿想要的方向拖动。「挑松」沿头部向外提，「压低」向内收。力度与移动距离有关，发根和马尾扎点锁定。可以打开「两侧对称」。换预设会从预设的毛流开始，点撤销可恢复。</p>
<p>设备转头较慢时，可以在「发型 → 随头部摆动」选「轻量预览」。它只在屏幕上减少发片和独立细丝，保留整套发束、动画和导出数据。选「完整发丝」恢复显示。</p>
<p>发根在头皮三角面上定位。发束分层生长，用空间密度的梯度缓解挤在一起的情况。波长和相位沿发束变化，转头时每组用五段弹性链近似惯性。马尾分为头皮至发圈、发圈至发尾两段，各自计算回弹。衣领部分跟随颈部转动，远端肩背保持固定。每帧从衣服的三角面估计前后轮廓，约束发尾。发束密度参与脸颊、颈部和衣服的遮光。大幅转头、极端笔触或姿势叠加时仍可能相交。</p>
<p>原理参考 <a target="_blank" rel="noopener" href="https://graphics.pixar.com/library/Hair/paper.pdf">Pixar 毛发体积处理</a>、<a target="_blank" rel="noopener" href="https://www.lmm.jussieu.fr/~audoly/research/hair06/BA_hair_siggraph06.pdf">Super-Helices</a> 和 <a target="_blank" rel="noopener" href="https://docs.blender.org/manual/en/latest/modeling/geometry_nodes/hair/index.html">Blender 毛发曲线节点</a>。网页使用独立简化实现。</p>
<p>在「毛流检查」打开「点选测量发束」，点击头发或引导线，查看弧长、俯视和侧视曲线。点「对照」可用虚线保留原来的走势，随后调节长度、发旋或梳发，查看变化。CSV 文件保存发束各采样点的三维坐标和沿束弧长，单位为场景毫米。</p>
<h3>快速上手</h3>
<p>进入时载入「精修」。点「女性底模」可切换到另一套成人脸型和材质。两套造型在当前页面里可来回切换。选择「眉睫」调眉形、眉色明度、眉毛密度和上下睫毛，点击「近看眉睫」观察。在「常用」中可以试用「中性」「短发」「柔和」「精修」四套造型。点视角菜单两端的箭头，每次转动 15°。</p>
<ul>
<li>「塑形 → 眉睫」可以分别移动六段眉形的中心、上缘、下缘和真正的眉尾。点「在眉毛上拖动」直接编辑。「头颈」可以调喉结的形态，查看吞咽演示。「解剖」可以单独选择甲状软骨。</li>
<li>选择「捏脸」，上下拖鼻尖的蓝点。换到侧面横向拖动，改变鼻尖前突。眼睛和颧部也有对应的控制点。</li>
<li>「轮廓」可调下颌缘、下颌角、颏下饱满度和颏颈收紧度。内外眼角、上下眼睑可以按左右侧分别调整。「发型」含短寸、过耳、过肩、高马尾等预设，可微调分缝、梳理方向、发丝光泽与摆幅。</li>
<li>选择「对照」，移动白线并调节鼻部整体。打开「解剖」里的分层观察，可改变肌肉显示宽度、皮肤透明度或查看位移热图。</li>
<li>「口唇」分开调整口裂宽度、上下唇厚度、外翻与前突。切到「局部微调」，在当前值附近精细修改。切到「扩展范围」，可以探索形变的两端。三档都是编辑范围，数值不代表医学正常值。</li>
<li>「塑形 → 比例」对比中性底模与当前造型的正面比例。点选一行，在脸上看对应的标线。</li>
<li>「切面」使用当前网格的截线。选择鼻、眼眶或下颌查看锚点距离，或选择「肌束走向」查看两个肌肉参考点。点击「轮廓」内的下颌缘、下颌旁或颏下切面，可直接切换视角。灰段表示未明确分层的间距。</li>
<li>播放「口型练习」观察啊、衣、屋。语音页支持中文输入和导入带时间标注的语音 JSON。</li>
</ul>
<h3>精调与保存</h3>
<p>「推拉」按笔刷半径对皮肤做平滑位移，可关闭左右对称。Shift 拖动可沿法线推拉。单击参数旁的数字可复位，按住对比或空格查看初始脸型。B 键眨眼，数字 0 回正视角。</p>
<p>保存参数会记录脸型、推拉、梳发笔迹、姿态与材质，便于下次导入。GLB 是当前姿态的静态网格，实时毛发、眼睛和光照着色会做简化。对照视图导出保留分层网格和完整拓扑。</p>
<h3>模型能说明什么</h3>
<p>男性初始造型由项目的通用控制项设定。女性初始脸型使用同拓扑女性头部形变与独立生成的肤色参考。侧面、后脑和内部组织依据通用图谱推定。先用线性弹性四面体网格求解骨与软骨附近的位移场，网页再叠加参数、肌肉权重、下颌旋转和皮肤修正。毫米为场景尺度。成品用于三维创作与动作观察，未经临床验证，不能预测个人手术效果。</p>
<p>眨眼间隔会波动。静息和交谈采用研究中的 17 与 26 次/分钟作为设计基准。示范台词按合成音节时长、能量和基频驱动口型、眉眼、下颌与头部。系统语音使用估计时序和可用的边界事件。七条台词为完整的千问音频。离线自定义台词用同一音色的音节重拼，中文多音字、连续变调和少用字的读法可能有误。</p>
<p>结构调节使用皮肤表面、估计软垫、肌肉和基质相对刚度不同的静态弹性近似。颧大肌、额肌、笑肌等的近端与远端取样自图谱表面，用于计算牵拉方向。为保持唇线和眼睑接触，实时表情还叠加局部修正。肌束标线给出两点的直线距离。</p>
<details><summary>动作研究与解剖依据</summary>
<ul>
<li><a target="_blank" rel="noopener" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC2826128/">面部动作单元与表情肌</a> · <a target="_blank" rel="noopener" href="https://www.tandfonline.com/doi/full/10.1080/02699931.2018.1517730">惊讶表情的时序</a></li>
<li><a target="_blank" rel="noopener" href="https://pubmed.ncbi.nlm.nih.gov/37606289/">口唇形态测量</a> · <a target="_blank" rel="noopener" href="https://pubmed.ncbi.nlm.nih.gov/34090256/">术后模拟中的口唇滑动</a> · <a target="_blank" rel="noopener" href="https://pubmed.ncbi.nlm.nih.gov/38786573/">软组织模拟的局限</a></li>
<li><a target="_blank" rel="noopener" href="https://graphics.pixar.com/library/Hair/paper.pdf">发束密度</a> · <a target="_blank" rel="noopener" href="https://diglib.eg.org/items/e2961634-79db-47fa-bb62-5379d8d355d0">头发实时动力学</a></li>
<li><a target="_blank" rel="noopener" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9944027/">下颌周围的滑动与附着</a> · <a target="_blank" rel="noopener" href="https://pubmed.ncbi.nlm.nih.gov/17519724/">面部脂肪分区</a></li>
<li><a target="_blank" rel="noopener" href="https://link.springer.com/article/10.1007/s00414-023-03087-x">成人软组织厚度汇总与个体误差</a> · <a target="_blank" rel="noopener" href="https://pubmed.ncbi.nlm.nih.gov/20807268/">眼眶几何</a> · <a target="_blank" rel="noopener" href="https://pubmed.ncbi.nlm.nih.gov/25431659/">眼球尺寸</a></li>
<li><a target="_blank" rel="noopener" href="https://pubmed.ncbi.nlm.nih.gov/9263550/">经典比例与样本差异</a> · <a target="_blank" rel="noopener" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4833683/">表面与软组织对应方法</a></li>
<li><a href="https://pubmed.ncbi.nlm.nih.gov/9399231/" target="_blank" rel="noopener">静息、交谈与阅读时的眨眼频率</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/19157026/" target="_blank" rel="noopener">眼睑闭合与复开时长</a></li>
<li><a href="https://www.frontiersin.org/journals/communication/articles/10.3389/fcomm.2023.1148240/full" target="_blank" rel="noopener">普通话声调中的头部、眉部和唇部线索</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/14738521/" target="_blank" rel="noopener">语音韵律与头部动作</a></li>
<li><a href="https://www.ncbi.nlm.nih.gov/books/NBK532870/" target="_blank" rel="noopener">鼻骨与软骨</a> · <a href="https://www.ncbi.nlm.nih.gov/books/NBK603755/table/article-156219.table1/" target="_blank" rel="noopener">面部表情肌</a></li>
</ul></details>
<details><summary>资产与许可</summary>
<p>解剖网格依据 <a target="_blank" rel="noopener" href="https://github.com/Z-Anatomy/Models-of-human-anatomy/blob/9a4ec0a5c449c1594404eb8cf37634cb29e43379/Readme.md">Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0</a>，Gauthier Kervyn 和贡献者。BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan。提取、调整、重新配准和绑定后的解剖几何继续按 <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> 提供。</p>
<p>基础皮肤拓扑与局部表情权重改编自 <a href="https://www.makehumancommunity.org/about/license.html" target="_blank" rel="noopener">MakeHuman 核心资产</a>（CC0）。肤色参考由项目提供的 AI 合成人像衍生，经过无眼镜处理与 UV 烘焙。普通话男声由 千问 qwen3.5-omni-plus 合成，音色为 Andre。界面与引擎包含 Three.js、Lucide、pinyin-pro。头发为自建的三维引导曲线、发束和细发，透明混合与边缘着色参考 <a target="_blank" rel="noopener" href="https://github.com/creategamecharacters/threejs-hair-shader">Sander Mørch-Jensen 的 Three.js Hair Shader</a>（MIT）。</p>
<button class="secondary" data-act="notice">下载资产许可说明</button>
</details>`
