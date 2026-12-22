import {sidePanel}from './sidepanel.js'
import {icon} from '../icons.js'
import {hairStyles}from '../control.js'
import {regions}from './model.js'
export const btn=(act,sym,text,css='',title=text)=>'<button type="button" data-photo="'+act+'" class="'+css+'" aria-label="'+title+'" title="'+title+'">'+(sym?icon(sym,css.includes('big')?22:17):'')+(text?'<span>'+text+'</span>':'')+'</button>'
export const titles=['正面','斜侧一','斜侧二','正侧面']
export function markup(){
 return `
 <div class="ph-bar">
  <div class="ph-brand">${icon('scan-face',23)}<h2 id="ph-title">照片捏脸</h2></div>
  <span class="ph-sec">${icon('lock-keyhole',14)} 照片只在本机处理</span>
  ${btn('close','x','','square','退出')}
 </div>
 <div class="ph-content">
  <div class="ph-views">
   <div class="ph-windows">
    <div class="ph-cell">
     <div class="ph-figure">
      <div class="ph-kind"><b id="ph-kind">参考照片</b><span class="ph-number" id="ph-angle"></span></div>
      <div class="ph-screen" id="ph-inp">
       <canvas id="ph-src" aria-label="参考照片。拖动绿色面部与耳廓标点，或橙色推定头形标点。滚轮缩放。"></canvas>
       <div class="ph-empty" id="ph-empty">
        <div class="ph-dropicon">${icon('image',31)}</div>
        <b>一张照片生成三维头像</b>
        <p>尽量拍全头顶、两耳和下巴<br>双眼清晰，面部自然放松</p>
        ${btn('front','upload','选择正面照','primary')}
        <div class="ph-small">也可多选多角度照片，或拖入 3~5 秒左右转头短视频</div>
        ${globalThis.FORMA_ASSETS?.['example.jpg']?btn('example','circle-play','试用三维渲染示例','plain ph-demo'):''}
       </div>
      </div>
      <div class="ph-tools" id="ph-tools" hidden>
       ${btn('selectFace','scan-face','','','在原图中重新框选面部')+btn('minus','minus','','','缩小照片')+btn('reset','focus','','','切换原图与对齐视角')+btn('plus','plus','','','放大照片')}
      </div>
     </div>
     <div class="ph-ground">
      <div id="ph-points" hidden>${btn('marks','scan-face','标点','')+btn('estimateSide','scan-face','轮廓预标','')+btn('lines','layers-2','叠线','')+btn('undo','rotate-ccw','还原','')}</div>
      <span class="ph-note" id="ph-idle">支持 JPG、PNG、WebP 与 MP4/MOV 短视频</span>
     </div>
    </div>
    <div class="ph-cell">
     <div class="ph-figure ph-virtual">
      <div class="ph-kind"><b id="ph-mode">当前模型</b><span class="ph-number" id="ph-yaw">0°</span></div>
      <div class="ph-screen"><canvas id="ph-model" aria-label="三维头部预览，拖动旋转"></canvas></div>
      <div class="ph-tools">
       ${btn('smaller','minus','','','缩小模型')+btn('align','focus','','','回到照片视角')+btn('larger','plus','','','放大模型')}
      </div>
      <div id="ph-spin" hidden>${icon('loader-circle',20)}<span id="ph-activity"></span></div>
     </div>
     <div class="ph-ground"><div>${btn('zero','rotate-ccw','原样','')+btn('specs','glasses','眼镜','')+btn('hair','hair','发型','')}</div></div>
    </div>
   </div>
   <div id="ph-tabs" hidden></div>
   <div class="ph-caption" id="ph-caption"><span id="ph-tip"></span></div>
  </div>
  <div class="ph-options">
   <div id="ph-control">
    <div id="ph-input">
     <div class="ph-row"><h3>参考视角</h3>${btn('clear','trash-2','清空','plain')}</div>
     <div id="ph-views"></div>
     <div class="ph-row ph-base">
      <label for="ph-gender">造型基底</label>
      <select id="ph-gender" aria-label="选择造型基底"><option value="auto">自动匹配</option><option value="female">女性基底</option><option value="male">男性基底</option></select>
     </div>
     <div id="ph-reference" hidden>
      <div class="ph-row"><label class="ph-check" title="用第二组独立标点校准脸部形状"><input type="checkbox" id="ph-gnm" checked>GNM 辅助拟合</label>${btn('reference','scan-face','查看点位','plain')}</div>
      <p id="ph-gnm-state" class="ph-tip" aria-live="polite"></p>
     </div>
     <p id="ph-hint" class="ph-tip"></p>
     ${globalThis.FORMA_ASSETS?.['side-a.jpg']?btn('estimates','circle-play','加入示例的左右斜侧照','plain full'):''}
     <details id="ph-batch" class="ph-more">
      <summary>多张照片或转头短视频</summary>
      <p class="ph-tip">可一次多选同一人的多角度照片，或选一段 3~5 秒从正面缓慢左右转头的视频，按清晰度选择不同视角。同段视频优先保持成像尺度一致。</p>
      ${btn('batch','image','导入多图或转头视频','secondary full')}
      <div id="ph-synthetic" hidden>
       <p class="ph-tip">也可补充由这张正面照生成的斜侧图。推测图只提供低权重的轮廓参考，优先保留实拍侧照。</p>
       <div class="ph-batch-controls">${btn('synthetic','','导入推测图','secondary')+btn('grid','','拆分四宫格','secondary')}</div>
      </div>
     </details>
     <p id="ph-batch-status" class="ph-tip" role="status" hidden></p>
    </div>
    ${sidePanel(btn)}
    <div id="ph-head" hidden>
     <div class="ph-row"><h3>全头轮廓</h3>${btn('clearHead','rotate-ccw','还原头形','plain','清除此视角手动标记的头形')}</div>
     <div class="ph-hud">
      ${btn('outline','scan-face','头形','','显示或隐藏完整头形')+btn('mask','layers-2','遮挡','','显示分区。紫色头发与灰色衣物、配饰不计作头皮边缘')+btn('bare','eye','去发看形','','只在预览中隐藏头发和眼镜，保留实际发型和模型导出')}
     </div>
     <div class="ph-legend"><span>可见皮肤</span><span>推估头形</span><span>手动</span></div>
     <p class="ph-tip" id="ph-headSummary"></p>
     <div id="ph-omitTools">
      ${btn('omit','brush','手动排除','plain','涂抹误判的头发或遮挡物，让拟合忽略它')}
      <div id="ph-omitEdit" hidden>
       <label>笔刷<input aria-label="排除笔刷大小" id="ph-omitSize" type="range" min="5" max="35" value="15"></label>
       ${btn('omitUndo','undo-2','','square','撤回一笔')+btn('omitClear','trash-2','','square','清除手动排除的区域')}
      </div>
     </div>
     <div id="ph-estimateTools">
      <label class="ph-check"><input type="checkbox" id="ph-anatomy" checked>根据露出部位推估头形</label>
      <label class="ph-check"><input type="checkbox" id="ph-volumePrior" checked>参考相似发型的蓬松度</label>
     </div>
     <details class="ph-more" id="ph-evidence"><summary>轮廓依据与读数</summary><div id="ph-headInfo"></div></details>
    </div>
    <div id="ph-look" hidden>
     <div class="ph-row"><h3>头像外观</h3><span class="ph-small" id="ph-timing"></span></div>
     <label class="ph-check"><input type="checkbox" id="ph-skin" checked>带入固有肤色与去阴影肤纹</label>
     <p class="ph-tip">自动匹配只用于选择造型起点。眉眼、耳廓和表情仍按照片拟合。</p>
     <label class="ph-check"><input type="checkbox" id="ph-light" checked>匹配照片主光、色温与红润光泽</label>
     <p class="ph-tip" id="ph-lightInfo" hidden></p>
     <div id="ph-fusion" hidden>
      ${btn('fuse','layers-2','融合多视角肤纹','secondary')}
      <p class="ph-tip" id="ph-textureInfo" aria-live="polite"></p>
     </div>
     <label class="ph-check"><input type="checkbox" id="ph-brow" checked>匹配六段眉形</label>
     <label class="ph-check" for="ph-style">发型</label>
     <select id="ph-style" aria-label="匹配照片发型"><option value="-1">根据照片选择</option><option value="-2">保留原发型</option>${hairStyles.map(([name],k)=>'<option value="'+k+'">'+name+'</option>').join('')}</select>
     <div id="ph-choices" hidden></div>
     <p id="ph-hair-guidance" class="ph-tip" aria-live="polite" hidden></p>
     <details id="ph-lock-fit" hidden>
      <summary>发束对照 <span id="ph-lock-state"></span></summary>
      <div class="ph-lock-flags">
       <label class="ph-check" hidden><input type="checkbox" id="ph-forelock-fit" checked>前发弧度</label>
       <label class="ph-check" hidden><input type="checkbox" id="ph-ear-fit" checked>耳侧发束</label>
       <label class="ph-check" hidden><input type="checkbox" id="ph-loft-fit" checked>整体蓬松</label>
      </div>
      <table aria-label="发型预设与拟合值">
       <thead><tr><th>调节项</th><th>预设</th><th>当前</th></tr></thead>
       <tbody id="ph-lock-values"></tbody>
      </table>
      <p class="ph-tip">取消勾选，对比这组参数的预设值。应用后，在「发型」中继续梳理。</p>
     </details>
     <p class="ph-tip">按看得见的轮廓匹配发型。后脑和扎点只能推测，可手选发型或在「发型」页修改。</p>
    </div>
    <div id="ph-fit">
      <div class="ph-row"><label for="ph-strength">拟合强度</label><output id="ph-current">100%</output></div>
      <div class="range" id="ph-meter" style="--start:0%;--pct:100%"><input id="ph-strength" min="0" max="100" type="range" value="100"></div>
      <div class="ph-choose">${regions.map((v,i)=>'<label><input type="checkbox" class="ph-reg" data-id="'+i+'" '+'checked'+'>'+v+'</label>').join('')}</div>
      <label class="ph-check"><input type="checkbox" id="ph-precise" checked>三维轮廓精修</label>
      <p class="ph-tip">用各视角共有的空间位移微调轮廓。标点偏差较大时，可关闭精修或先拖动校正。</p>
      <label class="ph-check"><input type="checkbox" id="ph-surface" checked aria-describedby="ph-surfaceHint">参考 GNM 面部深度</label>
      <p class="ph-tip" id="ph-surfaceHint">联合拟合时自动判断是否补足鼻梁、面颊和下巴的深度。手动标点、调整起始深度或使用正侧照时以你的输入为准。</p>
      <label class="ph-check"><input type="checkbox" id="ph-bias" checked>允许左右差异</label>
      <label class="ph-check"><input type="checkbox" id="ph-rimOnly" aria-describedby="ph-rimHint">只用主点与轮廓</label>
      <p class="ph-tip" id="ph-rimHint">面颊或嘴边拉扯时，试试仅按眉眼、鼻、唇和脸缘求形。手动点仍生效。头形和正侧面单独处理。</p>
      <details id="ph-relief" class="ph-more"><summary>鼻、上颌与下巴的起始深度</summary>
       <p class="ph-tip">正面照难以确定前后深度。0% 沿用当前形状，100% 从通用底模的深度起算。斜侧照还会参与求解。</p>
       <div class="ph-relief-buttons">${[0,50,100].map((v,i)=>btn('relief:'+v,'',['沿用当前','取中间值','通用深度'][i],'plain')).join('')}</div>
       ${[['nose','鼻梁与鼻尖'],['maxilla','上颌前突'],['chin','下巴前突与颏垫']].map(([k,t])=>'<label for="ph-start-'+k+'" class="ph-start"><span>'+t+'</span><output id="ph-read-'+k+'" for="ph-start-'+k+'">0%</output><span class="range ph-base-track"><input id="ph-start-'+k+'" data-basis="'+k+'" min="0" max="100" step="1" type="range" value="0" aria-describedby="ph-scope-'+k+'"></span><small id="ph-scope-'+k+'"></small></label>').join('')}
       <p class="ph-tip">松手后重新拟合。嘴唇整体内收时，可先只试上颌。以上设置保留原有的唇厚和鼻宽作为起点。</p>
      </details>
      <details class="ph-more"><summary>拍摄距离与姿态</summary>
       <label class="ph-check" for="ph-distance">当前照片的拍摄距离</label><select id="ph-distance">
        <option value="0">默认 · 人像视角</option><option value="430">近距离自拍 · 约 0.4 m</option>
        <option value="750">半臂至一臂 · 约 0.75 m</option><option value="1300">人像 · 约 1.3 m</option><option value="2400">远距离 · 约 2.4 m</option><option value="1000000">正交投影 · 工程渲染图</option>
       </select>
       <p class="ph-tip">近距离会放大鼻子等靠近镜头的区域。正交渲染图可选择正交投影。每张照片可单独设置。转头、俯仰和画面倾斜会分开估计。</p>
      </details>
    </div>
    <div id="ph-stats" hidden></div>
   </div>
   <div class="ph-actions">${btn('cancel','','取消','plain')+btn('download','download','存 GLB','secondary','直接下载拟合的三维头像')+btn('apply','check','应用模型','primary')}</div>
  </div>
 </div>
 <input type="file" id="ph-file" multiple accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime,video/webm" hidden>
 <div role="status" aria-live="polite" id="ph-error" hidden></div>`
}
