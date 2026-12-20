"""Editable 16:9 PowerPoint. Text is paginated and evidence is stored in slide notes."""

import re
from io import BytesIO
from textwrap import wrap
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE
from pptx.util import Inches, Pt
from .sources import video_url

THEMES = {
    "Fieldwork": ["163F35", "E5F58F", "F6F3E8", "1C332E", "21634F", "Georgia"],
    "Bauhaus": ["FF6944", "22201E", "FFF5EA", "24211F", "A83217", "Arial"],
    "Blueprint": ["203FB5", "DAE5FF", "F0F5FF", "162854", "264BCA", "Aptos Display"],
    "Nocturne": ["252132", "EDCBFA", "201E2A", "FAF6FF", "E0A8FC", "Georgia"],
}
LABELS = {
    "Fieldwork": "FIELDWORK",
    "Bauhaus": "BAUHAUS",
    "Blueprint": "BLUEPRINT",
    "Nocturne": "NOCTURNE",
}


def fix(s):
    return re.sub(r"[\x00-\x08\x0B-\x1F\x7F]", "", str(s))


def linebreak(s, n):
    # Reserve space for wider scripts and long words.
    wide = sum(ord(ch) > 255 for ch in s) > len(s) * 0.25
    cap = int(n * 0.70) if wide else n
    return [
        line for p in s.splitlines() for line in wrap(p, width=cap, break_on_hyphens=False)
    ] or [""]


