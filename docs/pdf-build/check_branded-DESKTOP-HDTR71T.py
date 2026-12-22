from pathlib import Path
import pymupdf as fitz
from PIL import Image,ImageDraw
p=Path('docs/ScopeSeed-Detailed-Branded-Documentation.pdf');d=fitz.open(p);out=Path('docs/pdf-build')
canvas=Image.new('RGB',(1100,((len(d)+3)//4)*390),'#25434c');draw=ImageDraw.Draw(canvas)
issues=[]
for i,page in enumerate(d):
 pix=page.get_pixmap(matrix=fitz.Matrix(.43,.43));im=Image.frombytes('RGB',[pix.width,pix.height],pix.samples);im.thumbnail((260,360));x=(i%4)*275+7;y=(i//4)*390+6;canvas.paste(im,(x,y));draw.text((x,y+363),str(i+1),fill='white')
 for b in page.get_text('dict')['blocks']:
  if b['type']!=0:continue
  for line in b['lines']:
   for sp in line['spans']:
    a,b,c,e=sp['bbox']
    if a<0 or b<0 or c>page.rect.width+1 or e>page.rect.height+1:issues.append((i+1,sp['text']))
for i in [0,2,3,19,20,21,22,23,24,25]:
 if i<len(d):d[i].get_pixmap(matrix=fitz.Matrix(1,1)).save(out/f'branded-review-{i+1:02d}.png')
canvas.save(out/'branded-contact-sheet.png')
print({'pages':len(d),'outside_page':issues,'words':sum(len(x.get_text().split()) for x in d),'outline_entries':len(d.get_toc())})
