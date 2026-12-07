#!/usr/bin/env python3
"""
Convert one sheet of the MSTU course catalog Excel file into a data file
the website can read (data/<semester-id>/catalog.js).

Usage (run from the repository folder):

    pip install openpyxl
    python3 tools/excel_to_catalog.py "MSTU_Course_Catalog.xlsx" "MSTU Course-2027 Spring" 2027-spring

Arguments:
    1. path to the .xlsx file
    2. sheet name (exactly as it appears on the Excel tab)
    3. semester id used by the site (e.g. 2027-spring, 2027-fall)

The script only rewrites catalog.js. Rich course pages (highlights, stories,
photos, flyers, syllabi) live in data/<semester-id>/details.js and are never
touched by this script.

tools/catalog_rules.json (optional) is applied every time the script runs:
    "exclude"    list of course codes to leave out of the site
                 (e.g. dissertation advisement, independent study)
    "names"      instructor names as written in the Excel file -> full names
    "overrides"  values that replace what the Excel file says, keyed by course
                 code ("MSTU 6401", all sections) or by code and first section
                 ("MSTU 5199-W1", one row). Fields: sections, instructors,
                 credits, format, location, schedule (list of lines).
    "semesters"  per-semester lists keyed by semester id: "only" keeps just the
                 listed code-section rows, "hide" drops the listed rows.
"""
import json
import re
import sys
from pathlib import Path

try:
    import openpyxl
except ImportError:
    sys.exit("openpyxl is required. Install it with:  pip install openpyxl")

DAY_NAMES = {"M": "Mon", "T": "Tue", "W": "Wed", "R": "Thu", "F": "Fri", "S": "Sat", "U": "Sun"}


def clean(value):
    if value is None:
        return ""
    return re.sub(r"[ \t]+", " ", str(value)).strip()


def split_list(value):
    parts = re.split(r"[/\n]", clean(value))
    return [p.strip() for p in parts if p.strip()]


def fmt_time(t):
    t = t.strip().lower()
    m = re.match(r"0?(\d{1,2}):(\d{2})\s*(am|pm)", t)
    if not m:
        return t, ""
    return f"{int(m.group(1))}:{m.group(2)}", m.group(3)


def parse_schedule(raw):
    raw_original = raw
    raw = clean(raw)
    note = ""
    if "\n" in raw or "(" in raw:
        m = re.search(r"\(([^)]*)\)", raw)
        if m:
            note = m.group(1).strip()
        raw = re.sub(r"\([^)]*\)", "", raw).replace("\n", " ").strip()
    if not raw or raw.upper().startswith("TBA"):
        return {"days": [], "time": "TBA", "label": "TBA", "note": note}
    m = re.match(r"([MTWRFSU]+)\s+(.+)", raw)
    if not m:
        # Date lists such as "01/11,12,14,15,16 / 1:00 pm-4:00 pm" (winter sessions):
        # keep the text as written, one line per line in the Excel cell.
        lines = [ln.strip() for ln in clean(raw_original).split("\n") if ln.strip()]
        return {"days": [], "time": raw, "label": "\n".join(lines), "note": note}
    days = [DAY_NAMES.get(d, d) for d in m.group(1)]
    times = m.group(2).split("-")
    if len(times) == 2:
        (s, sp), (e, ep) = fmt_time(times[0]), fmt_time(times[1])
        time = f"{s} to {e} {ep}" if sp == ep else f"{s} {sp} to {e} {ep}"
    else:
        time = m.group(2)
    label = f"{'/'.join(days)} {time}"
    return {"days": days, "time": time, "label": label, "note": note}


