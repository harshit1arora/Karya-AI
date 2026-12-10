from __future__ import annotations

import io
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape


def render_dossier(dossier: dict, status: str) -> bytes:
    env = Environment(loader=FileSystemLoader(Path(__file__).parent / "templates"), autoescape=select_autoescape())
    html = env.get_template("dossier.html").render(dossier=dossier, status=status)
    try:
        from weasyprint import HTML
        return HTML(string=html).write_pdf()
    except (ImportError, OSError):
        # Windows development machines often lack WeasyPrint's Pango runtime.
        # The deployed Linux image includes it; this keeps local exports usable.
        return _reportlab_fallback(dossier, status)


def _reportlab_fallback(dossier: dict, status: str) -> bytes:
    from xml.sax.saxutils import escape

    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib.pagesizes import A4
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

    output = io.BytesIO()
    doc = SimpleDocTemplate(output, pagesize=A4, leftMargin=42, rightMargin=42)
    styles = getSampleStyleSheet()
    task = dossier["task"]
    blocks = [Paragraph("KAARYA AI - Expert dossier", styles["Title"]),
              Paragraph(f"{escape(status)} | {escape(dossier['generatedAt'])}", styles["Normal"]), Spacer(1, 12),
              Paragraph(escape(task["title"]), styles["Heading2"]),
              Paragraph(f"{escape(task['code'])} | Pack {escape(task['packId'])} v{escape(task['packVersion'])}", styles["Normal"])]
    if task.get("synthetic"):
        blocks.append(Paragraph("SYNTHETIC DEMO DATA", styles["Heading3"]))
    blocks.append(Paragraph("Observations and evidence", styles["Heading2"]))
    rows = [["Field", "Value", "State", "Evidence ID"]]
    for name, field in task["fields"].items():
        rows.append([name, str(field.get("value") if field.get("value") is not None else "Unresolved"),
                     field.get("state", ""), field.get("evidenceId") or "Derived / none"])
    table = Table(rows, repeatRows=1, hAlign="LEFT")
    table.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e9eef6")),
                               ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#cbd5e1")),
                               ("FONTSIZE", (0, 0), (-1, -1), 7), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
    blocks.append(table)
    blocks.append(Paragraph("Evidence register", styles["Heading2"]))
    for evidence in task["evidence"]:
        blocks.append(Paragraph(escape(
            f"{evidence['id']} | {evidence['type']} | {evidence['stepId']} | "
            f"quality: {evidence['quality']} | SHA-256: {evidence.get('sha256') or 'text note'}"
        ), styles["Normal"]))
    blocks.append(Paragraph("Validation and open questions", styles["Heading2"]))
    for rule in task["validation"]:
        if rule["result"] != "pass":
            blocks.append(Paragraph(escape(f"{rule['result'].upper()} {rule['ruleId']}: {rule['reason']}"), styles["Normal"]))
    for escalation in task["escalations"]:
        blocks.append(Paragraph(escape(f"Escalation: {escalation['workerRequest']} ({escalation['status']})"), styles["Normal"]))
    blocks.append(Paragraph("Expert review", styles["Heading2"]))
    review = task["reviewer"]
    blocks.append(Paragraph(escape(
        f"{review.get('name') or 'Awaiting qualified reviewer'} | "
        f"{review.get('qualification') or ''} | {review.get('signedAt') or ''}"
    ), styles["Normal"]))
    if review.get("conclusion"):
        blocks.append(Paragraph(escape(review["conclusion"]), styles["Normal"]))
    if review.get("remarks"):
        blocks.append(Paragraph(escape(review["remarks"]), styles["Normal"]))
    blocks.append(Spacer(1, 12))
    blocks.append(Paragraph(escape(f"Audit head: {dossier.get('auditHead') or 'none'}"), styles["Normal"]))
    doc.build(blocks)
    return output.getvalue()