def presentation(title, theme, chapters, compact=False, quiz=True):
    cover, accent, paper, ink, link, font = THEMES[theme]
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    prs.core_properties.title = fix(title)[:240]
    prs.core_properties.author = "StudyDeck"

    def slide(bg):
        page = prs.slides.add_slide(prs.slide_layouts[6])
        f = page.background.fill
        f.solid()
        f.fore_color.rgb = RGBColor.from_string(bg)
        return page

    def shape(p, x, y, w, h, color, kind=MSO_SHAPE.RECTANGLE, rot=0):
        obj = p.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
        obj.rotation = rot
        obj.fill.solid()
        obj.fill.fore_color.rgb = RGBColor.from_string(color)
        obj.line.fill.background()

    def text(p, s, x, y, w, h, pt, c, bold=False, face="Aptos", url=""):
        box = p.shapes.add_textbox(*map(Inches, (x, y, w, h)))
        f = box.text_frame
        f.margin_top = f.margin_bottom = f.margin_left = f.margin_right = 0
        f.word_wrap = True
        f.vertical_anchor = MSO_ANCHOR.MIDDLE
        f.auto_size = MSO_AUTO_SIZE.TEXT_TO_FIT_SHAPE
        f.text = fix(s)
        for para in f.paragraphs:
            para.space_after = Pt(0)
            para.space_before = Pt(0)
            para.line_spacing = 1.04
            for r in para.runs:
                if url:
                    r.hyperlink.address = url
                r.font.name = face
                r.font.size = Pt(pt)
                r.font.bold = bold
                r.font.color.rgb = RGBColor.from_string(c)
        return box

    p = slide(cover)
    text(p, "STUDYDECK     /     " + LABELS[theme], 0.78, 0.65, 7, 0.3, 12, accent, True)
    text(p, title, 0.76, 1.44, 7.4, 4.48, 46 if len(title) < 54 else 32, accent, False, font)
    text(
        p,
        f"{len(chapters):02d}   SOURCES" if len(chapters) > 1 else "01   SOURCE",
        0.78,
        6.56,
        6,
        0.32,
        12,
        accent,
        True,
    )
    for i in range(6):
        if theme == "Fieldwork":
            shape(p, 8.6 + i * 0.58, 1.4, 1.1, 4.5, accent, MSO_SHAPE.OVAL, 18)
            shape(p, 8.68 + i * 0.58, 1.45, 0.90, 4.40, cover, MSO_SHAPE.OVAL, 18)
        elif theme == "Blueprint":
            shape(p, 8.35 + i * 0.35, 1.35 + i * 0.34, 2.45, 2.45, accent)
            shape(p, 8.39 + i * 0.35, 1.39 + i * 0.34, 2.37, 2.37, cover)
        elif theme == "Bauhaus":
            shape(
                p,
                8.65 + (i % 2) * 1.83,
                1 + i // 2 * 1.84,
                1.8,
                1.8,
                accent,
                MSO_SHAPE.OVAL if i % 3 else MSO_SHAPE.RIGHT_TRIANGLE,
            )
        else:
            shape(
                p,
                8.45 + i * 0.32,
                1.25 + i * 0.32,
                4.2 - i * 0.55,
                4.2 - i * 0.55,
                accent if i % 2 == 0 else cover,
                MSO_SHAPE.OVAL,
            )

    def pages(chapter, number, heading, lines, label, sec=None, evidence=""):
        blocks = []
        for idx, s in enumerate(lines, 1):
            ls = linebreak(s, 66)
            for j in range(0, len(ls), 8):
                blocks.append(
                    (
                        str(idx).zfill(2) if j == 0 else "+",
                        "\n".join(ls[j : j + 8]),
                        len(ls[j : j + 8]) * 0.39 + 0.36,
                    )
                )
        remaining = 0
        for counter, (num, body, height) in enumerate(blocks):
            if remaining < height:
                p = slide(paper)
                text(p, f"{number:02d}   /   {label}", 0.75, 0.41, 4.1, 0.28, 11, link, True)
                text(p, chapter["title"][:76], 5.15, 0.40, 7.3, 0.31, 10, ink)
                text(
                    p,
                    heading + ("   /   …" if counter else ""),
                    0.71,
                    0.91,
                    11.9,
                    1.18,
                    29,
                    ink,
                    False,
                    font,
                )
                shape(p, 0.75, 2.27, 11.8, 0.022, link)
                vid = video_url(chapter["vid"])
                stamp = f"{sec // 60}:{sec % 60:02}" if sec is not None else ""
                if vid and stamp:
                    vid += "&t=" + str(sec) + "s"
                text(
                    p,
                    ("YouTube  " + stamp if vid else "StudyDeck    " + stamp),
                    0.75,
                    6.89,
                    6,
                    0.26,
                    11,
                    link,
                    True,
                    url=vid,
                )
                text(p, f"{len(prs.slides):03}", 11.94, 6.88, 0.65, 0.26, 11, ink, True)
                p.notes_slide.notes_text_frame.text = fix(
                    "\n".join(x for x in [chapter["title"], vid, stamp, evidence] if x)
                )
                y, remaining = 2.54, 4.13
            text(p, num, 0.77, y, 0.7, height - 0.2, 13, link, True)
            text(p, body, 1.55, y, 10.95, height - 0.2, 20 if height < 2 else 18, ink)
            remaining -= height
            y += height

    for n, ch in enumerate(chapters, 1):
        summary = ch["summary"] or " • ".join(r["title"] for r in ch["items"])
        pages(ch, n, ch["title"], [summary], "OVERVIEW")
        if not compact:
            if len(ch["items"]) >= 2:
                for start in range(0, len(ch["items"]), 6):
                    group = ch["items"][start : start + 6]
                    p = slide(paper)
                    text(p, "LECTURE MAP    /    " + str(n), 0.78, 0.5, 10, 0.44, 12, link, True)
                    text(p, ch["title"], 0.76, 1.02, 11.8, 1.18, 29, ink, False, font)
                    shape(p, 1.02, 2.98, 0.04, 0.7 * ((len(group) + 1) // 2 - 1) * 2, link) if len(
                        group
                    ) > 2 else None
                    for i, r in enumerate(group):
                        x = 0.8 + (i % 2) * 6
                        y = 2.75 + (i // 2) * 1.4
                        shape(p, x, y, 0.5, 0.5, link, MSO_SHAPE.OVAL)
                        text(p, str(start + i + 1), x + 0.115, y, 0.35, 0.5, 12, paper, True)
                        text(p, r["title"], x + 0.75, y - 0.22, 4.75, 0.98, 17, ink, True)
                    text(p, "STUDYDECK", 0.75, 6.9, 7, 0.3, 10, link, True)
            for r in ch["items"]:
                pages(ch, n, r["title"], r["bullets"], "CONCEPT", r["sec"], r["evidence"])
        if quiz:
            pairs = [r for r in ch["items"] if r["q"] and r["a"]]
            if compact:
                pairs = pairs[:1]
            for start in range(0, len(pairs), 4):
                group = pairs[start : start + 4]
                pages(ch, n, "Recall", [r["q"] for r in group], "QUESTIONS")
                pages(ch, n, "Review", [r["a"] for r in group], "ANSWERS")
    buf = BytesIO()
    prs.save(buf)
    buf.seek(0)
    return buf
