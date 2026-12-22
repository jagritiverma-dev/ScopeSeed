import pymupdf as fitz
from PIL import Image,ImageOps,ImageDraw
from pathlib import Path
root=Path('docs/pdf-build');d=fitz.open('docs/ScopeSeed-Complete-Project-Documentation.pdf')
canvas=Image.new('RGB',(1000,6*390),'#dce2dd');draw=ImageDraw.Draw(canvas)
issues=[]
for i,p in enumerate(d):
 pix=p.get_pixmap(matrix=fitz.Matrix(.45,.45));im=Image.frombytes('RGB',[pix.width,pix.height],pix.samples);im.thumbnail((310,350));x=(i%3)*333+10;y=(i//3)*390+20;canvas.paste(im,(x,y));draw.text((x,y+352),f'Page {i+1}',fill='black')
 for b in p.get_text('dict')['blocks']:
  if b['type']!=0:continue
  for ln in b['lines']:
   for sp in ln['spans']:
    x0,y0,x1,y1=sp['bbox']
    if x0<0 or y0<0 or x1>p.rect.width+1 or y1>p.rect.height+1:issues.append((i+1,sp['text']))
canvas.save(root/'contact-sheet.png')
print({'pages':len(d),'out_of_page_text':issues,'pdf_bytes':Path('docs/ScopeSeed-Complete-Project-Documentation.pdf').stat().st_size})
