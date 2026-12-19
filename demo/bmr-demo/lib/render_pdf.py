import os
import sys

if len(sys.argv) < 4:
    sys.stderr.write("usage: render_pdf.py pdf_path out_dir page_arg [scale]\n")
    sys.exit(2)

pdf_path = sys.argv[1]
out_dir = sys.argv[2]
page_arg = sys.argv[3]
scale = float(sys.argv[4]) if len(sys.argv) > 4 else 2.0

import fitz

os.makedirs(out_dir, exist_ok=True)
doc = fitz.open(pdf_path)
try:
    total = doc.page_count
    if page_arg == "all":
        pages = list(range(total))
    else:
        p = int(page_arg)
        if p < 1 or p > total:
            sys.stderr.write("page out of range\n")
            sys.exit(4)
        pages = [p - 1]
    matrix = fitz.Matrix(scale, scale)
    for idx in pages:
        page = doc[idx]
        pix = page.get_pixmap(matrix=matrix, alpha=False)
        out_path = os.path.join(out_dir, "page_%d.png" % (idx + 1))
        pix.save(out_path)
        sys.stdout.write(os.path.abspath(out_path) + "\n")
finally:
    doc.close()
