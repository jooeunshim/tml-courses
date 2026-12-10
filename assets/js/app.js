/* MSTU Courses site. Plain JavaScript, no build step.
 * Routes (hash based, so GitHub Pages needs no server config):
 *   #/<semester>/table              Course Table
 *   #/<semester>/courses            Course Details index
 *   #/<semester>/courses/<course>   One course page
 */
(function () {
  "use strict";

  const SITE = window.MSTU.site;
  const DAY_ORDER = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  const FORMATS = ["In-Person", "Online", "Hybrid", "TBA"];
  const MAX_HIGHLIGHTS = 5; // extra highlights in details.js are not shown

  const defaultSemester = () => (SITE.semesters.some(s => s.id === SITE.defaultSemester)
    ? SITE.defaultSemester : SITE.semesters[0].id);

  const state = {
    semester: defaultSemester(),
    tab: "table",
    courseId: null,
    q: "",
    format: "All",
    day: "Any",
    pagesOnly: false,
    sort: { key: "code", dir: 1 }
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const view = $("#view");

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function paragraphs(text) {
    return String(text || "").split(/\n+/).map(t => t.trim()).filter(Boolean)
      .map(t => `<p>${esc(t)}</p>`).join("");
  }
  function slugFormat(f) { return String(f).toLowerCase().replace(/[^a-z]+/g, "-"); }
  function link(tab, id) {
    return `#/${state.semester}/${tab}${id ? "/" + id : ""}`;
  }
  function semesterLabel(id) {
    const s = SITE.semesters.find(x => x.id === id);
    return s ? s.label : id;
  }
  function semesterDates(id) {
    const s = SITE.semesters.find(x => x.id === id);
    return (s && s.dates) || "";
  }
  function eyebrow(id) {
    return esc(semesterLabel(id)) + (semesterDates(id) ? ` · ${esc(semesterDates(id))}` : "");
  }
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src;
      el.onload = resolve;
      el.onerror = () => reject(new Error("Could not load " + src));
      document.head.appendChild(el);
    });
  }
  async function ensureSemester(id) {
    if (window.MSTU.fromSheet || window.MSTU.catalogs[id]) return;
    await loadScript(`data/${id}/catalog.js`);
    try { await loadScript(`data/${id}/details.js`); } catch (e) { /* details are optional */ }
  }
  function courses() {
    const cat = window.MSTU.catalogs[state.semester];
    const det = window.MSTU.details[state.semester] || {};
    return (cat ? cat.courses : []).map(c => Object.assign({}, c, { details: det[c.key] || null }));
  }
  function instructorText(c) {
    if (c.details && c.details.instructorName) return c.details.instructorName;
    return c.instructors.join(", ") || "TBA";
  }
  function sectionText(c) {
    if (c.sections.length > 3) return `${c.sections.length} sections`;
    return c.sections.length > 1 ? `Sections ${c.sections.join(", ")}` : `Section ${c.sections[0] || ""}`;
  }
  function syllabusOf(c) {
    const d = c.details || {};
    if (d.syllabus && d.syllabus.url) return d.syllabus;
    if (c.syllabusUrl) return { url: c.syllabusUrl, label: c.syllabusLabel ? `View ${c.syllabusLabel}` : "View syllabus", note: c.syllabusLabel || "" };
    return null;
  }
  // Extra detail from the Excel Format cell, e.g. "every other week" from "In-Person (every other week)"
  function formatNote(c) {
    const l = (c.formatLabel || "").trim();
    if (!l || l.toLowerCase() === String(c.format).toLowerCase()) return "";
    const m = l.match(/\(([^)]*)\)/);
    return m ? m[1].trim() : l;
  }
  function hasPage(c) {
    const d = c.details;
    return !!(d && ((d.highlights && d.highlights.length) || (d.stories && d.stories.length) || (d.syllabus && d.syllabus.url) || d.flyer));
  }
  function timeValue(c) {
    const day = c.schedule.days.length ? DAY_ORDER[c.schedule.days[0]] || 9 : 9;
    // time looks like "5:10 to 6:50 pm" or "10:00 am to 12:00 pm"
    const t = c.schedule.time || "";
    const m = /^(\d+):(\d+)(?:\s*(am|pm))?/.exec(t);
    let mins = 9999;
    if (m) {
      const period = m[3] || (/(am|pm)\s*$/.exec(t) || [])[1];
      let h = parseInt(m[1], 10);
      if (period === "pm" && h !== 12) h += 12;
      if (period === "am" && h === 12) h = 0;
      mins = h * 60 + parseInt(m[2], 10);
    }
    return day * 10000 + mins;
  }

  // ---------- sidebar ----------
  function renderSidebar() {
    $("#brandTitle").textContent = SITE.title;
    $("#brandSub").innerHTML = (SITE.programUrl
      ? `<a href="${esc(SITE.programUrl)}" target="_blank" rel="noopener">${esc(SITE.program)}</a>`
      : esc(SITE.program)) + ` · ${esc(SITE.school)}`;

    const sel = $("#semesterSelect");
    if (!sel.options.length) {
      sel.innerHTML = SITE.semesters.map(s => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join("");
      sel.addEventListener("change", () => {
        location.hash = `#/${sel.value}/${state.tab === "table" ? "table" : "courses"}`;
      });
    }
    sel.value = state.semester;

    document.querySelectorAll(".nav-item").forEach(a => {
      a.href = link(a.dataset.tab);
      a.classList.toggle("active", a.dataset.tab === state.tab && !(state.tab === "courses" && state.courseId));
      if (a.dataset.tab === "courses" && state.courseId) a.classList.add("active");
      a.setAttribute("aria-current", a.classList.contains("active") ? "page" : "false");
    });

    const featured = courses().filter(hasPage);
    $("#featuredNav").innerHTML = featured.length
      ? `<div class="sub-label">Course pages</div>` + featured.map(c =>
          `<a href="${link("courses", c.id)}" class="${state.courseId === c.id ? "active" : ""}">${esc(c.code)} · ${esc(c.title)}</a>`
        ).join("")
      : "";

    $("#sidebarFoot").innerHTML =
      (SITE.links || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join("<br>") +
      (SITE.links && SITE.links.length ? "<br>" : "") +
      `<span class="updated">Last updated ${esc(SITE.lastUpdated)}</span>`;
  }

  // ---------- Course Table ----------
  function filtered() {
    const q = state.q.trim().toLowerCase();
    let list = courses().filter(c => {
      if (state.format !== "All" && c.format !== state.format) return false;
      if (state.day !== "Any") {
        if (state.day === "TBA" ? c.schedule.days.length : !c.schedule.days.includes(state.day)) return false;
      }
      if (state.pagesOnly && !hasPage(c)) return false;
      if (!q) return true;
      const hay = [c.code, c.title, c.instructors.join(" "), instructorText(c), c.description, c.location, c.sections.join(" ")]
        .join(" ").toLowerCase();
      return q.split(/\s+/).every(w => hay.includes(w));
    });
    const { key, dir } = state.sort;
    const val = c => ({
      code: c.code + " " + (c.sections[0] || ""),
      title: c.title.toLowerCase(),
      instructor: instructorText(c).toLowerCase(),
      credits: c.credits,
      schedule: timeValue(c),
      format: FORMATS.indexOf(c.format),
      location: c.location
    })[key];
    list.sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * dir);
    return list;
  }

  function renderTable() {
    const all = courses();
    const presentFormats = FORMATS.filter(f => all.some(c => c.format === f));
    document.title = `${semesterLabel(state.semester)} Course Table | ${SITE.title}`;

    view.innerHTML = `
      <div class="page-head">
        <div class="eyebrow">${eyebrow(state.semester)}</div>
        <h1>Course Table</h1>
        <p class="lede">All MSTU courses offered this semester. Select a course to see its description, highlights, student stories, and syllabus when available.</p>
      </div>
      <div class="toolbar">
        <label class="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
          <input id="q" type="search" placeholder="Search by course, title, instructor, or keyword" value="${esc(state.q)}" aria-label="Search courses">
        </label>
        <div class="chips" role="group" aria-label="Format">
          ${["All"].concat(presentFormats).map(f =>
            `<button class="chip" data-format="${esc(f)}" aria-pressed="${state.format === f}">${esc(f)}</button>`).join("")}
        </div>
        <select class="select-sm" id="day" aria-label="Day">
          ${["Any", "Mon", "Tue", "Wed", "Thu", "Fri", "TBA"].map(d =>
            `<option value="${d}" ${state.day === d ? "selected" : ""}>${d === "Any" ? "Any day" : d}</option>`).join("")}
        </select>
        <button class="chip" id="pagesOnly" aria-pressed="${state.pagesOnly}">With course page</button>
      </div>
      <p class="result-count" id="count"></p>
      <div class="table-wrap">
        <table class="courses">
          <thead><tr>
            ${[["code", "Course"], ["title", "Title"], ["instructor", "Instructor"], ["credits", "Credits"],
               ["schedule", "Day & Time"], ["format", "Format"], ["location", "Location"]].map(([k, label]) =>
              `<th class="col-${k}" ${state.sort.key === k ? `aria-sort="${state.sort.dir > 0 ? "ascending" : "descending"}"` : ""}>
                 <button data-sort="${k}">${label}<span class="arrow">${state.sort.key === k && state.sort.dir < 0 ? "▼" : "▲"}</span></button>
               </th>`).join("")}
          </tr></thead>
          <tbody id="rows"></tbody>
        </table>
      </div>`;

    const drawRows = () => {
      const list = filtered();
      $("#count").textContent = `${list.length} of ${all.length} courses`;
      $("#rows").innerHTML = list.length ? list.map(c => {
        const d = c.details || {};
        const syl = syllabusOf(c);
        const flags = [
          hasPage(c) ? `<span class="flag">Course page</span>` : "",
          syl ? `<a class="flag" href="${esc(syl.url)}" target="_blank" rel="noopener" title="${esc(syl.note ? "Open the " + syl.note + " in a new tab" : "Open the syllabus in a new tab")}">Syllabus</a>` : "",
          d.flyer ? `<span class="flag">Flyer</span>` : "",
          d.stories && d.stories.length ? `<span class="flag">Stories</span>` : ""
        ].filter(Boolean);
        return `<tr data-id="${esc(c.id)}">
          <td class="code-cell fit"><span class="code">${esc(c.code)}<span class="section">${esc(c.sections.length > 3 ? c.sections.length + " sections" : c.sections.join(", "))}</span></span></td>
          <td class="title-cell"><a href="${link("courses", c.id)}">${esc(c.title)}</a>
            ${flags.length ? `<div class="page-flags">${flags.join("")}</div>` : ""}</td>
          <td class="instr" data-label="Instructor">${esc(instructorText(c))}</td>
          <td class="fit center" data-label="Credits">${esc(c.credits)}</td>
          <td class="when" data-label="When">${esc(c.schedule.label)}${c.schedule.note ? `<br><span class="muted">${esc(c.schedule.note)}</span>` : ""}</td>
          <td class="fit" data-label="Format"><span class="badge ${slugFormat(c.format)}">${esc(c.format)}</span>${formatNote(c) ? `<span class="format-note">${esc(formatNote(c))}</span>` : ""}</td>
          <td class="fit" data-label="Location">${esc(c.location)}</td>
        </tr>`;
      }).join("") : `<tr><td colspan="7" class="empty">No courses match these filters.</td></tr>`;
    };
    drawRows();

    $("#q").addEventListener("input", e => { state.q = e.target.value; drawRows(); });
    $("#day").addEventListener("change", e => { state.day = e.target.value; drawRows(); });
    $("#pagesOnly").addEventListener("click", e => {
      state.pagesOnly = !state.pagesOnly; e.currentTarget.setAttribute("aria-pressed", state.pagesOnly); drawRows();
    });
    view.querySelectorAll("[data-format]").forEach(b => b.addEventListener("click", () => {
      state.format = b.dataset.format;
      view.querySelectorAll("[data-format]").forEach(x => x.setAttribute("aria-pressed", x === b));
      drawRows();
    }));
    view.querySelectorAll("[data-sort]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.sort;
      state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : 1 };
      renderTable();
    }));
    $("#rows").addEventListener("click", e => {
      const tr = e.target.closest("tr[data-id]");
      if (tr && !e.target.closest("a")) location.hash = link("courses", tr.dataset.id);
    });
  }

  // ---------- Course Details index ----------
  function cardThumb(c) {
    const d = c.details || {};
    const img = d.cover || (d.stories && d.stories[0] && d.stories[0].photos && d.stories[0].photos[0] && d.stories[0].photos[0].src);
    return img
      ? `<div class="thumb" style="background-image:url('${esc(img)}')"></div>`
      : `<div class="thumb placeholder">${esc(c.code)}</div>`;
  }

  function renderCourses() {
    const all = courses().slice().sort((a, b) => (a.code + a.sections[0]).localeCompare(b.code + b.sections[0]));
    const featured = all.filter(hasPage);
    document.title = `${semesterLabel(state.semester)} Course Details | ${SITE.title}`;

    view.innerHTML = `
      <div class="page-head">
        <div class="eyebrow">${eyebrow(state.semester)}</div>
        <h1>Course Details</h1>
        <p class="lede">Course pages with highlights, student stories, flyers, and syllabi. Every course also has a basic page with its catalog description.</p>
      </div>
      ${featured.length ? `
        <div class="group-title">Course pages</div>
        <div class="card-grid">
          ${featured.map(c => `
            <a class="course-card" href="${link("courses", c.id)}">
              ${cardThumb(c)}
              <div class="body">
                <div class="meta">${esc(c.code)} · ${esc(c.schedule.label)} · ${esc(c.format)}</div>
                <div class="ttl">${esc(c.title)}</div>
                <div class="who">${esc(instructorText(c))}</div>
              </div>
            </a>`).join("")}
        </div>` : ""}
      <div class="group-title">All ${esc(semesterLabel(state.semester))} courses</div>
      <div class="compact-list">
        ${all.map(c => `
          <a href="${link("courses", c.id)}">
            <strong>${esc(c.code)} <span class="muted">${esc(c.sections.length > 3 ? "" : c.sections.join(", "))}</span></strong>
            <span>${esc(c.title)}</span>
            <span class="who">${esc(instructorText(c))}</span>
          </a>`).join("")}
      </div>`;
  }

  // ---------- One course ----------
  function photoGrid(photos) {
    if (!photos || !photos.length) return "";
    return `<div class="photo-strip">
      <button class="strip-btn prev" type="button" aria-label="Previous photos" hidden>&#8249;</button>
      <div class="track" tabindex="0">
        ${photos.map(p => `
          <figure>
            <button class="photo-btn" data-src="${esc(p.src)}" data-cap="${esc(p.caption || "")}" aria-label="Open photo: ${esc(p.alt || p.caption || "")}">
              <img src="${esc(p.src)}" alt="${esc(p.alt || "")}" loading="lazy">
            </button>
            ${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ""}
          </figure>`).join("")}
      </div>
      <button class="strip-btn next" type="button" aria-label="Next photos" hidden>&#8250;</button>
    </div>`;
  }

  // Show the scroll arrows only when a strip is wider than its box, and keep them in sync.
  function initStrips() {
    view.querySelectorAll(".photo-strip").forEach(strip => {
      const track = strip.querySelector(".track");
      const prev = strip.querySelector(".prev");
      const next = strip.querySelector(".next");
      const update = () => {
        const overflow = track.scrollWidth > track.clientWidth + 4;
        prev.hidden = !overflow || track.scrollLeft <= 4;
        next.hidden = !overflow || track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      };
      const step = () => Math.max(200, track.clientWidth * 0.8);
      prev.addEventListener("click", () => track.scrollBy({ left: -step(), behavior: "smooth" }));
      next.addEventListener("click", () => track.scrollBy({ left: step(), behavior: "smooth" }));
      track.addEventListener("scroll", update, { passive: true });
      window.addEventListener("resize", update);
      track.querySelectorAll("img").forEach(img => img.addEventListener("load", update));
      update();
    });
  }

  function renderCourse(id) {
    const all = courses();
    const c = all.find(x => x.id === id);
    if (!c) {
      view.innerHTML = `<div class="page-head"><h1>Course not found</h1>
        <p class="lede">This course is not listed for ${esc(semesterLabel(state.semester))}. <a href="${link("table")}">Back to the course table</a>.</p></div>`;
      return;
    }
    const d = c.details || {};
    document.title = `${c.code} ${c.title} | ${SITE.title}`;
    // Same course code and same title. Special topics courses share a code but are different courses.
    const others = all.filter(x => x.code === c.code && x.title.trim().toLowerCase() === c.title.trim().toLowerCase() && x.id !== c.id);
    const instructorHtml = d.instructorUrl
      ? `<a href="${esc(d.instructorUrl)}">${esc(instructorText(c))}</a>` : esc(instructorText(c));

    const facts = [
      ["Instructor", instructorHtml, true],
      ["Credits", esc(c.credits)],
      ["Day & Time", esc(c.schedule.label).replace(/\n/g, "<br>") + (c.schedule.note ? ` <span class="muted">(${esc(c.schedule.note)})</span>` : "")],
      d.dates || semesterDates(state.semester) ? ["Dates", esc(d.dates || semesterDates(state.semester))] : null,
      ["Format", esc(c.formatLabel || c.format)],
      ["Location", esc(c.location)],
      c.sections.length > 1 ? ["Sections", esc(c.sections.join(", "))] : null
    ].filter(Boolean);

    const flyerImg = d.flyer && d.flyer.image;
    const flyerPdf = d.flyer && d.flyer.pdf;
    const syl = syllabusOf(c);

    view.innerHTML = `
      <div class="crumbs">
        <a href="${link("table")}">${esc(semesterLabel(state.semester))}</a> /
        <a href="${link("courses")}">Course Details</a> / ${esc(c.code)}
      </div>
      <section class="hero ${d.cover ? "" : "no-cover"}">
        <div>
          <div class="eyebrow">${esc(c.code)} · ${esc(sectionText(c))}</div>
          <h1>${esc(c.title)}</h1>
          ${d.tagline ? `<p class="tagline">${esc(d.tagline)}</p>` : ""}
          <dl class="facts">
            ${facts.map(([k, v]) => `<div class="fact"><dt>${k}</dt><dd>${v}</dd></div>`).join("")}
          </dl>
          <div class="actions">
            ${syl ? `<a class="btn primary" href="${esc(syl.url)}" target="_blank" rel="noopener">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/></svg>
              ${esc(syl.label || "View syllabus")}</a>` : ""}
            ${flyerImg || flyerPdf ? `<a class="btn ghost" href="${flyerImg ? "#flyer" : esc(flyerPdf)}" ${flyerImg ? 'data-scroll="flyer"' : 'target="_blank" rel="noopener"'}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>
              Course flyer</a>` : ""}
            <a class="btn ghost" href="${link("table")}">Back to course table</a>
          </div>
        </div>
        ${d.cover ? `<div class="hero-cover" role="img" aria-label="${esc(c.title)} class photo" style="background-image:url('${esc(d.cover)}')"></div>` : ""}
      </section>

      <section class="block">
        <h2>About this course</h2>
        <div class="prose">${c.description ? paragraphs(c.description) : `<p class="muted">Description coming soon.</p>`}</div>
      </section>

      ${d.highlights && d.highlights.length ? `
        <section class="block">
          <h2>Course highlights</h2>
          <div class="highlights">
            ${d.highlights.slice(0, MAX_HIGHLIGHTS).map(h => `<div class="highlight"><h3>${esc(h.title)}</h3><p>${esc(h.text)}</p></div>`).join("")}
          </div>
        </section>` : ""}

      ${flyerImg ? `
        <section class="block" id="flyer">
          <h2>Course flyer</h2>
          <div class="flyer">
            <button class="photo-btn" data-src="${esc(flyerImg)}" data-cap="${esc(c.code)} course flyer" style="all:unset;cursor:zoom-in;display:block">
              <img src="${esc(flyerImg)}" alt="${esc(c.code)} course flyer"></button>
            ${flyerPdf ? `<div class="actions"><a class="btn ghost" href="${esc(flyerPdf)}" target="_blank" rel="noopener">Download PDF</a></div>` : ""}
          </div>
        </section>` : ""}

      ${d.stories && d.stories.length ? `
        <section class="block">
          <h2>Stories from the classroom</h2>
          ${d.stories.map(s => `
            <article class="story">
              <h3>${esc(s.title)}</h3>
              ${s.text ? `<p>${esc(s.text)}</p>` : ""}
              ${photoGrid(s.photos)}
            </article>`).join("")}
        </section>` : ""}

      ${!hasPage(c) ? `<section class="block"><div class="note">More details for this course are coming soon.</div></section>` : ""}

      ${others.length ? `
        <section class="block">
          <h2>Other sections</h2>
          <div class="compact-list">
            ${others.map(o => `
              <a href="${link("courses", o.id)}">
                <strong>${esc(o.code)} <span class="muted">${esc(o.sections.join(", "))}</span></strong>
                <span>${esc(o.schedule.label)} · ${esc(o.format)}</span>
                <span class="who">${esc(instructorText(o))}</span>
              </a>`).join("")}
          </div>
        </section>` : ""}
    `;

    view.querySelectorAll("[data-scroll]").forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      document.getElementById(a.dataset.scroll).scrollIntoView({ behavior: "smooth" });
    }));
    initStrips();

    // Faculty editing (only when the site is reading the Google Sheet)
    if (window.MSTU.fromSheet && window.MSTU.editor && SITE.dataUrl && !window.MSTU.previewMode) {
      view.insertAdjacentHTML("beforeend",
        `<div class="edit-footer"><button type="button" class="edit-link" id="editPage">Edit this page</button></div>`);
      $("#editPage").addEventListener("click", () => window.MSTU.editor.open(c, {
        view,
        semester: state.semester,
        onCancel: () => { renderCourse(id); window.scrollTo(0, 0); },
        onSaved: async () => {
          await window.MSTU.loadFromSheet({ fresh: true, timeout: 30000 });
          renderSidebar();
          renderCourse(id);
          window.scrollTo(0, 0);
        },
      }));
    }
  }

  // ---------- Lightbox ----------
  const lb = $("#lightbox");
  let lastFocus = null;
  function openLightbox(src, cap) {
    lastFocus = document.activeElement;
    $("#lightboxImg").src = src;
    $("#lightboxImg").alt = cap || "";
    $("#lightboxCap").textContent = cap || "";
    lb.hidden = false;
    $("#lightboxClose").focus();
  }
  function closeLightbox() {
    lb.hidden = true;
    $("#lightboxImg").src = "";
    if (lastFocus) lastFocus.focus();
  }
  view.addEventListener("click", e => {
    const b = e.target.closest(".photo-btn");
    if (b) openLightbox(b.dataset.src, b.dataset.cap);
  });
  lb.addEventListener("click", e => { if (e.target === lb || e.target.id === "lightboxClose") closeLightbox(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !lb.hidden) closeLightbox(); });

  // ---------- Mobile menu ----------
  function setMenu(open) {
    document.body.classList.toggle("nav-open", open);
    $("#menuBtn").setAttribute("aria-expanded", open);
  }
  $("#menuBtn").addEventListener("click", () => setMenu(!document.body.classList.contains("nav-open")));
  $("#scrim").addEventListener("click", () => setMenu(false));
  $("#sidebar").addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });

  // ---------- Router ----------
  async function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    const sem = SITE.semesters.find(s => s.id === parts[0]) ? parts[0] : defaultSemester();
    const tab = parts[1] === "courses" ? "courses" : "table";
    const id = tab === "courses" ? parts[2] || null : null;
    const changedPage = state.semester !== sem || state.tab !== tab || state.courseId !== id;
    state.semester = sem; state.tab = tab; state.courseId = id;

    try {
      await ensureSemester(sem);
    } catch (err) {
      view.innerHTML = `<div class="page-head"><h1>Could not load ${esc(semesterLabel(sem))}</h1>
        <p class="lede">${esc(err.message)}</p></div>`;
      return;
    }
    renderSidebar();
    if (tab === "table") renderTable();
    else if (id) renderCourse(id);
    else renderCourses();
    if (changedPage) { window.scrollTo(0, 0); $("#main").focus({ preventScroll: true }); }
  }

  // Preview of unsaved edits, opened from the editor in a new tab: copy the opener's data and swap in the draft
  function startPreview() {
    if (!new URLSearchParams(location.search).has("preview")) return false;
    try {
      const op = window.opener && window.opener.MSTU;
      const draft = op && op.editor && op.editor.previewData && op.editor.previewData();
      if (!draft) return false;
      const clone = x => JSON.parse(JSON.stringify(x));
      SITE.semesters = clone(op.site.semesters);
      SITE.defaultSemester = op.site.defaultSemester;
      SITE.lastUpdated = op.site.lastUpdated;
      window.MSTU.catalogs = clone(op.catalogs);
      window.MSTU.details = clone(op.details);
      (window.MSTU.details[draft.semester] = window.MSTU.details[draft.semester] || {})[draft.courseKey] = draft.details;
      window.MSTU.fromSheet = true;
      window.MSTU.previewMode = true;
      document.body.classList.add("is-preview");
      document.body.insertAdjacentHTML("afterbegin", `
        <div class="preview-bar" role="status">
          <span><strong>Preview.</strong> These changes are not saved yet. Go back to the editor and press Save to publish them.</span>
          <button type="button" class="btn primary" id="previewBack">Back to the editor</button>
        </div>`);
      const fit = () => document.body.style.setProperty("--preview-h", $(".preview-bar").offsetHeight + "px");
      fit(); window.addEventListener("resize", fit);
      $("#previewBack").addEventListener("click", () => {
        try { window.opener.focus(); } catch (e) { /* opener gone */ }
        window.close();
      });
      document.title = "Preview | " + SITE.title;
      return true;
    } catch (err) {
      console.warn("Preview data not available.", err);
      return false;
    }
  }

  // Load from the Google Sheet when data/site.js has a dataUrl, otherwise use the files in data/.
  // A returning visitor sees the copy saved on the last visit at once; the sheet is then checked in the background.
  (async function boot() {
    const preview = startPreview();
    if (!preview && SITE.dataUrl && window.MSTU.loadFromSheet) {
      const shown = window.MSTU.loadCachedSheet && window.MSTU.loadCachedSheet();
      if (shown) {
        window.MSTU.loadFromSheet({ timeout: 30000 }).then(r => {
          if (r && r.ok && r.changed && !document.querySelector(".editor-root")) route();
        });
      } else {
        view.innerHTML = `
          <div class="loading" role="status">
            <span class="spinner" aria-hidden="true"></span>
            <p>Loading courses…</p>
            <p class="muted loading-more" hidden>Still loading. The first visit can take up to 10 seconds.</p>
          </div>`;
        // the extra line appears only when loading is slow, so fast visits never see it
        const slow = setTimeout(() => { const m = view.querySelector(".loading-more"); if (m) m.hidden = false; }, 3000);
        await window.MSTU.loadFromSheet();
        clearTimeout(slow);
      }
    }
    state.semester = defaultSemester();
    window.addEventListener("hashchange", route);
    route();
  })();
})();
