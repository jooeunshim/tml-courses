/* Loads the site content from the "TML Course Site Data" Google Sheet, through the Apps Script
 * web app set in data/site.js (dataUrl). It turns the sheet tabs into the same catalogs and
 * course pages the site already uses. If dataUrl is empty or the request fails, the site falls
 * back to the files in data/<semester>/.
 */
(function () {
  "use strict";

  const DAY_NAMES = { M: "Mon", T: "Tue", W: "Wed", R: "Thu", F: "Fri", S: "Sat", U: "Sun" };

  const clean = v => String(v == null ? "" : v).replace(/[ \t]+/g, " ").trim();
  const norm = v => clean(v).replace(/\s+/g, " ").toUpperCase();
  const normCode = v => norm(v).replace(/^([A-Z]{4})\s*(\d{4})$/, "$1 $2");
  const padSection = s => (/^\d{1,2}$/.test(s) ? ("00" + s).slice(-3) : s);
  const isTrue = v => String(v).trim().toUpperCase() === "TRUE";

  function splitList(v) {
    return clean(v).split(/[\/\n]/).map(s => s.trim()).filter(Boolean);
  }

  function toObjects(rows) {
    if (!rows || !rows.length) return [];
    const head = rows[0].map(h => clean(h));
    return rows.slice(1).map(r => {
      const o = {};
      head.forEach((h, i) => { o[h] = r[i] == null ? "" : String(r[i]); });
      return o;
    });
  }

  function fmtTime(t) {
    const m = t.trim().toLowerCase().match(/^0?(\d{1,2}):(\d{2})\s*(am|pm)/);
    return m ? [`${parseInt(m[1], 10)}:${m[2]}`, m[3]] : [t.trim().toLowerCase(), ""];
  }

  // Same rules as tools/excel_to_catalog.py
  function parseSchedule(value) {
    const original = String(value == null ? "" : value);
    let raw = clean(original);
    let note = "";
    if (raw.includes("\n") || raw.includes("(")) {
      const m = raw.match(/\(([^)]*)\)/);
      if (m) note = m[1].trim();
      raw = raw.replace(/\([^)]*\)/g, "").replace(/\n/g, " ").trim();
    }
    if (!raw || raw.toUpperCase().startsWith("TBA")) return { days: [], time: "TBA", label: "TBA", note };
    const m = raw.match(/^([MTWRFSU]+)\s+(.+)/);
    if (!m) {
      const lines = original.split("\n").map(l => clean(l)).filter(Boolean);
      return { days: [], time: raw, label: lines.join("\n"), note };
    }
    const days = m[1].split("").map(d => DAY_NAMES[d] || d);
    const times = m[2].split("-");
    let time = m[2];
    if (times.length === 2) {
      const [s, sp] = fmtTime(times[0]);
      const [e, ep] = fmtTime(times[1]);
      time = sp === ep ? `${s} to ${e} ${ep}` : `${s} ${sp} to ${e} ${ep}`;
    }
    return { days, time, label: `${days.join("/")} ${time}`, note };
  }

  function normalizeFormat(v) {
    const r = clean(v).toLowerCase();
    if (r.includes("hybrid")) return "Hybrid";
    if (r.includes("online")) return "Online";
    if (r.includes("in-person") || r.includes("in person")) return "In-Person";
    return "TBA";
  }

  // Drive links of any shape -> an image URL a browser can show
  function imageUrl(link) {
    const l = clean(link);
    const m = l.match(/(?:id=|\/d\/)([A-Za-z0-9_-]{20,})/);
    if (m && /google\.com/.test(l) && !/thumbnail\?/.test(l)) return `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1600`;
    return l;
  }

  function parseDate(v) {
    const t = Date.parse(clean(v));
    return isNaN(t) ? 0 : t;
  }

  function build(data, site) {
    const tabs = data.tabs || {};
    const names = {};
    toObjects(tabs["Names"]).forEach(r => {
      const k = norm(r["Name in registrar file"]);
      if (k && clean(r["Full name"])) names[k] = clean(r["Full name"]);
    });
    const hiddenCodes = new Set(toObjects(tabs["Hidden courses"]).map(r => normCode(r["Course code"])).filter(Boolean));
    const syllabi = toObjects(tabs["Syllabi"]);
    const pages = toObjects(tabs["Pages"]).filter(r => !("Show" in r) || isTrue(r["Show"]));
    const maxAge = (site.photoMaxAgeYears || 3) * 365.25 * 24 * 3600 * 1000;
    const now = Date.now();
    const photos = toObjects(tabs["Photos"])
      .filter(r => !("Show" in r) || isTrue(r["Show"]))
      .filter(r => { const t = parseDate(r["Added"]); return !t || now - t <= maxAge; })
      .sort((a, b) => parseDate(b["Added"]) - parseDate(a["Added"]));

    const semesters = toObjects(tabs["Semesters"])
      .filter(r => clean(r["Semester id"]) && String(r["Show"]).toUpperCase() !== "FALSE")
      .map(r => ({ id: clean(r["Semester id"]), label: clean(r["Label"]) || clean(r["Semester id"]),
                   dates: clean(r["Dates"]), tab: clean(r["Course tab"]) || clean(r["Semester id"]),
                   isDefault: isTrue(r["Default"]) }));
    if (!semesters.length) throw new Error("The Semesters tab is empty");

    const catalogs = {};
    const details = {};

    semesters.forEach(sem => {
      const rows = toObjects(tabs[sem.tab]).filter(r => clean(r["Course Code"]));
      const visible = rows.filter(r => {
        const hide = clean(r["Hide (type x)"] || r["Hide"]);
        return !(hide && hide.toUpperCase() !== "FALSE") && !hiddenCodes.has(normCode(r["Course Code"]));
      });
      const rowsPerCode = {};
      visible.forEach(r => { const c = normCode(r["Course Code"]); rowsPerCode[c] = (rowsPerCode[c] || 0) + 1; });

      const seen = new Set();
      const list = [];
      const det = {};
      visible.forEach(r => {
        const code = normCode(r["Course Code"]);
        const sections = splitList(r["Section"]).flatMap(s => s.split(",")).map(s => padSection(s.trim())).filter(Boolean);
        const first = sections[0] || "";
        let id = `${code} ${first}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
        const base = id;
        for (let n = 2; seen.has(id); n++) id = `${base}-${n}`;
        seen.add(id);
        const instructors = splitList(r["Instructor"]).flatMap(s => s.split(",")).map(s => s.trim()).filter(Boolean)
          .map(n => names[norm(n)] || n);
        let location = clean(r["Location"]);
        if (location.toUpperCase() === "ONLINE ONLINE") location = "Online";

        // Syllabus: Syllabi tab (exact section, or the only file for a one-section course), then the course tab column
        const forCode = syllabi.filter(s => clean(s["Semester id"]) === sem.id && normCode(s["Course code"]) === code);
        let syl = forCode.find(s => sections.includes(padSection(clean(s["Section"]))));
        if (!syl && rowsPerCode[code] === 1) {
          const generic = forCode.filter(s => clean(s["Section"]) === "");
          if (generic.length === 1) syl = generic[0];
        }
        const syllabusUrl = syl ? clean(syl["Link"]) : (/^https?:/i.test(clean(r["Syllabus link (optional)"])) ? clean(r["Syllabus link (optional)"]) : "");

        const course = {
          id, key: `${code}-${first}`, code, sections,
          title: clean(r["Course Title"]),
          instructors,
          credits: clean(r["Credits"]),
          schedule: parseSchedule(r["Days & Time"]),
          format: normalizeFormat(r["Format"]),
          formatLabel: clean(r["Format"]).replace(/\n/g, " "),
          location,
          description: clean(String(r["Description"] || "").replace(/\r/g, "")),
          syllabusUrl,
        };
        list.push(course);

        // Course page: newest ticked Pages row for this course code and instructor (and title for special topics)
        const lowerInstr = instructors.map(n => n.toLowerCase());
        const titleKey = course.title.toLowerCase().replace(/^iss:\s*/, "");
        const matches = pages.filter(p => {
          if (normCode(p["Course code"]) !== code) return false;
          const who = clean(p["Instructor"]).toLowerCase();
          if (who && !lowerInstr.includes(who)) return false;
          const t = clean(p["Course title (special topics only)"]).toLowerCase().replace(/^iss:\s*/, "");
          if (t && !titleKey.includes(t) && !t.includes(titleKey)) return false;
          return true;
        }).sort((a, b) => parseDate(b["Submitted"]) - parseDate(a["Submitted"]));
        const page = matches[0];

        const myPhotos = photos.filter(p => {
          if (normCode(p["Course code"]) !== code) return false;
          const hint = clean(p["Instructor (optional)"]).toLowerCase();
          return !hint || lowerInstr.some(n => n.includes(hint));
        });
        const typeOf = p => clean(p["Type"]).toLowerCase();
        const pics = myPhotos.filter(p => typeOf(p) !== "flyer" && typeOf(p) !== "cover")
          .map(p => ({ src: imageUrl(p["Image link"]), alt: clean(p["Note"]) || `Class photo from ${code}` }));
        const flyerRow = myPhotos.find(p => typeOf(p) === "flyer");
        const explicitCover = page ? clean(page["Cover photo link (optional)"]) : "";

        // what the on-page editor starts from (links exactly as stored in the sheet)
        course.edit = {
          tagline: page ? clean(page["Tagline"]) : "",
          highlights: [1, 2, 3, 4, 5].map(i => ({ title: page ? clean(page[`Highlight ${i} title`]) : "", text: page ? clean(page[`Highlight ${i} text`]) : "" })),
          storyTitle: page ? clean(page["Story title"]) : "",
          storyText: page ? clean(page["Story text"]) : "",
          photos: myPhotos.filter(p => typeOf(p) !== "flyer" && typeOf(p) !== "cover").map(p => ({ link: clean(p["Image link"]), src: imageUrl(p["Image link"]) })),
          cover: explicitCover ? { link: explicitCover, src: imageUrl(explicitCover) } : null,
          flyer: flyerRow ? { link: clean(flyerRow["Image link"]), src: imageUrl(flyerRow["Image link"]),
                              isPdf: !(/thumbnail\?/.test(clean(flyerRow["Image link"])) || /\.(png|jpe?g|webp|gif)$/i.test(clean(flyerRow["Image link"]))) } : null,
        };

        if (!page && !pics.length && !flyerRow) return;
        const d = {};
        if (page) {
          if (clean(page["Tagline"])) d.tagline = clean(page["Tagline"]);
          const hl = [];
          for (let i = 1; i <= 5; i++) {
            const t = clean(page[`Highlight ${i} title`]), x = clean(page[`Highlight ${i} text`]);
            if (t || x) hl.push({ title: t, text: x });
          }
          if (hl.length) d.highlights = hl;
        }
        const storyTitle = page ? clean(page["Story title"]) : "";
        const storyText = page ? clean(page["Story text"]) : "";
        if (storyTitle || storyText || pics.length) {
          d.stories = [{ title: storyTitle || "From the classroom", text: storyText, photos: pics }];
        }
        const cover = explicitCover ? imageUrl(explicitCover) : (pics[0] && pics[0].src);
        if (cover) d.cover = cover;
        if (flyerRow) {
          const link = clean(flyerRow["Image link"]);
          d.flyer = /thumbnail\?/.test(link) || /\.(png|jpe?g|webp|gif)$/i.test(link) ? { image: imageUrl(link) } : { pdf: link };
        }
        det[course.key] = d;
      });
      catalogs[sem.id] = { courses: list };
      details[sem.id] = det;
    });

    return { semesters, catalogs, details };
  }

  window.MSTU.loadFromSheet = async function () {
    const site = window.MSTU.site;
    if (!site.dataUrl) return false;
    try {
      // Give up after 12 seconds and use the local files, so a slow response never leaves a blank page
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(site.dataUrl, { cache: "no-store", signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const out = build(data, site);
      site.semesters = out.semesters.map(s => ({ id: s.id, label: s.label, dates: s.dates }));
      const def = out.semesters.find(s => s.isDefault);
      site.defaultSemester = def ? def.id : out.semesters[out.semesters.length - 1].id;
      if (data.updated) {
        const d = new Date(data.updated);
        if (!isNaN(d)) site.lastUpdated = d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
      }
      window.MSTU.catalogs = out.catalogs;
      window.MSTU.details = out.details;
      window.MSTU.fromSheet = true;
      return true;
    } catch (err) {
      console.warn("Could not load the course sheet, using the files in data/ instead.", err);
      return false;
    }
  };

  // exposed for testing
  window.MSTU._sheetInternals = { build, parseSchedule };
})();
