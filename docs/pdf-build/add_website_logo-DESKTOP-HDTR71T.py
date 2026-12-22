from pathlib import Path
p=Path('docs/pdf-build/build_documentation.py')
s=p.read_text(encoding='utf-8-sig')
s=s.replace("ASSETS=ROOT/'docs/hackathon-assets'", "ASSETS=ROOT/'docs/hackathon-assets'\nBRAND_ASSETS=ROOT/'public/brand'")
old="  self.set_font('Doc','B',9);self.set_text_color(*GREEN);self.cell(0,7,'ScopeSeed / Project documentation',new_x='LMARGIN',new_y='NEXT');self.set_draw_color(210,223,215);self.line(18,23,192,23);self.ln(8)"
new="  self.image(str(BRAND_ASSETS/'symbol-v3.png'),x=18,y=13.5,w=8.6);self.set_xy(30,16);self.set_font('Doc','B',9);self.set_text_color(23,35,60);self.cell(0,7,'ScopeSeed / Project documentation',new_x='LMARGIN',new_y='NEXT');self.set_draw_color(210,223,215);self.line(18,26,192,26);self.set_y(31)"
assert old in s
s=s.replace(old,new)
lines=s.splitlines()
idx=next(i for i,l in enumerate(lines) if l.startswith('pdf.add_page();pdf.set_fill_color'))
lines[idx]="""pdf.add_page();pdf.set_fill_color(247,246,238);pdf.rect(0,0,210,297,'F')
pdf.set_y(25);pdf.set_font('Doc','B',11);pdf.set_text_color(*GOLD);pdf.cell(0,8,'TEAM CODEENCODERS',new_x='LMARGIN',new_y='NEXT')
pdf.image(str(BRAND_ASSETS/'official-logo-v3.png'),x=18,y=40,w=53)
pdf.set_xy(80,40);pdf.set_font('Doc','B',37);pdf.set_text_color(23,35,60);pdf.cell(0,21,'ScopeSeed')
pdf.set_xy(80,64);pdf.set_font('Doc','I',14);pdf.set_text_color(*GREEN);pdf.cell(0,9,'Clarity before creation.')
pdf.image(str(ASSETS/'scopeseed-cover.png'),x=0,y=91,w=210)
pdf.set_y(217);pdf.heading('Complete project documentation');pdf.p('Product overview • User workflows • Architecture • APIs\\nData storage • Setup • Deployment • Testing • Roadmap')
pdf.caption('Hackathon edition | Project Brief Review challenge | December 2026\\nOfficial website logo above; cover illustration is not a website screenshot.')"""
s='\n'.join(lines)+'\n'
s=s.replace('Two AI-generated concept illustrations from the earlier hackathon description are embedded.', 'Official website branding from public/brand/official-logo-v3.png and symbol-v3.png appears on the cover and page headers. Two AI-generated concept illustrations are also embedded.')
p.write_text(s,encoding='utf-8')
print('Updated PDF builder with official website branding.')
