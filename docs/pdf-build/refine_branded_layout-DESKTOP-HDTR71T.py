from pathlib import Path
p=Path('docs/pdf-build/theme_base.py');s=p.read_text(encoding='utf-8')
s=s.replace("pdf.image(str(ASSETS/'home-dark.png'),w=174)","pdf.image(str(ASSETS/'home-dark.png'),x=40,w=130)")
s=s.replace("pdf.set_xy(18,41);pdf.set_font('Editorial','',36)","pdf.image(str(BRAND_ASSETS/'official-logo-v3.png'),x=153,y=42,w=39)\npdf.set_xy(18,41);pdf.set_font('Editorial','',36)")
p.write_text(s,encoding='utf-8')
