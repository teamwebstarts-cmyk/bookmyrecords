# BookMyRecords BMR Demo (temporary)

Standalone demo to verify the BookMyRecords document pipeline end to end:

**upload documents -> parse (PDF / Excel / Word / CSV / TXT) -> OCR scanned pages -> extract facts -> score against the existing 100 questions -> customer report preview**

Nothing in the existing production flow (`api/checkup/*`, `server.js`, `assets/js/checkup.js`, `pages/checkup.html`, Vercel/Render configs) is touched or deployed. Everything lives in `demo/bmr-demo/`.

## Requirements

- Node.js 18+ (tested on Node 25)
- Python 3 with PyMuPDF for rendering scanned PDF pages to images: `pip install pymupdf` (already installed on this machine)
- First OCR run downloads Tesseract `eng.traineddata` (needs internet once)

## Run

```powershell
cd demo\bmr-demo
npm install
npm start
```

Open http://localhost:4321

1. Fill business name / contact (optional; prefilled with a demo name).
2. Drag-drop files or click **Load built-in samples** (uses `tools/bmr-engine/demo/samples`).
3. Click **Analyze**.
4. Inspect tabs:
   - **Customer Report Preview** — the 3-4 page style Business Health Report (no internal questions shown)
   - **File & OCR Diagnostics** — parser used, pages/sheets, OCR pages + confidence, text preview, warnings
   - **Extracted Facts** — every metric with its source file
   - **Internal 100 Questions** — verified vs not_assessed, ratings, sources, fixed threshold cuts
   - **Raw JSON** — download the full result

## Supported formats

| Format | Parser | Notes |
|---|---|---|
| `.pdf` | pdfjs-dist | Text layer extracted first; pages with < 40 chars fall back to OCR: page rendered to PNG via Python PyMuPDF, then tesseract.js |
| `.xlsx` / `.xlsm` / `.xls` | SheetJS | All sheets parsed as tables + combined text |
| `.docx` | mammoth | Raw text + HTML tables parsed |
| `.csv` / `.tsv` | existing `tools/bmr-engine/parse/csv.js` | Tables |
| `.txt` / `.md` / `.json` | built-in | Text / JSON facts |

## Optional local Ollama summary

If an Ollama server is reachable (e.g. from the BMR EC2 via SSM port-forward), set:

```powershell
$env:BMR_DEMO_OLLAMA_URL = "http://127.0.0.1:11434"
$env:BMR_DEMO_OLLAMA_MODEL = "qwen3.5:2b-q4_K_M"   # default
```

The demo then adds a short 3-sentence executive summary generated from verified facts only. Without the env var, no AI call is made.

## Tests

```powershell
cd demo\bmr-demo
npm test
```

`test/make-fixtures.py` generates:

- `digital-audit-report.pdf` (text PDF)
- `scanned-statement.pdf` (image-only PDF -> triggers OCR)
- `financials.xlsx` (2 sheets)
- `notes.docx` (text + table)

`test/run-tests.js` runs the full pipeline on those fixtures plus the existing built-in samples, checks facts, derived ratios, 100-question assessment, report hygiene (no internal question IDs in customer report), an OCR-only run, and HTTP smoke tests (`/api/health`, `/api/samples`, `/api/analyze`, `/`).

## What is intentionally different from production engine

- Missing evidence is marked `not_assessed` and **not penalised** (existing `score.js` treats missing metrics as rating 1).
- For `direction: "down"` metrics, threshold cuts are sorted ascending before calling `rateMetric`. The existing `tools/bmr-engine/questions.js` has several descending cut arrays (e.g. `customer_acquisition_cost [5000, 2000, 500]`) that `rateMetric` mis-scores. This fix is applied only in the demo (`lib/assess.js`); production `questions.js` is unchanged.
- Customer report template is a simplified 4-section demo preview; no question appendix, no internal scores.

## Known limitations

- Demo only: no auth, no database, no persistence, no PDF export, no rate limiting.
- Not deployed to AWS EC2. EC2 currently has no Node/Python/tesseract installed; deploying this demo there would need Node 18+, Python 3 + PyMuPDF (`pip install pymupdf`) and outbound access for the first tesseract.js language download (or pre-seeded `eng.traineddata`).
- Official `100 Health check up points.docx`, Haniya/Meteorite sample ZIPs and MongoDB Atlas access were not available, so the demo uses the repo's existing `tools/bmr-engine/questions.js` (100 questions) and built-in samples.
- OCR accuracy depends on scan quality; diagnostics show per-file OCR confidence and warnings.
- Upload limit: 25 files, 30 MB per file, 120 MB per request.
