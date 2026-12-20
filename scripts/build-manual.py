"""Build the downloadable manual from both docs/system-manual Markdown sources.

Requires Python 3.10+, reportlab; --font accepts a CJK TrueType font.
Generated HTML and PDF share the same Markdown source. No network access.
"""
import argparse
import copy
import hashlib
import html
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, CondPageBreak, Frame, PageTemplate,
                               Paragraph, Spacer, PageBreak, Table, TableStyle)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.platypus import Image, KeepTogether
from reportlab.lib.utils import ImageReader

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/docs'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--font', default='C:/Windows/Fonts/msjh.ttc')
parser.add_argument('--bold-font', default='C:/Windows/Fonts/msjhbd.ttc')
args = parser.parse_args()
pdfmetrics.registerFont(TTFont('CJK', args.font, subfontIndex=0))
pdfmetrics.registerFont(TTFont('CJKB', args.bold_font if Path(args.bold_font).exists() else args.font, subfontIndex=0))
pdfmetrics.registerFontFamily('CJK', normal='CJK', bold='CJKB', italic='CJK', boldItalic='CJKB')
OUT.mkdir(parents=True, exist_ok=True)
font_cmap = pdfmetrics.getFont('CJK').face.charToGlyph
# ReportLab includes Bitstream Vera. Embed its mathematical signs when the
# publication font lacks them. Apply the same path inside fenced equations.
pdfmetrics.registerFont(TTFont('MathSigns', 'Vera.ttf'))
math_signs = pdfmetrics.getFont('MathSigns').face.charToGlyph
math_fallback = {
    'ᵀ': '<super>T</super>', 'ᵢ': '<sub>i</sub>', 'ᵦ': '<sub>b</sub>',
    '⁵': '<super>5</super>', '⁻': '<super>-</super>',
    '₀': '<sub>0</sub>', '₁': '<sub>1</sub>',
}


def pdf_text(s, spaces=False):
    # Escape before inserting the trusted run markup. Otherwise whitespace
    # preservation in code also changes the space before the font attribute.
    safe = html.escape(s, quote=False)
    if spaces:
        safe = safe.replace(' ', '&#160;')
    safe = safe.replace('⁻¹', '<super>-1</super>')
    def render(c):
        if c.isspace() or font_cmap.get(ord(c)):
            return c
        if c in math_fallback:
            return math_fallback[c]
        if math_signs.get(ord(c)):
            return f'<font name="MathSigns">{c}</font>'
        raise ValueError(f'Missing manual glyph U+{ord(c):04X} ({c})')
    return ''.join(render(c) for c in safe)

meta = json.loads((ROOT / 'docs/manual-meta.json').read_text(encoding='utf-8'))

def inline(s, pdf=False):
    s = pdf_text(s) if pdf else html.escape(s, quote=False)
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'`([^`]+)`', r'<font color="#245c74">\1</font>' if pdf else r'<code>\1</code>', s)
    s = re.sub(r'\[([^\]]+)\]\((https?://[^\s)]+)\)', r'<a href="\2" color="#145776">\1</a>' if pdf else r'<a href="\2">\1</a>', s)
    local=r'\[([^\]]+)\]\((/(?!/)[^\s)"<>]*)\)'
    if pdf:
        # A downloaded PDF has no site root. Point credit links at the
        # matching source index in the book, never an absolute local file.
        def local_reference(m):
            return '<a href="#credits-index" color="#145776">'+m.group(1)+'</a>'
        s=re.sub(local,local_reference,s)
    else:
        s = re.sub(local, r'<a href="\2">\1</a>', s)
    return s

