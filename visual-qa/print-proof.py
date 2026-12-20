"""Inspect the generated bilingual manuals. Run after docs:build.
Uses pypdf, pypdfium2, Pillow and pdfplumber for independent extraction and
rasterisation. No browser, network, editing of source PDFs or font installs.
"""
import json
import hashlib
import sys
from pathlib import Path

import pdfplumber
import pypdfium2 as pdfium
from pypdf import PdfReader
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1] if len(sys.argv) > 1 else "work/manual-audit")
out.mkdir(exist_ok=True, parents=True)
manifest = json.loads((root / "public/docs/manual-manifest.json").read_text(encoding="utf-8"))


def flatten(obj):
    for item in obj:
        if isinstance(item, list):
            yield from flatten(item)
        else:
            yield item


def inspect(code):
    name = "stewart-playground-manual" + (".en" if code == "en" else "") + ".pdf"
    filename = root / "public/docs" / name
    digest = hashlib.sha256(filename.read_bytes()).hexdigest()
    assert digest == manifest["outputs"][name]
    src = PdfReader(filename, strict=True)
    pages = len(src.pages)
    ids = {p.indirect_reference.idnum for p in src.pages}
    anchors = [(a.title, src.get_destination_page_number(a)+1) for a in flatten(src.outline)]
    assert all(1 <= n <= pages for _, n in anchors)
    assert len(anchors) >= 28
    outliers, errors, summary, fonts, margins = [], [], [], {}, []
    links, external, characters, images = 0, 0, 0, 0
    equations = []
    sheet, batch = None, 20
    width, height, space = 215, 304, 8
    doc = pdfium.PdfDocument(filename)
    with pdfplumber.open(filename) as parsed:
        assert len(doc) == len(parsed.pages) == pages
        for n, p in enumerate(src.pages):
            number = n + 1
            paper = parsed.pages[n]
            glyphs = [c for c in paper.chars if c["text"].strip()]
            text = p.extract_text()
            if not glyphs or not text.strip() or any(t in text for t in ["\ufffd", "\x00", "(cid:"]):
                errors.append([number, "missing text or glyphs"])
            flat_text = "".join(text.split())
            for formula in ["420²+290²−2×420×290×cos(36°)", "√(d²+405²)≈476.92mm"]:
                if formula in flat_text:
                    equations.append([number, formula])
            if any(n == number and flat_text.endswith("".join(label.split())) for label,n in anchors):
                errors.append([number, "orphan heading"])
            page_fonts = p["/Resources"]["/Font"].get_object()
            for ref in page_fonts.values():
                font = ref.get_object()
                name = str(font.get("/BaseFont"))
                descriptor = font.get("/FontDescriptor")
                fonts[name] = bool(descriptor and any(k in descriptor.get_object()
                    for k in ("/FontFile", "/FontFile2", "/FontFile3")))
                if font.get("/Subtype") == "/TrueType" and (
                    not fonts[name] or not font.get("/ToUnicode")
                ):
                    errors.append([number, "font", name])
            for ref in p.get("/Annots", []):
                target = ref.get_object()
                if target.get("/Subtype") != "/Link":
                    continue
                x0,y0,x1,y1 = [float(v) for v in target["/Rect"]]
                if min(x0,y0) < 0 or x1 > paper.width or y1 > paper.height:
                    errors.append([number,"link bounds",x0,y0,x1,y1])
                if "/Dest" in target:
                    links += 1
                    if target["/Dest"][0].idnum not in ids:
                        errors.append([number,"internal destination"])
                elif "/A" in target:
                    action = target["/A"]
                    external += 1
                    if action.get("/S") != "/URI" or not str(action.get("/URI")).startswith(("https://","http://")):
                        errors.append([number,"unrecognised action"])
            positions = [c for c in glyphs if c["top"]>44 and c["bottom"]<paper.height-45]
            body = [c for c in positions if c["x0"]<34 or c["x1"]>paper.width-34]
            if number > 1 and body:
                outliers.append([number, "".join(c["text"] for c in body)[:90],
                                 round(min(c["x0"] for c in body),2),round(max(c["x1"] for c in body),2)])
            if any(c["top"]<0 or c["bottom"]>paper.height or c["x0"]<0 or c["x1"]>paper.width
                   for c in glyphs):
                errors.append([number,"text outside paper"])
            if positions:
                margins.append([number,round(min(c["x0"] for c in positions),1),
                                round(paper.width-max(c["x1"] for c in positions),1)])
            characters += len(glyphs)
            images += len(paper.images)
            summary.append([number,len(positions),len(paper.images),text.strip().splitlines()[2:4]])
            page = doc[n]
            bmp = page.render(scale=1.32)
            photo = bmp.to_pil().convert("RGB")
            if photo.getextrema()[0][0] >= 235:
                errors.append([number, "empty raster"])
            if n % batch == 0:
                count = min(batch,pages-n)
                sheet = Image.new("RGB", ((width+space)*5+space,(height+21)*((count+4)//5)+space), (32,40,48))
            photo.thumbnail((width,height),Image.Resampling.LANCZOS)
            x = space + n%5*(width+space)
            y = space + (n % batch)//5*(height+21)
            sheet.paste(photo,(x,y))
            ImageDraw.Draw(sheet).text((x+2,y+height+2),f"{code.upper()}   {number:02d}",fill=(224,231,235))
            if number%batch == 0 or number == pages:
                sheet.save(out/f"{code}-{n//batch+1}.jpg", quality=93, subsampling=0)
            bmp.close()
            page.close()
            paper.close()
    doc.close()
    if len(equations) < 2:
        errors.append("The home geometry calculation must remain searchable")
    result = {"equations":equations,"pages":pages,"sha256":digest,"characters":characters,"links":links,
              "external":external,"images":images,"bookmarks":len(anchors),"fonts":fonts,
              "range":outliers,"errors":errors,"details":summary,"anchors":anchors,"margins":margins}
    (out/f"{code}.json").write_text(json.dumps(result,ensure_ascii=False,indent=2), encoding="utf-8")
    print(code,pages,"pages",characters,"glyphs",links,"internal",external,"external",len(anchors),"bookmarks",images,"images",len(outliers),"margin checks",len(errors),"errors",flush=True)
    return errors


findings = inspect("zh")+inspect("en")
if findings:
    print(findings[:5])
    sys.exit(1)