def normalize_format(raw):
    r = clean(raw).lower()
    if "hybrid" in r:
        return "Hybrid"
    if "online" in r:
        return "Online"
    if "in-person" in r or "in person" in r:
        return "In-Person"
    return "TBA"


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    xlsx, sheet, semester_id = sys.argv[1], sys.argv[2], sys.argv[3]
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    if sheet not in wb.sheetnames:
        sys.exit(f"Sheet not found: {sheet}\nAvailable sheets: {wb.sheetnames}")
    ws = wb[sheet]

    rules_path = Path(__file__).resolve().parent / "catalog_rules.json"
    rules = json.loads(rules_path.read_text(encoding="utf-8")) if rules_path.exists() else {}
    exclude = {c.strip().upper() for c in rules.get("exclude", [])}
    overrides = {k.strip().upper(): v for k, v in rules.get("overrides", {}).items()}
    names = {re.sub(r"\s+", " ", k).strip().upper(): v for k, v in rules.get("names", {}).items()}
    sem_rules = rules.get("semesters", {}).get(semester_id, {})
    only = {k.strip().upper() for k in sem_rules.get("only", [])}
    hide = {k.strip().upper() for k in sem_rules.get("hide", [])}

    rows = list(ws.iter_rows(values_only=True))
    title = clean(rows[0][0]) if rows and rows[0] else ""
    header_idx = next(i for i, r in enumerate(rows) if r and clean(r[0]) == "Course Code")
    header = [clean(h) for h in rows[header_idx]]
    col = {name: header.index(name) for name in header if name and name != "Description"}
    desc_cols = [i for i, h in enumerate(header) if h == "Description"]
    syl_col = col.get("Syllabus")

    courses, seen, warnings, excluded, hidden = [], set(), [], [], []
    last_syllabus = ""
    for r in rows[header_idx + 1:]:
        if not r or not clean(r[col["Course Code"]]):
            continue
        code = clean(r[col["Course Code"]])
        sections = split_list(r[col["Section"]])
        # Optional "Syllabus" column: a link to a PDF or document. "same as above" reuses
        # the link from the previous row (e.g. lab sections that share a lecture syllabus).
        syllabus = clean(r[syl_col]) if syl_col is not None and syl_col < len(r) else ""
        if syllabus.lower().startswith("same as above"):
            syllabus = last_syllabus
            if syllabus:
                warnings.append(f"{code} {'/'.join(sections)}: syllabus 'same as above' -> using {syllabus}")
            else:
                warnings.append(f"{code} {'/'.join(sections)}: syllabus 'same as above' but the row above has no link")
        elif syllabus and not syllabus.lower().startswith("http"):
            warnings.append(f"{code} {'/'.join(sections)}: syllabus cell is not a link ({syllabus[:40]}), ignored")
            syllabus = ""
        last_syllabus = syllabus
        row_key = f"{code}-{sections[0] if sections else ''}".upper()
        if code.upper() in exclude:
            excluded.append(f"{code} {'/'.join(sections)}")
            continue
        if (only and row_key not in only) or row_key in hide:
            hidden.append(f"{code} {'/'.join(sections)}")
            continue
        ov = {}
        ov.update(overrides.get(code.upper(), {}))
        ov.update(overrides.get(f"{code}-{sections[0] if sections else ''}".upper(), {}))
        sections = [str(x) for x in ov.get("sections", sections)]
        instructors = ov.get("instructors") or split_list(r[col["Instructor"]])
        instructors = [names.get(re.sub(r"\s+", " ", n).strip().upper(), n) for n in instructors]
        format_raw = ov.get("format", r[col["Format"]])
        if "schedule" in ov:
            lines = [str(x) for x in ov["schedule"]]
            schedule = {"days": [], "time": lines[0] if lines else "TBA", "label": "\n".join(lines), "note": ""}
        else:
            schedule = parse_schedule(r[col["Days & Time"]])
        # The right-most Description column holds the full, current text.
        description = clean(r[desc_cols[-1]]) if desc_cols else ""
        if not description:
            warnings.append(f"{code} {'/'.join(sections)}: no description in the right-most Description column")
        location = clean(ov.get("location", r[col["Location"]]))
        if location.upper() == "ONLINE ONLINE":
            location = "Online"
        slug = re.sub(r"[^a-z0-9]+", "-", f"{code} {sections[0] if sections else ''}".lower()).strip("-")
        base, n = slug, 2
        while slug in seen:
            slug, n = f"{base}-{n}", n + 1
        seen.add(slug)
        courses.append({
            "id": slug,
            "key": f"{code}-{sections[0] if sections else ''}",
            "code": code,
            "sections": sections,
            "title": clean(r[col["Course Title"]]),
            "instructors": instructors,
            "credits": clean(ov.get("credits", r[col["Credits"]])),
            "schedule": schedule,
            "format": normalize_format(format_raw),
            "formatLabel": clean(format_raw).replace("\n", " "),
            "location": location,
            "description": description,
            # A syllabus set in details.js takes priority over this one.
            "syllabusUrl": syllabus,
        })

    out = Path(__file__).resolve().parent.parent / "data" / semester_id / "catalog.js"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {"sourceTitle": title, "sourceSheet": sheet, "courses": courses}
    out.write_text(
        "// Generated by tools/excel_to_catalog.py. Edit the Excel file and re-run the script\n"
        "// instead of editing this file by hand.\n"
        f"window.MSTU.catalogs[{json.dumps(semester_id)}] = "
        + json.dumps(payload, indent=2, ensure_ascii=False)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(courses)} courses to {out}")
    for e in excluded:
        print("Excluded by catalog_rules.json:", e)
    for h in hidden:
        print(f"Hidden by catalog_rules.json semesters/{semester_id}:", h)
    if only:
        listed_keys = {c["key"].upper() for c in courses}
        for k in sorted(only - listed_keys):
            print(f"WARNING: '{k}' is in the 'only' list for {semester_id} but is not on the sheet")
    for w in warnings:
        print("WARNING:", w)


if __name__ == "__main__":
    main()