def blocks(md):
    lines = md.splitlines(); i = 0
    while i < len(lines):
        line = lines[i].strip()
        if not line: i += 1; continue
        if line.startswith('```'):
            i += 1; rows=[]
            while i < len(lines) and not lines[i].startswith('```'):
                rows.append(lines[i]); i += 1
            yield 'code', '\n'.join(rows); i += 1; continue
        photo = re.fullmatch(r"!\[([^\]]+)\]\((?:\.\./public/docs/)?(figures/[a-zA-Z0-9_-]+\.jpg)\)", line)
        if photo:
            yield "image", photo.groups()
            i += 1
            continue
        if line.startswith("|"):
            rows=[]
            while i < len(lines) and lines[i].strip().startswith('|'):
                cells=[x.strip() for x in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r'[:\- ]+', c) for c in cells): rows.append(cells)
                i += 1
            yield 'table', rows; continue
        m=re.match(r'^(#{1,4}) (.+)', line)
        if m: yield 'h'+str(len(m[1])), m[2]; i += 1; continue
        m=re.match(r'^(?:- |\d+\. )(.+)', line)
        if m: yield 'item', line; i += 1; continue
        rows=[line]; i += 1
        while i<len(lines) and lines[i].strip() and not re.match(r'^(#|\||```|- |\d+\. )', lines[i]):
            rows.append(lines[i].strip()); i += 1
        yield 'p', ' '.join(rows)

styles={
 'h1': ParagraphStyle('title',fontName='CJKB',fontSize=29,leading=43,spaceAfter=22,wordWrap='CJK',textColor=colors.HexColor('#152e43')),
 'h2': ParagraphStyle('h2',fontName='CJKB',fontSize=19,leading=29,spaceBefore=18,spaceAfter=12,keepWithNext=True,wordWrap='CJK',textColor=colors.HexColor('#22272a')),
 'h3': ParagraphStyle('h3',fontName='CJKB',fontSize=13,leading=21,spaceBefore=14,spaceAfter=7,keepWithNext=True,wordWrap='CJK',textColor=colors.HexColor('#a44624')),
 'h4': ParagraphStyle('h4',fontName='CJKB',fontSize=11,leading=18,spaceBefore=10,spaceAfter=6,keepWithNext=True,wordWrap='CJK'),
 'p': ParagraphStyle('body',fontName='CJK',fontSize=10.2,leading=17.7,spaceAfter=9,wordWrap='CJK',textColor=colors.HexColor('#263847'),splitLongWords=True),
 'item': ParagraphStyle('item',fontName='CJK',fontSize=10.2,leading=17.7,spaceAfter=6,leftIndent=10,firstLineIndent=-5,wordWrap='CJK'),
 'code': ParagraphStyle('code',fontName='CJK',fontSize=8.6,leading=14,spaceAfter=4,wordWrap='CJK',backColor=colors.HexColor('#eef4f6'),borderPadding=6,textColor=colors.HexColor('#21546a')),
 'cell': ParagraphStyle('cell',fontName='CJK',fontSize=9,leading=14.5,wordWrap='CJK'),
 'th': ParagraphStyle('th',fontName='CJKB',fontSize=9,leading=14.5,wordWrap='CJK',textColor=colors.white),
}


# Preserve bookmarks from earlier editions when a subheading is added.
ZH_IDS = [2,5,6,13,18,22,28,36,43,47,48,49,52,53,54,55,59,63,69,75,79,80,85,86,87,88,89,93]
EN_IDS = {3:'scene-control',4:'camera-and-gestures',6:'playground',7:'engineering',
          9:'language-and-export',25:'model-limits',12:'local-development'}
def name_for(index, en):
    if en:
        return EN_IDS.get(index, f'chapter-{index}')
    return f'section-{ZH_IDS[index-1]}' if 1 <= index <= len(ZH_IDS) else f'chapter-{index}'

W,H = A4
LEFT = 47
RIGHT = W-LEFT
SPAN = RIGHT-LEFT
INK = '#172d3a'
def hex_color(value):
    return colors.HexColor(value)

