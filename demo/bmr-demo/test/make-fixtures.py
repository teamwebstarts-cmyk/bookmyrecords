import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "fixtures")
os.makedirs(OUT, exist_ok=True)

import fitz
from PIL import Image, ImageDraw, ImageFont
import openpyxl
import docx


def make_digital_pdf():
    BK = chr(92)
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    lines = [
        "AUDIT REPORT FY 2024-25",
        "M/s Sharma Traders Pvt Ltd",
        "GSTIN: 27ABCDE1234F1Z5",
        "",
        "Total Revenue 12,500,000",
        "Previous Year Revenue 10,000,000",
        "Cost of Goods Sold 8,750,000",
        "Gross Profit 3,750,000",
        "Net Profit 1,250,000",
        "Total Expenses 2,180,000",
        "Total Assets 9,000,000",
        "Current Assets 4,500,000",
        "Current Liabilities 3,000,000",
        "Inventory 1,500,000",
        "Trade Receivables 1,200,000",
        "Trade Payables 2,100,000",
        "Total Borrowings 2,500,000",
        "Net Worth 4,400,000",
        "Cash and Bank Balance 800,000",
        "Total Employees 18",
        "Total Salary Cost 5,400,000",
        "Tax Notices Pending 1",
    ]
    y = 60
    for line in lines:
        if line:
            page.insert_text((50, y), line, fontsize=12, fontname="helv")
        y += 22
    doc.save(os.path.join(OUT, "digital-audit-report.pdf"))
    doc.close()


def make_scanned_pdf():
    img = Image.new("RGB", (1400, 900), "white")
    draw = ImageDraw.Draw(img)
    font = None
    for name in ("arial.ttf", "C:/Windows/Fonts/arial.ttf", "DejaVuSans.ttf"):
        try:
            font = ImageFont.truetype(name, 40)
            break
        except Exception:
            font = None
    if font is None:
        font = ImageFont.load_default()
    lines = [
        "SCANNED FINANCIAL SUMMARY",
        "Total Revenue 12,500,000",
        "Net Profit 1,250,000",
        "Total Assets 9,000,000",
        "Current Assets 4,500,000",
        "Current Liabilities 3,000,000",
    ]
    y = 80
    for line in lines:
        draw.text((80, y), line, fill="black", font=font)
        y += 110
    png_path = os.path.join(OUT, "_scanned_temp.png")
    img.save(png_path)
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(page.rect, filename=png_path)
    doc.save(os.path.join(OUT, "scanned-statement.pdf"))
    doc.close()
    os.remove(png_path)


def make_xlsx():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "PnL"
    ws.append(["Metric", "Amount"])
    ws.append(["Total Revenue", 12500000])
    ws.append(["Cost of Goods Sold", 8750000])
    ws.append(["Gross Profit", 3750000])
    ws.append(["Net Profit", 1250000])
    ws.append(["Total Expenses", 2180000])
    ws2 = wb.create_sheet("Balance Sheet")
    ws2.append(["Metric", "Amount"])
    ws2.append(["Total Assets", 9000000])
    ws2.append(["Current Assets", 4500000])
    ws2.append(["Current Liabilities", 3000000])
    ws2.append(["Inventory", 1500000])
    ws2.append(["Trade Receivables", 1200000])
    ws2.append(["Trade Payables", 2100000])
    ws2.append(["Total Borrowings", 2500000])
    ws2.append(["Net Worth", 4400000])
    ws2.append(["Cash and Bank Balance", 800000])
    wb.save(os.path.join(OUT, "financials.xlsx"))


def make_docx():
    d = docx.Document()
    d.add_paragraph("Standard Operating Procedure for Finance and Sales")
    d.add_paragraph("We use Tally for accounting and Zoho CRM for sales tracking.")
    d.add_paragraph("Daily cloud backup is enabled for all systems.")
    d.add_paragraph("MIS report is reviewed in the monthly management meeting.")
    d.add_paragraph("Employee handbook and HR policy are documented.")
    table = d.add_table(rows=1, cols=2)
    table.rows[0].cells[0].text = "Metric"
    table.rows[0].cells[1].text = "Value"
    rows = [
        ("Total Revenue", "12500000"),
        ("Gross Profit", "3750000"),
        ("Net Profit", "1250000"),
        ("Total Employees", "18"),
        ("Total Salary Cost", "5400000"),
    ]
    for k, v in rows:
        cells = table.add_row().cells
        cells[0].text = k
        cells[1].text = v
    d.save(os.path.join(OUT, "notes.docx"))


if __name__ == "__main__":
    make_digital_pdf()
    make_scanned_pdf()
    make_xlsx()
    make_docx()
    print("fixtures written to", OUT)
