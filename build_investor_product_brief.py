from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


OUTPUT = "AI电商内容增长智能助手_Investor_Product_Brief.docx"
MOCKUP = "product_effect_mockup.png"

BLUE = RGBColor(31, 78, 121)
DARK = RGBColor(31, 31, 31)
MUTED = RGBColor(90, 90, 90)
LIGHT_BLUE = "EAF2F8"
LIGHT_GRAY = "F2F4F7"
PALE_YELLOW = "FFF7E6"


def set_run_font(run, size=None, bold=None, color=None):
    run.font.name = "Microsoft YaHei"
    run._element.rPr.rFonts.set(qn("w:ascii"), "Microsoft YaHei")
    run._element.rPr.rFonts.set(qn("w:hAnsi"), "Microsoft YaHei")
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color is not None:
        run.font.color.rgb = color


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_width(cell, width):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_w = tc_pr.find(qn("w:tcW"))
    if tc_w is None:
        tc_w = OxmlElement("w:tcW")
        tc_pr.append(tc_w)
    tc_w.set(qn("w:w"), str(width))
    tc_w.set(qn("w:type"), "dxa")


def set_table_borders(table, color="D0D7DE", size="6"):
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = borders.find(qn(f"w:{edge}"))
        if element is None:
            element = OxmlElement(f"w:{edge}")
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def set_cell_margins(table, top=90, start=130, bottom=90, end=130):
    tbl_pr = table._tbl.tblPr
    margins = tbl_pr.first_child_found_in("w:tblCellMar")
    if margins is None:
        margins = OxmlElement("w:tblCellMar")
        tbl_pr.append(margins)
    for side, value in {"top": top, "start": start, "bottom": bottom, "end": end}.items():
        node = margins.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            margins.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def add_para(doc, text="", size=10.5, bold=False, color=DARK, after=6, before=0, align=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(before)
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.18
    if align is not None:
        p.alignment = align
    if text:
        r = p.add_run(text)
        set_run_font(r, size=size, bold=bold, color=color)
    return p


def add_heading(doc, text, level=1):
    p = doc.add_paragraph(style=f"Heading {level}")
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.space_before = Pt(14 if level == 1 else 9)
    p.paragraph_format.space_after = Pt(6)
    r = p.add_run(text)
    set_run_font(r, size=15 if level == 1 else 12.2, bold=True, color=BLUE if level == 1 else DARK)
    return p


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.15
        r = p.add_run(item)
        set_run_font(r, size=10.5, color=DARK)


def add_callout(doc, title, body, fill=LIGHT_BLUE):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.allow_autofit = False
    set_table_borders(table, color="D6E4F0", size="4")
    set_cell_margins(table, top=120, bottom=120, start=160, end=160)
    cell = table.cell(0, 0)
    set_cell_width(cell, 9360)
    set_cell_shading(cell, fill)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(title)
    set_run_font(r, size=10.5, bold=True, color=BLUE)
    p2 = cell.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    p2.paragraph_format.line_spacing = 1.15
    r2 = p2.add_run(body)
    set_run_font(r2, size=10.5, color=DARK)
    add_para(doc, "", after=3)


def add_table(doc, headers, rows, widths):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.allow_autofit = False
    set_table_borders(table)
    set_cell_margins(table)

    for idx, text in enumerate(headers):
        cell = table.rows[0].cells[idx]
        set_cell_width(cell, widths[idx])
        set_cell_shading(cell, LIGHT_GRAY)
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(text)
        set_run_font(r, size=9.5, bold=True, color=DARK)

    for row in rows:
        cells = table.add_row().cells
        for idx, text in enumerate(row):
            cell = cells[idx]
            set_cell_width(cell, widths[idx])
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.1
            r = p.add_run(text)
            set_run_font(r, size=9.2, color=DARK)

    add_para(doc, "", after=4)
    return table


def setup_document():
    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(0.85)
    section.bottom_margin = Inches(0.85)
    section.left_margin = Inches(0.9)
    section.right_margin = Inches(0.9)
    section.header_distance = Inches(0.45)
    section.footer_distance = Inches(0.45)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Microsoft YaHei"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    normal.font.size = Pt(10.5)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.18

    for level, size, color in [(1, 15, BLUE), (2, 12.2, DARK)]:
        style = styles[f"Heading {level}"]
        style.font.name = "Microsoft YaHei"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = color

    for list_style in ("List Bullet", "List Number"):
        style = styles[list_style]
        style.font.name = "Microsoft YaHei"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
        style.font.size = Pt(10.5)
        style.paragraph_format.space_after = Pt(4)

    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = header.add_run("Investor Product Brief | 增长文案智能助手")
    set_run_font(r, size=8.5, color=MUTED)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = footer.add_run("Confidential Draft - 市场数据需正式核验来源")
    set_run_font(r, size=8.5, color=MUTED)
    return doc


def add_mockup(doc):
    if not Path(MOCKUP).exists():
        return
    add_heading(doc, "2. 产品效果图", 1)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(4)
    run = p.add_run()
    run.add_picture(MOCKUP, width=Inches(6.55))
    caption = doc.add_paragraph()
    caption.alignment = WD_ALIGN_PARAGRAPH.CENTER
    caption.paragraph_format.space_after = Pt(8)
    r = caption.add_run("示意图：同一个产品界面内完成商品信息录入、文案生成、风险提醒、素材保存和套餐入口。")
    set_run_font(r, size=8.8, color=MUTED)


def build():
    doc = setup_document()

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_before = Pt(24)
    title.paragraph_format.space_after = Pt(8)
    r = title.add_run("增长文案智能助手")
    set_run_font(r, size=24, bold=True, color=BLUE)

    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.paragraph_format.space_after = Pt(16)
    r = subtitle.add_run("面向非技术投资人的产品商业计划文档 / Investor Product Brief")
    set_run_font(r, size=12, color=MUTED)

    add_callout(
        doc,
        "一句话介绍",
        "一款面向中国电商团队的人工智能文案工具。商家输入商品信息后，系统帮助生成原创短视频脚本、直播话术、种草文案、商品卖点和风险提醒，并把内容沉淀到素材库中。",
    )

    add_heading(doc, "1. 产品是什么", 1)
    add_para(
        doc,
        "增长文案智能助手是一个统一产品，不拆成多个独立产品。它服务电商团队每天都要面对的内容工作：写标题、写脚本、提炼卖点、准备直播话术、写种草文案、整理素材，并在发布前检查敏感表达。",
    )
    add_para(
        doc,
        "用户不需要懂技术。只要输入商品名称、价格、目标人群、核心卖点、品牌语气和目标平台，系统就会输出适合不同场景的原创内容。产品也会提醒极限词、夸大宣传、医疗、减肥、母婴、金融等敏感表达风险。",
    )
    add_callout(
        doc,
        "核心定位",
        "它不是竞品文案搬运工具，而是一个帮助电商团队更快、更稳定、更低风险地产出原创营销内容的工作台。",
        fill=PALE_YELLOW,
    )

    add_mockup(doc)

    add_heading(doc, "3. 客户是谁", 1)
    add_para(doc, "产品面向同一类大需求：需要持续生产电商内容的团队。不同客户购买同一个产品，只是选择不同订阅套餐或按使用量付费。")
    add_table(
        doc,
        ["客户群", "每天面对的问题", "购买理由"],
        [
            ["中小电商商家", "缺少专职内容团队，但每天都要写商品和引流文案", "用较低成本获得稳定内容产出"],
            ["代运营公司", "同时服务多个客户，需要批量交付文案和素材", "提高交付效率，减少对资深运营个人经验的依赖"],
            ["直播团队", "需要频繁准备直播预热、开场、互动和转化话术", "让话术更快更新，并减少不合规表达"],
            ["短视频团队", "需要不断测试标题、开场话术、口播脚本和付费投放素材", "提高内容测试速度，降低试错成本"],
            ["品牌内容团队", "要保持品牌语气，又要适配不同平台风格", "让内容更统一，也更容易管理"],
            ["社群和老客户运营团队", "要持续触达老客户，但不能过度营销或夸大承诺", "提高触达效率，同时减少表达风险"],
        ],
        widths=[2100, 3900, 3360],
    )

    add_heading(doc, "4. 客户为什么愿意付费", 1)
    add_bullets(
        doc,
        [
            "这是高频需求：电商团队几乎每天都要生产标题、脚本、话术、卖点和素材。",
            "人工成本高：一个成熟运营或内容策划的成本较高，中小商家难以长期配置完整团队。",
            "经验难复制：爆款文案依赖经验，新人很难稳定写出能用的内容。",
            "平台差异明显：抖音、快手、小红书、视频号、社群和朋友圈的表达方式不同。",
            "合规压力上升：极限词、虚假宣传和敏感行业表达都可能带来处罚或投诉。",
            "团队管理需要工具：代运营和品牌团队需要保存文案、版本、商品素材和历史生成记录。",
        ],
    )

    add_heading(doc, "5. 产品核心内容", 1)
    add_table(
        doc,
        ["产品能力", "用户能得到什么"],
        [
            ["商品卖点提炼", "把普通商品信息整理成更适合传播的卖点、使用场景和人群痛点。"],
            ["短视频内容生成", "生成标题、3 秒开场话术、30 秒或 60 秒口播脚本和付费投放素材。"],
            ["直播话术生成", "生成直播预热、开场、互动、答疑、催单和转化话术。"],
            ["图文种草文案", "生成适合小红书、商品详情页、朋友圈和社群的内容表达。"],
            ["优秀内容结构参考", "从公开样本中提炼结构、表达方式和引导下单的方法，不复制原文。"],
            ["风险提醒", "提示极限词、夸大宣传、敏感行业表达、平台敏感词和相似度风险。"],
            ["素材库", "保存商品素材、生成结果、历史版本、团队收藏和可导出的文档。"],
            ["收费后台", "管理用户、套餐、订单、额度、成本、生成记录、敏感词库和内容审查。"],
        ],
        widths=[2500, 6860],
    )

    add_heading(doc, "6. 产品如何使用", 1)
    add_table(
        doc,
        ["步骤", "用户操作", "系统结果"],
        [
            ["第一步", "录入商品名称、目标人群、卖点、价格、品牌语气和目标平台", "系统理解商品和营销目标"],
            ["第二步", "选择要生成的内容类型，例如短视频脚本、直播话术、种草文案或商品卖点", "系统生成多组原创文案供选择"],
            ["第三步", "查看风险提醒，收藏满意文案，导出给团队或客户", "内容进入素材库，可复用、可管理、可追溯"],
        ],
        widths=[1400, 4200, 3760],
    )

    add_heading(doc, "7. 收费模式：一个产品，多种付费方式", 1)
    add_para(
        doc,
        "产品不需要拆成多个复杂版本。商业上采用“同一个产品，不同客户买不同套餐，超出额度后按量付费”的方式。这样投资人更容易理解，客户也更容易选择。",
    )
    add_table(
        doc,
        ["收费方式", "适合客户", "收费逻辑"],
        [
            ["订阅套餐", "个人商家、小团队、代运营公司、品牌内容团队", "按月或按年付费，套餐内包含一定生成次数、商品数量、成员数量和导出次数。"],
            ["按量计费", "内容生产频率不稳定，或短期活动量突然增加的客户", "按生成次数、公开资料参考次数、导出次数、商品数量或团队成员数额外付费。"],
            ["企业服务包", "大型品牌、连锁商家、大型代运营公司", "仍使用同一个产品，但购买更高额度、专属模板、专属敏感词库、培训和客户成功服务。"],
        ],
        widths=[2200, 3300, 3860],
    )

    add_heading(doc, "8. 建议套餐", 1)
    add_table(
        doc,
        ["套餐", "面向用户", "包含内容", "收入作用"],
        [
            ["体验套餐", "首次试用用户", "少量生成次数、基础模板、有限导出", "降低试用门槛，获得潜在客户"],
            ["个人套餐", "单店商家、个人运营", "常用文案生成、商品卖点、基础风险提醒", "覆盖低客单价但数量大的客户"],
            ["团队套餐", "代运营、直播团队、短视频团队", "更多生成次数、多人协作、素材库、批量导出、团队管理", "提升客单价和续费率"],
            ["企业套餐", "品牌方、大型代运营公司", "高额度、专属模板、专属敏感词库、服务支持、使用报表", "形成高客单价收入"],
            ["按量包", "所有客户", "额外生成次数、额外导出次数、额外商品数量、额外团队成员", "把高频使用转化为增量收入"],
        ],
        widths=[1500, 2400, 3960, 1500],
    )

    add_heading(doc, "9. 市场机会", 1)
    add_para(
        doc,
        "中国直播电商、短视频电商和内容电商仍在快速发展。商家获取用户越来越依赖内容，内容质量直接影响点击、咨询、下单和复购。与此同时，人工智能正在进入电商文案、直播脚本、商品详情页和营销素材生产环节，内容工具有机会成为电商团队的日常工作软件。",
    )
    add_para(
        doc,
        "公开行业资料中已有关于直播电商交易规模、短视频用户规模、职业主播增长和人工智能营销工具普及的表述。正式对外融资材料中，所有市场规模、监管政策和行业数据都需要核验原始来源、发布日期和统计口径。",
    )

    add_heading(doc, "10. 产品边界和合规原则", 1)
    add_bullets(
        doc,
        [
            "不绕过平台验证码、登录限制或反爬措施。",
            "不批量抓取或售卖他人完整视频文案库。",
            "不支持一键搬运、洗稿、复刻竞品文案。",
            "不采集达人联系方式、私信、粉丝个人信息等敏感数据。",
            "不自动评论、自动私信、自动养号、自动刷量。",
            "不承诺“全网实时查询所有内容”。",
            "公开样本只用于理解趋势和结构，最终输出必须是原创内容。",
            "保存来源链接、时间和用途说明，支持投诉、删除和来源追溯。",
            "风险提醒不替代律师、监管机构或平台官方审核结论。",
        ],
    )

    add_heading(doc, "11. 竞争壁垒", 1)
    add_para(
        doc,
        "这类产品的壁垒不是抓取能力，而是长期积累的电商行业内容经验和团队工作流。客户使用越久，商品资料、品牌语气、历史文案、素材版本和效果反馈沉淀越多，迁移成本越高。",
    )
    add_bullets(
        doc,
        [
            "更懂电商行业的文案模板。",
            "更细的商品卖点提炼方法。",
            "更完整的平台表达经验。",
            "更实用的敏感词和风险提醒库。",
            "团队长期使用后沉淀的素材、版本和效果数据。",
            "与代运营、直播团队、品牌内容团队的日常流程结合更深。",
        ],
    )

    add_heading(doc, "12. 投资人应关注的亮点", 1)
    add_bullets(
        doc,
        [
            "产品容易理解：就是帮助电商团队更快写出可用、原创、低风险的营销内容。",
            "客户群清晰：中小商家、代运营、直播团队、短视频团队、品牌内容团队和社群运营团队。",
            "付费理由直接：节省人工成本，提高内容产出速度，降低发布风险。",
            "收入模型清晰：同一个产品，通过订阅套餐和按量计费覆盖不同客户。",
            "扩展空间明确：从文案生成进入素材管理、团队协作和内容资产沉淀。",
            "合规边界清楚：不依赖非法抓取、不做搬运、不做刷量，长期经营风险更低。",
        ],
    )

    add_heading(doc, "附录：正式对外版需要核验的信息", 1)
    add_para(
        doc,
        "以下内容仅作为市场背景方向。正式融资材料、对外发布文件或路演稿中，必须核验原始来源、发布日期、统计口径和引用权限。",
    )
    add_bullets(
        doc,
        [
            "直播电商交易规模、用户规模和行业增长数据。",
            "短视频用户规模、内容消费时长和直播电商渗透率数据。",
            "人工智能内容生产进入电商营销、直播脚本、商品详情页和付费投放素材生产的行业报告。",
            "广告法、直播电商治理、短视频内容治理和人工智能内容治理相关监管资料。",
        ],
    )

    doc.save(OUTPUT)


if __name__ == "__main__":
    build()
