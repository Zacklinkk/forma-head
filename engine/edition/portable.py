"""Build a portable kit with one copy of the large WebGL payload."""
import hashlib, json, os, sys, zipfile, html
from pathlib import Path
root=Path(__file__).resolve().parents[2]
p=root/'deliver'
version='Forma-v7.6'
name=p/(version+'-工作室.zip')
main=version+'.html'
book=version+'-造型与实测.html'
extra=[version+'-女士新旧对照.jpg',version+'-女士九款.jpg',version+'-发束检查.blend']
routes={'发型':('女士发型','#female'),'单图':('单图捏脸','#photo'),'发束测量':('发束测量','#hair')}
def shortcut(label,path,fragment):
    return ("""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>相形 · """+html.escape(label)+"""</title><style>body{font:18px/1.6 system-ui,sans-serif;margin:12vh auto;max-width:650px;padding:20px;background:#f2f5fa;color:#223145}a{color:#324fda}</style>
<h1>相形 · Forma 7.6</h1><p>请先完整解压工作室文件夹。</p><a id="link" href='"""+path+fragment+"""'>打开"""+html.escape(label)+"""</a>
<script>
const link=document.getElementById('link')
if(/^#cut=[0-9]{1,2}(?:&lift=(?:normal|high|low))?$/.test(location.hash)||location.hash==='#sidepart')link.hash=location.hash
location.replace(link.href)
</script></html>""").encode()
guide="""相形 Forma 7.6　｜　个人研究工作室

先完整解压文件夹，再用支持 WebGL 2 的桌面浏览器打开 HTML。
1. 「发型」打开女性底模。九款造型可调「贴服、自然、丰盈」，也可连续拖动，或者在局部梳发时挑松。点「三档同看」可以在刚捏好的模型上比较和保存对照图。「发型 → 短发」里有油头侧分。
2. 「造型与实测」是交互图册。可以拖动新旧分界。展开「发型图册 → 九款发型的蓬松度对照」，移动滑杆查看发顶、两侧和后脑变化。还可查看耳根和侧面、单图误差，以及遮发后的头型测试。
3. 「单图」接收照片。先试一张正面照。正侧实拍可通过多图面板单独预标。照片生成的参考侧照只能提供推测，不能当作本人真实轮廓。
4. 主文件 Forma-v7.6.html 打开精修底模。保存下来的参数文件可以拖进工作室。要保留照片局部肤纹，选择「导出 → 完整参数含肤纹」。
5. 「发束测量」从单束检测工具进入。Blender 曲线文件的 19 个场景用来检查静态引导线，网页不依赖 Blender。另有可调节的女士发型 Blender 文件和无声动态检查片，单独提供。

为了节省空间，压缩包里的三个专用入口与图册共用一个工作室主文件，请保持相对位置。独立发放的三个大 HTML 已各自包含完整资源。
本包包含项目原有的示例和个人调参资料，仅供个人非商业研究与学习。上传的照片在浏览器内处理。导出的完整参数包含贴图信息，请妥善保管。
"""
data={}
for suffix,(label,fragment)in routes.items():
    data[version+'-'+suffix+'.html']=shortcut(label,main,fragment)
data['先读我.txt']=guide.encode('utf-8-sig')
data['资料来源与许可.txt']=(root/'src/assets/NOTICE.txt').read_bytes()
for filename in (root/'src/assets').glob('*.LICENSE.txt'):
    data['licenses/'+filename.name]=filename.read_bytes()
for f in ['发型流程.md','单图反求与实测.md']:data[f]=(root/f).read_bytes()
sums={}
part=name.with_suffix('.partial')
with zipfile.ZipFile(part,'w',zipfile.ZIP_DEFLATED,compresslevel=4)as z:
    for f in [main,book,*extra]:
        payload=(p/f).read_bytes()
        assert len(payload)>50000
        sums[f]=hashlib.sha256(payload).hexdigest()
        z.write(p/f,f,compress_type=zipfile.ZIP_DEFLATED if f.endswith('.html')else zipfile.ZIP_STORED)
    for key,b in data.items():
        sums[key]=hashlib.sha256(b).hexdigest()
        z.writestr(key,b)
    z.writestr('SHA256.txt',''.join(h+'  '+k+'\n'for k,h in sums.items()))
with zipfile.ZipFile(part) as z:
    assert len(z.namelist())==len(sums)+1
    for k,h in sums.items():assert hashlib.sha256(z.read(k)).hexdigest()==h
part.replace(name)
print(name.name,name.stat().st_size,'bytes',len(sums),'verified files')
