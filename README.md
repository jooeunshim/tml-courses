# MSTU Courses

A small website for promoting MSTU courses in the Technology, Media and Learning (TML) program at Teachers College, Columbia University. It runs on GitHub Pages with plain HTML, CSS, and JavaScript. There is no build step.

## Where the content comes from

The site reads the **TML Course Site Data** Google Sheet through a small Apps Script web app (`dataUrl` in `data/site.js`). Semesters, course tables, course pages, photos, and syllabi are all managed in that sheet, so nobody needs to touch this repository for routine updates:

- New semester: TML site > Add a semester copies last year's tab for the same term and adds a hidden row to the Semesters tab. Edit the rows that changed, then tick Show.
- TML site > Check the sheet lists rows the site cannot read (missing codes, duplicate sections, names without a full name, unshared syllabi).
- Faculty edit their own course pages on the site: **Edit this page** at the bottom of any course page, then the shared passcode (set in the sheet with TML site > Set edit passcode). Text goes to the Pages tab, photos go to the shared Drive folder (`MSTU 4037 Shim` style folders) and the Photos tab. Removed photos are only hidden (Show unticked), and every save keeps the previous text in the History tab.
- Photos and flyers can also go straight into the shared Drive folder (one folder per course code). The Photos tab fills itself every night.
- Syllabi are picked up every night from the program Syllabi folder (`F26_MSTU 4083.003.pdf` style names).

The README tab in the sheet has the short version for the program manager. Header rows have warning-only protection, so Sheets asks before anyone renames a column the site reads.

The script is in `tools/apps-script/Code.gs`. `tools/sheet-template/` has the xlsx used to create the sheet. If `dataUrl` is empty or the sheet cannot be reached, the site falls back to the files described below.

## What is where

| Path | What it holds | Who edits it |
| --- | --- | --- |
| `data/site.js` | Site title, list of semesters, which semester opens by default | Site maintainer |
| `data/<semester>/catalog.js` | Course table for one semester, generated from the Excel catalog | The script below |
| `data/<semester>/details.js` | Course pages: highlights, stories, photos, flyer, syllabus | Each instructor |
| `assets/img/courses/<course>/` | Photos and flyer images | Each instructor |
| `tools/excel_to_catalog.py` | Converts the Excel catalog into `catalog.js` | Site maintainer |
| `tools/catalog_rules.json` | Courses to leave off the site, instructor name overrides | Site maintainer |

## Add or update a course page

1. Open `data/2027-spring/details.js` (on GitHub, click the file, then the pencil icon).
2. Copy the `"MSTU 4088-002"` block and change the key to your course code and first section, for example `"MSTU 4133-001"`.
3. Fill in any fields you want. Leave out a field and that part of the page is hidden. Up to 5 highlights are shown.
4. Upload photos to `assets/img/courses/<your-course>/` (Add file, then Upload files) and point `src` to them.
5. For a syllabus PDF, upload it to `assets/files/` and set `syllabus: { url: "assets/files/<file>.pdf" }`. A Google Doc link works too. If the Excel catalog's Syllabus column has a link, it is used automatically when this field is left out.
6. Commit. The site updates in about a minute.

## Add a new semester

```bash
pip install openpyxl
python3 tools/excel_to_catalog.py "MSTU_Course_Catalog.xlsx" "MSTU Course-2027 Fall" 2027-fall
```

Then add `{ id: "2027-fall", label: "Fall 2027" }` to the end of the `semesters` list in `data/site.js` and set `defaultSemester` to the semester that should open first. Copy `data/2026-fall/details.js` into the new folder as a starting point, or last semester's `details.js` if instructors want to keep their pages.

The script uses the right-most **Description** column of the sheet and prints a warning for any course without one.

## Instructor full names

The Excel file lists instructors by initial and last name. `tools/catalog_rules.json` has a `names` map (for example `"J Kuwata": "Jin Kuwata"`) that the script applies to every semester. Add a line there for any new instructor and re-run the script.

## Hide a course or change its instructor

Edit `tools/catalog_rules.json`, then re-run the script. `exclude` lists course codes that should not appear on the site (dissertation advisement, independent study, and so on). `overrides` replaces values from the Excel file, keyed by course code (`"MSTU 6401"`, all sections) or by code and first section (`"MSTU 5199-W1"`, one row). You can override `sections`, `instructors`, `credits`, `format`, `location`, and `schedule` (a list of lines). These rules apply to every semester you generate. For one semester only, use `semesters`: `"only"` keeps just the listed sections (for example the sections that actually ran), `"hide"` drops the listed sections.

## Preview locally

Open `index.html` in a browser. Everything works from the file system, so no local server is needed.

## Links

Each course has a shareable address, for example `.../#/2027-spring/courses/mstu-4088-002`.