def cover(c, en):
    def text(x,y,content,sz,fill='#f5f7f8',face='CJK',right=False):
        c.setFont(face,sz)
        c.setFillColor(hex_color(fill))
        (c.drawRightString if right else c.drawString)(x,y,content)
    c.setFillColor(hex_color('#07090c'))
    c.rect(0,0,W,H,fill=1,stroke=0)
    c.drawImage(str(OUT/'figures/hexapod.jpg'),0,H-214-W*850/1160,width=W,height=W*850/1160)
    c.setLineWidth(.65)
    c.setStrokeColor(hex_color('#41494e'))
    c.line(LEFT,H-76,RIGHT,H-76)
    c.line(LEFT,78,RIGHT,78)
    c.drawImage(str(ROOT/'public/stage/mark.png'),LEFT,H-64,width=29,height=29,mask='auto')
    text(LEFT+40,H-55,'HEXAMOTION',18,'#ffffff','Helvetica-BoldOblique')
    text(RIGHT,H-53,'06   /   STEWART PLATFORM',10,'#bac6cd','Helvetica',True)
    text(LEFT,H-123,'FIELD MANUAL     /     EN' if en else 'FIELD MANUAL     /     ZH',11,'#ffa472','Helvetica-Bold')
    text(LEFT-1,H-177,'Six-axis motion lab' if en else '六軸平台完整系統手冊',38,face='Helvetica-Bold' if en else 'CJKB')
    text(LEFT,H-215,'Practical experiments in motion, feedback and control' if en else '手勢操控、產業應用與運動控制實驗',15,'#bdd3dc')
    items = [('01','Scenarios'),('02','Playground'),('03','Engineering')] if en else [('01','場景控制'),('02','遊樂場'),('03','工程臺')]
    for i,(code,label) in enumerate(items):
        x=LEFT+SPAN*i/3
        text(x,135,code,10,'#80dece','Courier-Bold')
        text(x+23,135,label,14,face='CJKB')
    text(LEFT,47,'SYSTEM   '+meta['systemVersion']+'     /     EDITION   '+meta['revision'],10,'#b3c0c9','Helvetica')
    text(RIGHT,47,meta['updated'].replace('-','  /  '),10,'#d9e6ef','Helvetica',True)

class ManualDoc(BaseDocTemplate):
    def __init__(self,filename,en,title):
        self.en=en
        super().__init__(filename,pagesize=A4,leftMargin=LEFT,rightMargin=LEFT,topMargin=58,bottomMargin=56,
                         title=title,author='HEXAMOTION',allowSplitting=True)
        frame=Frame(LEFT,56,SPAN,H-114,id='page',leftPadding=0,rightPadding=0,topPadding=0,bottomPadding=0)
        self.addPageTemplates(PageTemplate(id='manual',frames=[frame],onPage=self.decorate))

    def decorate(self,c,doc):
        c.saveState()
        if doc.page==1:
            cover(c,self.en)
            c.restoreState()
            return
        c.setLineWidth(.48)
        c.setStrokeColor(hex_color('#cbdae1'))
        c.line(LEFT,H-40,RIGHT,H-40)
        c.line(LEFT,39,RIGHT,39)
        c.setStrokeColor(hex_color('#d76637'))
        c.setLineWidth(1.7)
        c.line(LEFT,H-40,LEFT+37,H-40)
        c.setFont('Helvetica-BoldOblique',11)
        c.setFillColor(hex_color(INK))
        c.drawString(LEFT,H-30,'HEXAMOTION')
        c.setFont('CJK',8.4)
        c.setFillColor(hex_color('#546b78'))
        c.drawRightString(RIGHT,H-30,'SIX-AXIS MOTION LAB' if self.en else '六軸平台完整系統手冊')
        c.setFont('Helvetica',8.3)
        c.drawString(LEFT,23,'FIELD MANUAL     /     '+meta['revision']+'     /     '+meta['updated'])
        c.setFont('Courier-Bold',10)
        c.drawRightString(RIGHT,23,f'{doc.page:02d}')
        c.restoreState()

    def afterFlowable(self,f):
        if not isinstance(f,Paragraph) or not hasattr(f,'_manual_anchor'):
            return
        key=f._manual_anchor
        # Point to the heading, even if there are two in one page.
        y=self.frame._y + f.height + f.getSpaceAfter() + 12
        self.canv.bookmarkPage(key,fit='FitH',top=min(H,y))
        if key == name_for(27,self.en):
            self.canv.bookmarkPage('credits-index',fit='FitH',top=min(H,y))
        label=f.getPlainText()
        level=0 if f.style.name=='h2' else 1
        self.canv.addOutlineEntry(label,key,level,False)
        if level==0:
            self.notify('TOCEntry',(level,label,self.page,key))

