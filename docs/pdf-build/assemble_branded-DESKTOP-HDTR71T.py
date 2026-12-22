from pathlib import Path
root=Path(__file__).resolve().parent
parts=[(root/n).read_text(encoding='utf-8-sig') for n in ['theme_base.py','extended_content.py','theme_export.py']]
(root/'build_branded_documentation.py').write_text('\n'.join(parts),encoding='utf-8')
