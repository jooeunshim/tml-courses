"""Build the Google Sheet template (xlsx) for the TML course site from the current Excel catalog
and the content already on the site."""
import json, re, openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

SRC = '/home/claude/input/catalog4.xlsx'
RULES = json.load(open('/home/claude/mstu-courses/tools/catalog_rules.json'))
OUT = '/mnt/user-data/outputs/TML Course Site Data.xlsx'

def clean(v):
    return '' if v is None else str(v).strip()

wb_src = openpyxl.load_workbook(SRC, data_only=True)
SHEETS = [("2026-fall", "MSTU Course Catalog-2026 Fall", "Fall 2026", "Sep 2 to Dec 22, 2026", False),
          ("2026-winter", "MSTU Course-2026 Winter", "Winter 2026", "", False),
          ("2027-spring", "MSTU Course-2027 Spring", "Spring 2027", "Jan 19 to May 10, 2027", True)]

COURSE_HEADER = ["Hide (type x)", "Course Code", "Section", "Course Title", "Instructor", "Credits",
                 "Days & Time", "Format", "Location", "Description", "Syllabus link (optional)"]

overrides = {k.upper(): v for k, v in RULES["overrides"].items()}
only = {sem: {k.upper() for k in v.get("only", [])} for sem, v in RULES.get("semesters", {}).items()}

course_tabs = {}
for sem, sheet, label, dates, default in SHEETS:
    rows = list(wb_src[sheet].iter_rows(values_only=True))
    hi = next(i for i, r in enumerate(rows) if r and r[0] == 'Course Code')
    hdr = [clean(h) for h in rows[hi]]
    desc_col = max(i for i, h in enumerate(hdr) if h == 'Description')
    syl_col = hdr.index('Syllabus') if 'Syllabus' in hdr else None
    out, last_syl = [], ''
    for r in rows[hi + 1:]:
        if not r or not clean(r[0]):
            continue
        code, section = clean(r[0]), clean(r[1])
        first = re.split(r'[/\n]', section)[0].strip()
        key = f"{code}-{first}".upper()
        ov = {}
        ov.update(overrides.get(code.upper(), {}))
        ov.update(overrides.get(key, {}))
        syl = clean(r[syl_col]) if syl_col is not None and syl_col < len(r) else ''
        if syl.lower().startswith('same as above'):
            syl = last_syl
        elif syl and not syl.lower().startswith('http'):
            syl = ''
        last_syl = syl
        row = {
            "Hide (type x)": 'x' if (only.get(sem) and key not in only[sem]) else '',
            "Course Code": code,
            "Section": ', '.join(ov["sections"]) if "sections" in ov else section.replace('\n', ' / '),
            "Course Title": clean(r[2]),
            "Instructor": ', '.join(ov["instructors"]) if "instructors" in ov else clean(r[3]).replace('\n', ' / '),
            "Credits": clean(ov.get("credits", r[4])),
            "Days & Time": '\n'.join(ov["schedule"]) if "schedule" in ov else clean(r[5]),
            "Format": clean(ov.get("format", r[6])),
            "Location": clean(ov.get("location", r[7])),
            "Description": clean(r[desc_col]),
            "Syllabus link (optional)": syl,
        }
        out.append([row[h] for h in COURSE_HEADER])
    course_tabs[sem] = out

# ---------- Syllabus links that live in details.js (e.g. Spring 4088 Google Doc)
def _details_syllabi():
    import subprocess
    js = "global.window={MSTU:{details:{}}};for(const f of process.argv.slice(1))require(f);console.log(JSON.stringify(window.MSTU.details))"
    files = [f'/home/claude/mstu-courses/data/{sem}/details.js' for sem, *_ in SHEETS]
    d = json.loads(subprocess.check_output(['node', '-e', js] + files))
    out = {}
    for sem, entries in d.items():
        for key, v in entries.items():
            if v.get("syllabus") and v["syllabus"].get("url"):
                out[(sem, key.upper())] = v["syllabus"]["url"]
    return out
_syl = _details_syllabi()
for sem in course_tabs:
    for row in course_tabs[sem]:
        key = f"{row[1]}-{re.split(r'[/,]', row[2])[0].strip()}".upper()
        if (sem, key) in _syl and not row[10]:
            row[10] = _syl[(sem, key)]
            print("syllabus from details.js:", sem, key)

# ---------- Pages content already on the site
def load_details(sem):
    txt = open(f'/home/claude/mstu-courses/data/{sem}/details.js').read()
    import subprocess
    js = "global.window={MSTU:{details:{}}};require(process.argv[1]);console.log(JSON.stringify(window.MSTU.details))"
    return json.loads(subprocess.check_output(['node', '-e', js, f'/home/claude/mstu-courses/data/{sem}/details.js']))[sem]

PAGES_HEADER = ["Show", "Course code", "Course title (special topics only)", "Instructor", "Tagline"]
for i in range(1, 6):
    PAGES_HEADER += [f"Highlight {i} title", f"Highlight {i} text"]
PAGES_HEADER += ["Story title", "Story text", "Cover photo link (optional)", "Submitted", "Note"]

PHOTOS_HEADER = ["Show", "Course code", "Instructor (optional)", "Type", "File name", "Image link", "Added", "Source", "Note"]

