from pathlib import Path
import sys
import pymupdf as fitz

target=Path(sys.argv[1]);target.mkdir(parents=True,exist_ok=True)
font='C:/Windows/Fonts/segoeui.ttf'
for filename,title,subtitle,color in [
    ('ornek-proje.pdf','Proje planı','Yeni bir çalışma alanı',(0.91,0.3,0.2)),
    ('ornek-butce.pdf','Bütçe notları','Düzenli belgeler, net kararlar',(0.28,0.51,0.43)),
    ('ornek-sozlesme.pdf','Çalışma notları','Birlikte daha düzenli',(0.38,0.46,0.64))]:
    with fitz.open() as doc:
        page=doc.new_page(width=595,height=842)
        page.insert_font(fontname='ui',fontfile=font)
        page.draw_rect(page.rect,fill=(.98,.97,.94),color=None)
        page.insert_text((46,58),'OSPDF / ÖRNEK BELGE',fontname='ui',fontsize=10,color=(.37,.35,.32))
        page.draw_line((46,79),(549,79),color=(.82,.8,.75),width=.6)
        page.insert_text((46,167),title,fontname='ui',fontsize=38,color=(.15,.14,.12))
        page.insert_text((46,207),subtitle,fontname='ui',fontsize=15,color=(.4,.37,.33))
        page.draw_rect(fitz.Rect(46,259,549,475),fill=color,color=None)
        for i,height in enumerate([74,112,147,185]):
            page.draw_rect(fitz.Rect(84+i*112,451-height,151+i*112,451),fill=(.98,.95,.9),color=None,fill_opacity=.75-i*.1)
        page.insert_text((46,545),'Belgeleri bir araya getirmek.',fontname='ui',fontsize=22,color=(.15,.14,.12))
        body='Bu belge, uygulamanın önizleme ve birleştirme ekranlarını\ngörsel olarak doğrulamak için hazırlanmış örnek içeriktir.\nGerçek bir sözleşme, proje veya finansal kayıt değildir.'
        page.insert_text((46,586),body,fontname='ui',fontsize=13,color=(.4,.37,.33),lineheight=1.7)
        page.draw_line((46,761),(549,761),color=(.82,.8,.75),width=.6)
        page.insert_text((46,787),'YALNIZCA TASARIM TESTİ İÇİN / SENTETİK İÇERİK',fontname='ui',fontsize=9,color=(.4,.37,.33))
        page.insert_text((533,787),'01',fontname='ui',fontsize=9,color=(.4,.37,.33))
        doc.save(target/filename)
