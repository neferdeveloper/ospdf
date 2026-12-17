import io
from pathlib import Path
import sys
import pymupdf as fitz
from PIL import Image

target=Path(sys.argv[1]);target.mkdir(parents=True,exist_ok=True)
for name,pages in [('birinci.pdf',3),('ikinci.pdf',2)]:
    with fitz.open() as doc:
        for i in range(pages):
            page=doc.new_page(width=595,height=842)
            page.insert_text((50,80),f'OSPDF TEST PAGE {i+1}',fontsize=24)
            page.insert_text((50,140),'PRIVATE CONTENT 12345',fontsize=16)
            page.insert_text((50,200),'Local document processing test.',fontsize=14)
        doc.save(target/name)
with fitz.open(target/'birinci.pdf') as source,fitz.open() as scan:
    p=scan.new_page(width=595,height=842);p.insert_image(p.rect,pixmap=source[0].get_pixmap(dpi=150));scan.save(target/'tarama.pdf')
from docx import Document
doc=Document();doc.add_heading('OSPDF Office test',0);doc.add_paragraph('Local Word conversion works.');doc.save(target/'ornek.docx')
with fitz.open() as doc:
    p=doc.new_page()
    for x in (50,220,390):p.draw_line((x,50),(x,170))
    for y in (50,90,130,170):p.draw_line((50,y),(390,y))
    for row,values in enumerate([('Name','Amount'),('Alpha','10'),('Beta','20')]):
        for col,value in enumerate(values):p.insert_text((60+170*col,75+40*row),value,fontsize=12)
    doc.save(target/'tablo.pdf')
Image.new('RGB',(400,600),'#d7e8e2').save(target/'gorsel.png')