pages, photos = [], []
page_specs = [  # (semester, details key, course code, instructor, special-topics title)
    ("2026-fall", "MSTU 4037-001", "MSTU 4037", "Jooeun Shim", ""),
    ("2026-fall", "MSTU 4083-002", "MSTU 4083", "Jooeun Shim", ""),
    ("2027-spring", "MSTU 4088-002", "MSTU 4088", "Jooeun Shim", ""),
    ("2026-fall", "MSTU 4088-001", "MSTU 4088", "Lauren Vogelstein", ""),
    ("2026-fall", "MSTU 5199-005", "MSTU 5199", "Lauren Vogelstein", "Embodied Learning"),
]
for sem, key, code, instr, title in page_specs:
    d = load_details(sem)[key]
    hl = d.get("highlights", [])[:5]
    story = (d.get("stories") or [{}])[0]
    row = {"Show": True, "Course code": code, "Course title (special topics only)": title,
           "Instructor": instr, "Tagline": d.get("tagline", ""),
           "Story title": story.get("title", ""), "Story text": story.get("text", ""),
           "Cover photo link (optional)": d.get("cover", ""), "Submitted": "", "Note": "Added from the sample site"}
    for i in range(5):
        row[f"Highlight {i+1} title"] = hl[i]["title"] if i < len(hl) else ""
        row[f"Highlight {i+1} text"] = hl[i]["text"] if i < len(hl) else ""
    pages.append([row[h] for h in PAGES_HEADER])
    for p in story.get("photos", []):
        photos.append([True, code, instr, "photo", p["src"].split('/')[-1], p["src"], "2025-12-01", "site", p.get("alt", "")])

names = [[k, v] for k, v in RULES["names"].items()]
hidden = [[c, "Dissertation, independent study, fieldwork, or advisement"] for c in RULES["exclude"]]
semesters = [[True, sem, label, dates, sem, True if default else ""] for sem, _, label, dates, default in SHEETS]

readme = [
    ["TML course site data"],
    [""],
    ["This spreadsheet is the source of the TML course site. Changes show up on the site within a few minutes."],
    [""],
    ["Each semester"],
    ["1. Add a tab named like 2027-fall (copy an existing course tab to keep the column headers)."],
    ["2. Paste the registrar rows under the headers. Type x in the Hide column for sections that did not run."],
    ["3. Add a row to the Semesters tab. Tick Default for the semester that should open first."],
    [""],
    ["Course pages"],
    ["Faculty submissions from the Google Form arrive in the Pages tab unticked. Tick Show to publish."],
    ["To update a page, a faculty member submits the form again. The newest ticked row is used."],
    ["Photos: faculty upload to the shared Drive folder, one folder per course code (e.g. MSTU 4133)."],
    ["   Add the instructor's last name to the folder name when sections have different instructors (e.g. MSTU 4083 Shim)."],
    ["   The Photos tab fills itself every night. Untick Show to hide a photo. Photos older than 3 years are hidden automatically."],
    [""],
    ["Syllabi"],
    ["The Syllabi tab fills itself every night from the Syllabi folder (e.g. Syllabi > AY 26-27 > Fall 2026)."],
    ["File names: F26_MSTU 4133.pdf. When a course has more than one section, add the section: F26_MSTU 4083.001.pdf."],
    [""],
    ["Other tabs"],
    ["Names: instructor names as written by the registrar and the full name to show."],
    ["Hidden courses: course codes that never appear on the site."],
    [""],
    ["Menu: TML site > Sync now runs the nightly update right away."],
]

wb = openpyxl.Workbook()
wb.remove(wb.active)
HEAD_FONT = Font(bold=True, color="FFFFFF")
HEAD_FILL = PatternFill("solid", fgColor="12263A")

def add_tab(name, header, rows, widths=None):
    ws = wb.create_sheet(name)
    if header:
        ws.append(header)
        for c in ws[1]:
            c.font, c.fill = HEAD_FONT, HEAD_FILL
            c.alignment = Alignment(vertical="center", wrap_text=True)
        ws.freeze_panes = "A2"
    for r in rows:
        ws.append(r)
    for col in ws.iter_cols(min_row=1, max_row=ws.max_row):
        for c in col:
            if isinstance(c.value, str):
                c.number_format = '@'
    if widths:
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = w
    return ws

ws = add_tab("README", None, readme, [120])
ws["A1"].font = Font(bold=True, size=14)
for r in (5, 10, 17, 21):
    ws.cell(r, 1).font = Font(bold=True)
add_tab("Semesters", ["Show", "Semester id", "Label", "Dates", "Course tab", "Default"], semesters, [8, 14, 14, 24, 14, 9])
for sem, *_ in SHEETS:
    add_tab(sem, COURSE_HEADER, course_tabs[sem], [12, 12, 10, 40, 22, 8, 24, 16, 14, 60, 40])
add_tab("Pages", PAGES_HEADER, pages, [8, 12, 22, 18, 40] + [24, 50] * 5 + [22, 50, 30, 18, 24])
add_tab("Photos", PHOTOS_HEADER, photos, [8, 12, 18, 8, 24, 50, 12, 8, 40])
add_tab("Syllabi", ["Semester id", "Course code", "Section", "File name", "Link", "Note"], [], [12, 12, 8, 30, 50, 50])
add_tab("Names", ["Name in registrar file", "Full name"], names, [24, 24])
add_tab("Hidden courses", ["Course code", "Why"], hidden, [14, 50])
wb.save(OUT)
print("saved", OUT)
for sem in course_tabs:
    print(sem, len(course_tabs[sem]), 'rows,', sum(1 for r in course_tabs[sem] if r[0]), 'hidden')
print('pages', len(pages), 'photos', len(photos), 'names', len(names))