def make_table(data,s):
    n=max(map(len,data))
    proportions={2:[.32,.68],3:[.24,.33,.43],4:[.18,.26,.36,.2]}
    # Give route instructions, symptoms and multi-line formulas space.
    # Avoid spending half the printed measure on two tiny numerical cells.
    by_heading={
        '關卡':[.25,.43,.2,.12] if n==4 else [.25,.53,.22],
        'Course':[.25,.43,.2,.12], 'Maze':[.26,.53,.21],
        '挑戰':[.21,.32,.12,.35], 'Challenge':[.24,.26,.13,.37],
        '情境':[.178,.194,.391,.237] if n==4 else [.31,.69],
        'Application':[.31,.19,.31,.19],
        '案例':[.15,.38,.47], 'Case':[.16,.365,.475],
        'Revision':[.15,.21,.64], 'Scene':[.227,.31,.463],
        '識別碼':[.175,.41,.415],
        '工具名稱':[.39,.61], 'Tool':[.39,.61]
    }
    if n==4 and data[0][0]==data[0][2]:
        ratios=[.29,.21,.29,.21]
    else:
        ratios=by_heading.get(data[0][0],proportions.get(n,[1/n]*n))
    if len(ratios)!=n or abs(sum(ratios)-1.)>1e-6:
        raise ValueError('Table width mismatch: '+str(data[0]))
    widths=[SPAN*x for x in ratios]
    rows=[[Paragraph(inline(c,True),s['th' if i==0 else 'cell']) for c in row+['']*(n-len(row))] for i,row in enumerate(data)]
    theme=TableStyle([
        ('BACKGROUND',(0,0),(-1,0),hex_color('#203847')),
        ('ROWBACKGROUNDS',(0,1),(-1,-1),[hex_color('#eef4f5'),colors.white]),
        ('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),7),
        ('RIGHTPADDING',(0,0),(-1,-1),7),('TOPPADDING',(0,0),(-1,-1),6.5),
        ('BOTTOMPADDING',(0,0),(-1,-1),6.5),
        ('LINEBELOW',(0,0),(-1,-1),.4,hex_color('#d4e0e5'))])
    table=Table(rows,colWidths=widths,repeatRows=1,hAlign='LEFT',style=theme)
    first=Table(rows[:2],colWidths=widths,style=theme).wrap(SPAN,H)[1]
    return table,first

def table_html(data):
    cells=lambda i,row: ''.join(
        '<th scope="col">'+inline(c)+'</th>' if i==0 else '<td>'+inline(c)+'</td>' for c in row)
    headers='<thead><tr>'+cells(0,data[0])+'</tr></thead>'
    body='<tbody>'+''.join('<tr>'+cells(1,row)+'</tr>' for row in data[1:])+'</tbody>'
    return '<div class="table-wrap" tabindex="0"><table>'+headers+body+'</table></div>'

def page_html(title,en,stem,nav,article):
    code,back,guide,original,chapters=(
      ('en','Simulator','Download PDF','Markdown','Chapters') if en else
      ('zh-Hant','返回模擬器','下載 PDF','Markdown','章節目錄'))
    lang='?lang='+code
    return f'''<!doctype html>
<html lang="{code}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title><script type="module" src="/reference-entry.js"></script>
<link rel="stylesheet" href="print-reader.css"></head>
<body><header><b>HEXA<i>MOTION</i></b><a href="/{lang}">{back}</a>
<a href="{stem}.pdf" download>{guide}</a><a href="{stem}.md" download>{original}</a></header>
<div class="frame"><aside aria-label="{chapters}"><details open><summary>{chapters}</summary>
{''.join(nav)}</details></aside><main>{''.join(article)}</main></div></body></html>
'''


def build(en):
    s=copy.deepcopy(styles)
    wrap='LTR' if en else 'CJK'
    for value in s.values():
        value.wordWrap=wrap
        value.allowWidows=0
        value.allowOrphans=0
    s['h3'].textColor=hex_color('#99432a')
    s['h2'].textColor=hex_color(INK)
    s['h2'].fontSize=18
    s['cell'].textColor=hex_color(INK)
    s['code'].borderPadding=4
    s['code'].spaceAfter=5
    s['caption']=ParagraphStyle('caption',fontName='CJK',fontSize=9,leading=15,
       textColor=hex_color('#466273'),spaceBefore=6,spaceAfter=12,wordWrap=wrap)
    source=ROOT/('docs/system-manual.en.md' if en else 'docs/system-manual.md')
    text=source.read_text(encoding='utf-8')
    if not all(meta[k] in text[:420] for k in ['revision','updated','systemVersion']):
        raise ValueError('Update the edition in '+str(source))
    title=text.splitlines()[0].removeprefix('# ')
    filename='english.html' if en else 'index.html'
    stem='stewart-playground-manual'+('.en' if en else '')
    pdf=OUT/(stem+'.pdf')
    story=[PageBreak()]
    nav=[]
    article=[]
    toc=TableOfContents()
    toc.levelStyles=[ParagraphStyle('toc0',fontName='CJK',fontSize=10.5,
        leading=17.25,spaceBefore=0,wordWrap=wrap,textColor=hex_color(INK))]
    toc.tableStyle=TableStyle([
        ('VALIGN',(0,0),(-1,-1),'TOP'),
        ('LEFTPADDING',(0,0),(-1,-1),0),
        ('RIGHTPADDING',(0,0),(-1,-1),0),
        ('LINEBELOW',(0,0),(-1,-1),.35,hex_color('#dfebee'))])
    story.extend([Paragraph('Contents' if en else '目錄',s['h2']),toc,PageBreak(),
                  Paragraph('Getting started' if en else '開始之前',s['h2'])])
    chapter=0
    counter=0
    for kind,data in blocks(text):
        if kind.startswith('h'):
            counter+=1
            if kind=='h2':
                chapter+=1
                if not data.startswith(str(chapter)+' '):
                    raise ValueError('Expected numbered section '+str(chapter)+' at '+data)
            anchor=name_for(chapter,en) if kind=='h2' else 'topic-'+str(counter)
            if kind=='h2':
                nav.append(f'<a href="#{anchor}">{html.escape(data)}</a>')
            if kind!='h1':
                p=Paragraph(inline(data,True),s[kind])
                if kind in ('h2','h3'):
                    p._manual_anchor=anchor
                story.append(p)
            article.append(f'<{kind} id="{anchor}">{inline(data)}</{kind}>')
        elif kind=='table':
            table,needed=make_table(data,s)
            # Keep the heading with the beginning, not the entire multi-page table.
            headings=[]
            while story and isinstance(story[-1],Paragraph) and hasattr(story[-1],'_manual_anchor'):
                heading=story.pop()
                heading.keepWithNext=0
                needed+=heading.wrap(SPAN,H)[1]+heading.getSpaceBefore()+heading.getSpaceAfter()
                headings.insert(0,heading)
            if headings:
                story.extend([CondPageBreak(needed+4),*headings])
            story.extend([table,Spacer(1,9)])
            article.append(table_html(data))
        elif kind=='image':
            caption,name=data
            file=str(OUT/name)
            w,h=ImageReader(file).getSize()
            scale=min(SPAN/w,316/h)
            shot=Image(file,width=w*scale,height=h*scale)
            # A heading that directly introduces a photograph belongs on
            # its page. An outer keepWithNext cannot see a nested group.
            group = [shot, Paragraph(inline(caption,True), s['caption'])]
            while story and isinstance(story[-1], Paragraph) and hasattr(story[-1], '_manual_anchor'):
                heading = story.pop()
                heading.keepWithNext = 0
                group.insert(0, heading)
            story.append(KeepTogether(group))
            # Leave print and standalone reading at the legible wide ratio.
            # Only the in-app gallery asks for the matching phone capture.
            mobile=name.replace('figures/', 'figures/phone-', 1)
            companion=' data-phone="'+mobile+'"' if (OUT/mobile).is_file() else ''
            link='<a href="'+name+'"'+companion+'><img loading="lazy" width="'+str(w)+'" height="'+str(h)
            link+='" src="'+name+'" alt="'+html.escape(caption,quote=True)+'"></a>'
            article.append('<figure>'+link+'<figcaption>'+inline(caption)+'</figcaption></figure>')
        elif kind=='code':
            story.append(CondPageBreak(44))
            for line in data.splitlines():
                story.append(Paragraph(pdf_text(line or ' ', spaces=True),s['code']))
            story.append(Spacer(1,8))
            article.append('<pre><code>'+html.escape(data)+'</code></pre>')
        else:
            story.append(Paragraph(inline(data,True),s[kind]))
            article.append(f'<p class="{kind}">{inline(data)}</p>')
    if chapter!=len(ZH_IDS):
        raise ValueError('Incomplete chapters in '+str(source))
    ManualDoc(str(pdf),en,title).multiBuild(story)
    (OUT/filename).write_text(page_html(title,en,stem,nav,article),encoding='utf-8',newline='\n')
    (OUT/(stem+'.md')).write_text(text.replace('](../public/docs/figures/','](figures/'),encoding='utf-8',newline='\n')
    print(json.dumps({'pdf':pdf.name,'bytes':pdf.stat().st_size,'revision':meta['revision'],'chapters':chapter}))

def sync():
    suffixes={'.ts','.tsx','.css','.mjs','.js','.py','.md','.json','.ps1','.cmd'}
    paths=[]
    for folder in ['app','lib','scripts','docs']:
        paths.extend(p for p in (ROOT/folder).rglob('*') if p.is_file() and p.suffix in suffixes)
    paths.extend(ROOT/p for p in [
        'package.json','pnpm-lock.yaml','README.md','README.en.md','README.zh-TW.md',
        'index.html','lab.html','vite.config.ts','啟動 HEXAMOTION.cmd','停止 HEXAMOTION.cmd',
        'Start HEXAMOTION.cmd','Stop HEXAMOTION.cmd',
        'public/reference-entry.js','public/docs/print-reader.css','public/verification.html',
        'public/verification.en.html'])
    inputs={p.relative_to(ROOT).as_posix():hashlib.sha256(p.read_bytes().replace(b'\r\n',b'\n')).hexdigest() for p in sorted(paths)}
    assets=[*sorted((OUT/'figures').glob('*.jpg')),ROOT/'public/stage/mark.png']
    binary={p.relative_to(ROOT).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in assets}
    outputs={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(OUT.iterdir()) if p.suffix in ['.pdf','.html','.md']}
    manifest={**meta,'inputs':inputs,'assets':binary,'outputs':outputs}
    (OUT/'manual-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8',newline='\n')

if __name__=='__main__':
    # Keep generated PDF timestamps and IDs stable across repeated local builds.
    revision_time=datetime.fromisoformat(meta['updated']).replace(tzinfo=timezone.utc)
    os.environ.setdefault('SOURCE_DATE_EPOCH',str(int(revision_time.timestamp())))
    build(False)
    build(True)
    sync()
