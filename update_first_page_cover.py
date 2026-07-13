from copy import deepcopy
from datetime import datetime
from pathlib import Path
import shutil

from docx import Document
from docx.enum.section import WD_SECTION_START
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


DOCX = Path("AI电商内容增长智能助手_Investor_Product_Brief.docx")
BACKUP = DOCX.with_name(f"{DOCX.stem}_before_cover_update_{datetime.now():%Y%m%d_%H%M%S}.docx")

TITLE = "增长文案智能助手"
SUBTITLE = "面向电商内容生产的产品商业计划文档"
DATE_TEXT = "2026 年 6 月"

FONT = "Microsoft YaHei"
TITLE_COLOR = RGBColor(15, 42, 77)
MUTED = RGBColor(105, 105, 105)
LINE_COLOR = "1E73D8"


def set_run_font(run, size=None, bold=None, color=None):
    run.font.name = FONT
    run._element.rPr.rFonts.set(qn("w:ascii"), FONT)
    run._element.rPr.rFonts.set(qn("w:hAnsi"), FONT)
    run._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color is not None:
        run.font.color.rgb = color


def add_bottom_border(paragraph, color=LINE_COLOR, size="10"):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = p_pr.find(qn("w:pBdr"))
    if p_bdr is None:
        p_bdr = OxmlElement("w:pBdr")
        p_pr.append(p_bdr)
    bottom = p_bdr.find(qn("w:bottom"))
    if bottom is None:
        bottom = OxmlElement("w:bottom")
        p_bdr.append(bottom)
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), size)
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), color)


def add_cover_paragraphs(doc):
    created = []

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(190)
    spacer.paragraph_format.space_after = Pt(0)
    created.append(spacer._p)

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.LEFT
    title.paragraph_format.left_indent = Inches(0.62)
    title.paragraph_format.space_after = Pt(52)
    title.paragraph_format.line_spacing = 1.0
    r = title.add_run(TITLE)
    set_run_font(r, size=22, bold=False, color=TITLE_COLOR)
    created.append(title._p)

    rule = doc.add_paragraph()
    rule.paragraph_format.left_indent = Inches(0.62)
    rule.paragraph_format.right_indent = Inches(0.50)
    rule.paragraph_format.space_before = Pt(0)
    rule.paragraph_format.space_after = Pt(22)
    add_bottom_border(rule)
    created.append(rule._p)

    subtitle = doc.add_paragraph()
    subtitle.paragraph_format.left_indent = Inches(0.64)
    subtitle.paragraph_format.space_after = Pt(22)
    r = subtitle.add_run(SUBTITLE)
    set_run_font(r, size=13, color=MUTED)
    created.append(subtitle._p)

    date = doc.add_paragraph()
    date.paragraph_format.left_indent = Inches(0.64)
    date.paragraph_format.space_after = Pt(0)
    r = date.add_run(DATE_TEXT)
    set_run_font(r, size=12.5, color=MUTED)
    created.append(date._p)

    page_break = doc.add_paragraph()
    page_break.add_run().add_break(WD_BREAK.PAGE)
    created.append(page_break._p)

    return created


def clear_first_page_header_footer(doc):
    section = doc.sections[0]
    section.different_first_page_header_footer = True
    for paragraph in section.first_page_header.paragraphs:
        paragraph.clear()
    for paragraph in section.first_page_footer.paragraphs:
        paragraph.clear()


def remove_old_cover_blocks(doc):
    body = doc.element.body
    # The existing document begins with: title paragraph, subtitle paragraph,
    # one intro callout table, then a blank paragraph. Remove only this cover block.
    for idx in [3, 2, 1, 0]:
        if idx < len(body) and body[idx].tag != qn("w:sectPr"):
            body.remove(body[idx])


def move_elements_to_front(doc, elements):
    body = doc.element.body
    for el in elements:
        body.remove(el)
    for el in reversed(elements):
        body.insert(0, el)


def main():
    if not DOCX.exists():
        raise FileNotFoundError(DOCX)

    shutil.copy2(DOCX, BACKUP)
    doc = Document(DOCX)

    clear_first_page_header_footer(doc)
    remove_old_cover_blocks(doc)
    cover_elements = add_cover_paragraphs(doc)
    move_elements_to_front(doc, cover_elements)

    doc.save(DOCX)
    print(f"updated={DOCX}")
    print(f"backup={BACKUP}")


if __name__ == "__main__":
    main()
