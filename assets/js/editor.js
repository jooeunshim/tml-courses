/* "Edit this page" for course pages. Faculty type the shared passcode, edit the text and photos
 * in place, and Save. The Apps Script web app (dataUrl) checks the passcode and writes to the
 * Google Sheet and the shared Drive photo folder. Changes show on the next page load.
 */
(function () {
  "use strict";

  const MAX_SIDE = 1600;          // photos are resized to this many pixels on the long side
  const MAX_FILE_MB = 25;

  const esc = s => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  function getPass() { try { return sessionStorage.getItem("tml-edit-pass") || ""; } catch (e) { return ""; } }
  function setPass(p) { try { sessionStorage.setItem("tml-edit-pass", p); } catch (e) { /* private mode */ } }
  function clearPass() { try { sessionStorage.removeItem("tml-edit-pass"); } catch (e) { /* ignore */ } }

  async function post(payload) {
    const res = await fetch(window.MSTU.site.dataUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },   // simple request, no preflight
      body: JSON.stringify(payload),
    });
    let data;
    try { data = await res.json(); } catch (e) { throw new Error("The server did not answer. Please try again."); }
    if (!data.ok) throw new Error(data.error || "Something went wrong.");
    return data;
  }

  /* ---------- files ---------- */
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp|bmp)$/i.test(file.type)) return file;   // HEIC, GIF, PDF go up as they are
    try {
      const img = await loadImage(file);
      const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      if (scale === 1 && file.size < 1.5 * 1024 * 1024) return file;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.85));
      return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
    } catch (e) {
      return file;
    }
  }
  function toBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1] || "");
      r.onerror = () => reject(new Error("Could not read " + file.name));
      r.readAsDataURL(file);
    });
  }
  const isImageFile = f => /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name);
  const isFlyerFile = f => isImageFile(f) || f.type === "application/pdf" || /\.pdf$/i.test(f.name);

  /* ---------- passcode dialog ---------- */
  function askPasscode() {
    return new Promise(resolve => {
      const wrap = document.createElement("div");
      wrap.className = "edit-dialog";
      wrap.innerHTML = `
        <form class="edit-dialog-box" role="dialog" aria-modal="true" aria-labelledby="passTitle">
          <h2 id="passTitle">Edit this course page</h2>
          <p class="muted">Enter the faculty passcode.</p>
          <input id="passInput" type="password" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="Passcode">
          <p class="edit-error" id="passError" hidden></p>
          <div class="edit-dialog-actions">
            <button type="button" class="btn ghost" data-act="cancel">Cancel</button>
            <button type="submit" class="btn primary">Continue</button>
          </div>
        </form>`;
      document.body.appendChild(wrap);
      const input = wrap.querySelector("#passInput");
      const err = wrap.querySelector("#passError");
      const close = val => { wrap.remove(); resolve(val); };
      input.focus();
      wrap.querySelector('[data-act="cancel"]').addEventListener("click", () => close(null));
      wrap.addEventListener("keydown", e => { if (e.key === "Escape") close(null); });
      wrap.querySelector("form").addEventListener("submit", async e => {
        e.preventDefault();
        const pass = input.value.trim();
        if (!pass) return;
        err.hidden = true;
        const btn = wrap.querySelector('button[type="submit"]');
        btn.disabled = true; btn.textContent = "Checking…";
        try {
          await post({ action: "verify", passcode: pass });
          setPass(pass);
          close(pass);
        } catch (ex) {
          err.textContent = ex.message; err.hidden = false;
          btn.disabled = false; btn.textContent = "Continue";
          input.select();
        }
      });
    });
  }

  /* ---------- drop zones ---------- */
  function wireDrop(zone, { multiple, accept, onFiles }) {
    const input = zone.querySelector('input[type="file"]');
    const take = list => {
      let files = Array.from(list || []).filter(accept);
      const tooBig = files.filter(f => f.size > MAX_FILE_MB * 1024 * 1024);
      files = files.filter(f => f.size <= MAX_FILE_MB * 1024 * 1024);
      const note = zone.querySelector(".drop-note");
      const msgs = [];
      if (!multiple && files.length > 1) { msgs.push("Only one file here, so the first one was used."); files = files.slice(0, 1); }
      if (tooBig.length) msgs.push(`${tooBig.length} file(s) over ${MAX_FILE_MB} MB were skipped.`);
      if (note) { note.textContent = msgs.join(" "); note.hidden = !msgs.length; }
      if (files.length) onFiles(files);
    };
    zone.addEventListener("click", e => { if (!e.target.closest("button")) input.click(); });
    zone.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
    input.addEventListener("change", () => { take(input.files); input.value = ""; });
    ["dragenter", "dragover"].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.add("over"); }));
    ["dragleave", "drop"].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.remove("over"); }));
    zone.addEventListener("drop", e => take(e.dataTransfer && e.dataTransfer.files));
  }

  /* ---------- editor ---------- */
  function start(course, opts) {
    const view = opts.view;
    const base = course.edit || { tagline: "", highlights: [], storyTitle: "", storyText: "", photos: [], cover: null, flyer: null };
    const st = {
      photos: base.photos.map(p => ({ link: p.link, src: p.src, removed: false })),
      added: [],                      // {file, url}
      cover: base.cover ? { link: base.cover.link, src: base.cover.src } : null,
      coverNew: null,                 // {file, url}
      flyer: base.flyer ? Object.assign({}, base.flyer) : null,
      flyerNew: null,                 // {file, url, isPdf}
      flyerChanged: false,
      dirty: false,
      saving: false,
    };
    const hl = [0, 1, 2, 3, 4].map(i => base.highlights[i] || { title: "", text: "" });

    // Render into a fresh element so its listeners go away with it when the page re-renders
    view.innerHTML = `<div class="editor-root"></div>`;
    const root = view.firstElementChild;
    root.innerHTML = `
      <div class="crumbs"><a href="#" data-act="cancel">${esc(course.code)}</a> / Edit</div>
      <div class="editor">
        <div class="editor-bar">
          <div>
            <div class="eyebrow">Editing · ${esc(course.code)}</div>
            <h1>${esc(course.title)}</h1>
            <p class="muted">Preview shows the page with your changes in a new tab. Nothing is published until you press Save, and then it shows on the site right away. Course times, rooms, and the description come from the registrar and are not edited here.</p>
          </div>
        </div>

        <section class="edit-block">
          <h2>Tagline</h2>
          <p class="muted">One sentence that tells students why to take this course.</p>
          <textarea id="edTagline" rows="2" maxlength="300">${esc(base.tagline)}</textarea>
        </section>

        <section class="edit-block">
          <h2>Course highlights</h2>
          <p class="muted">Up to five. A short title and one or two sentences each. Leave a box empty to skip it.</p>
          <div class="edit-highlights">
            ${hl.map((h, i) => `
              <div class="edit-hl">
                <label>Highlight ${i + 1} title<input type="text" data-hl-title="${i}" value="${esc(h.title)}" maxlength="120"></label>
                <label>Description<textarea data-hl-text="${i}" rows="4" maxlength="800">${esc(h.text)}</textarea></label>
              </div>`).join("")}
          </div>
        </section>

        <section class="edit-block">
          <h2>Story from the classroom</h2>
          <p class="muted">A short title and one or two sentences. Keep semesters and dates out so the photos can be reused.</p>
          <label>Story title<input type="text" id="edStoryTitle" value="${esc(base.storyTitle)}" maxlength="120" placeholder="For example: Final showcase"></label>
          <label>Story text<textarea id="edStoryText" rows="3" maxlength="1200">${esc(base.storyText)}</textarea></label>
          <h3 class="edit-sub">Photos</h3>
          <div class="dropzone" id="dzPhotos" tabindex="0" role="button" aria-label="Add photos">
            <input type="file" accept="image/*" multiple hidden>
            <strong>Drop photos here</strong> or click to choose. You can add many at once.
            <span class="drop-note" hidden></span>
          </div>
          <div class="edit-photos" id="edPhotos"></div>
        </section>

        <section class="edit-block edit-two">
          <div>
            <h2>Cover photo</h2>
            <p class="muted">One photo at the top of the page. If empty, the first story photo is used.</p>
            <div class="dropzone single" id="dzCover" tabindex="0" role="button" aria-label="Choose a cover photo">
              <input type="file" accept="image/*" hidden>
              <div class="single-preview" id="coverPreview"></div>
              <span class="drop-note" hidden></span>
            </div>
          </div>
          <div>
            <h2>Course flyer</h2>
            <p class="muted">One image or PDF.</p>
            <div class="dropzone single" id="dzFlyer" tabindex="0" role="button" aria-label="Choose a course flyer">
              <input type="file" accept="image/*,application/pdf" hidden>
              <div class="single-preview" id="flyerPreview"></div>
              <span class="drop-note" hidden></span>
            </div>
          </div>
        </section>

        <div class="editor-actions">
          <span class="edit-status" id="edStatus" aria-live="polite"></span>
          <button type="button" class="btn ghost" data-act="cancel">Cancel</button>
          <button type="button" class="btn ghost" id="edPreview" title="Opens the page with your changes in a new tab. Nothing is saved.">Preview</button>
          <button type="button" class="btn primary" id="edSave">Save</button>
        </div>
      </div>`;

    const $ = sel => root.querySelector(sel);
    window.scrollTo(0, 0);
    // text boxes grow with their content, so long highlights are fully visible
    const grow = el => { el.style.height = "auto"; el.style.height = (el.scrollHeight + 2) + "px"; };
    root.querySelectorAll("textarea").forEach(grow);
    root.addEventListener("input", e => { if (e.target.tagName === "TEXTAREA") grow(e.target); });
    const status = (msg, kind) => {
      const el = $("#edStatus");
      el.textContent = msg || "";
      el.classList.toggle("error", kind === true || kind === "error");
      el.classList.toggle("pending", kind === "pending");
    };
    const markDirty = () => {
      st.dirty = true;
      if (!st.saving) status("Not saved yet. Press Save to publish your changes.", "pending");
    };
    root.addEventListener("input", markDirty);

    function drawPhotos() {
      const items = st.photos.map((p, i) => `
          <figure class="edit-photo ${p.removed ? "removed" : ""}">
            <img src="${esc(p.src)}" alt="">
            <button type="button" class="photo-x" data-photo="${i}" aria-label="${p.removed ? "Keep this photo" : "Remove this photo"}">${p.removed ? "Undo" : "×"}</button>
          </figure>`)
        .concat(st.added.map((p, i) => `
          <figure class="edit-photo new">
            <img src="${esc(p.url)}" alt="">
            <span class="new-tag">New</span>
            <button type="button" class="photo-x" data-added="${i}" aria-label="Remove this photo">×</button>
          </figure>`));
      $("#edPhotos").innerHTML = items.length ? items.join("") : `<p class="muted">No photos yet.</p>`;
    }
    function drawCover() {
      const src = st.coverNew ? st.coverNew.url : st.cover ? st.cover.src : "";
      $("#coverPreview").innerHTML = src
        ? `<img src="${esc(src)}" alt=""><button type="button" class="photo-x" data-clear="cover" aria-label="Remove cover photo">×</button>`
        : `<strong>Drop one photo here</strong> or click to choose.`;
    }
    function drawFlyer() {
      const f = st.flyerNew || st.flyer;
      let inner = `<strong>Drop one image or PDF here</strong> or click to choose.`;
      if (f) {
        inner = f.isPdf
          ? `<div class="pdf-chip">PDF · ${esc(f.file ? f.file.name : "Current flyer")}</div>`
          : `<img src="${esc(f.url || f.src)}" alt="">`;
        inner += `<button type="button" class="photo-x" data-clear="flyer" aria-label="Remove flyer">×</button>`;
      }
      $("#flyerPreview").innerHTML = inner;
    }
    drawPhotos(); drawCover(); drawFlyer();

    root.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) {
        const a = e.target.closest('a[data-act="cancel"]');
        if (a) { e.preventDefault(); leave(); }
        return;
      }
      if (b.dataset.act === "cancel") { leave(); return; }
      if (b.dataset.photo !== undefined) { const p = st.photos[+b.dataset.photo]; p.removed = !p.removed; markDirty(); drawPhotos(); }
      if (b.dataset.added !== undefined) { const [p] = st.added.splice(+b.dataset.added, 1); URL.revokeObjectURL(p.url); markDirty(); drawPhotos(); }
      if (b.dataset.clear === "cover") { e.stopPropagation(); st.cover = null; st.coverNew = null; markDirty(); drawCover(); }
      if (b.dataset.clear === "flyer") { e.stopPropagation(); st.flyer = null; st.flyerNew = null; st.flyerChanged = true; markDirty(); drawFlyer(); }
    });

    wireDrop($("#dzPhotos"), { multiple: true, accept: isImageFile, onFiles: files => {
      files.forEach(f => st.added.push({ file: f, url: URL.createObjectURL(f) }));
      markDirty(); drawPhotos();
    } });
    wireDrop($("#dzCover"), { multiple: false, accept: isImageFile, onFiles: ([f]) => {
      st.coverNew = { file: f, url: URL.createObjectURL(f) }; markDirty(); drawCover();
    } });
    wireDrop($("#dzFlyer"), { multiple: false, accept: isFlyerFile, onFiles: ([f]) => {
      const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
      st.flyerNew = { file: f, url: isPdf ? "" : URL.createObjectURL(f), isPdf }; st.flyerChanged = true; markDirty(); drawFlyer();
    } });

    // What the preview tab shows: the same shape the site builds from the sheet
    function draft() {
      const val = sel => (root.querySelector(sel).value || "").trim();
      const highlights = [0, 1, 2, 3, 4]
        .map(i => ({ title: val(`[data-hl-title="${i}"]`), text: val(`[data-hl-text="${i}"]`) }))
        .filter(h => h.title || h.text);
      const photos = st.photos.filter(p => !p.removed).map(p => ({ src: p.src, alt: "" }))
        .concat(st.added.map(p => ({ src: p.url, alt: "" })));
      const d = {};
      if (val("#edTagline")) d.tagline = val("#edTagline");
      if (highlights.length) d.highlights = highlights;
      const storyTitle = val("#edStoryTitle"), storyText = val("#edStoryText");
      if (storyTitle || storyText || photos.length) d.stories = [{ title: storyTitle || "From the classroom", text: storyText, photos }];
      const cover = st.coverNew ? st.coverNew.url : st.cover ? st.cover.src : (photos[0] && photos[0].src);
      if (cover) d.cover = cover;
      const f = st.flyerNew || st.flyer;
      if (f) {
        if (f.isPdf) {
          if (st.flyerNew && !st.flyerNew.pdfUrl) st.flyerNew.pdfUrl = URL.createObjectURL(st.flyerNew.file);
          d.flyer = { pdf: st.flyerNew ? st.flyerNew.pdfUrl : f.link };
        } else {
          d.flyer = { image: f.url || f.src };
        }
      }
      return { semester: opts.semester, courseKey: course.key, courseId: course.id, details: d };
    }
    window.MSTU.editor.previewData = draft;
    $("#edPreview").addEventListener("click", () => {
      const url = location.pathname + "?preview=" + Date.now() + "#/" + opts.semester + "/courses/" + course.id;
      const w = window.open(url, "tml-preview");
      if (!w) { status("Your browser blocked the preview tab. Allow pop-ups for this site and try again.", "error"); return; }
      status(st.dirty ? "Preview opened in a new tab. Not saved yet. Press Save to publish your changes." : "Preview opened in a new tab.", st.dirty ? "pending" : "");
    });

    const beforeUnload = e => { if (st.dirty && !st.saving) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", beforeUnload);

    function leave() {
      if (st.dirty && !confirmLeave()) return;
      window.removeEventListener("beforeunload", beforeUnload);
      window.MSTU.editor.previewData = null;
      opts.onCancel();
    }
    function confirmLeave() { return window.confirm("Leave without saving your changes?"); }

    $("#edSave").addEventListener("click", async () => {
      if (st.saving) return;
      if (!getPass()) {
        const p = await askPasscode();
        if (!p) return;
      }
      st.saving = true;
      const btn = $("#edSave"); btn.disabled = true;
      const who = { passcode: getPass(), code: course.code, instructors: course.instructors, title: course.title };
      try {
        const uploads = st.added.length + (st.coverNew ? 1 : 0) + (st.flyerNew ? 1 : 0);
        let n = 0;
        const send = async (file, kind) => {
          n += 1;
          status(`Uploading ${n} of ${uploads}…`);
          const f = kind === "flyer" && /pdf/i.test(file.type) ? file : await shrink(file);
          const data = await toBase64(f);
          const r = await post(Object.assign({ action: "upload", kind, name: f.name, mime: f.type || "application/octet-stream", data }, who));
          return r.link;
        };
        for (const p of st.added) await send(p.file, "photo");
        let coverLink = st.cover ? st.cover.link : "";
        if (st.coverNew) coverLink = await send(st.coverNew.file, "cover");
        let flyer = null;
        if (st.flyerChanged) flyer = { link: st.flyerNew ? await send(st.flyerNew.file, "flyer") : "" };

        status("Saving…");
        await post(Object.assign({
          action: "save",
          page: {
            tagline: $("#edTagline").value,
            highlights: [0, 1, 2, 3, 4].map(i => ({ title: root.querySelector(`[data-hl-title="${i}"]`).value, text: root.querySelector(`[data-hl-text="${i}"]`).value })),
            storyTitle: $("#edStoryTitle").value,
            storyText: $("#edStoryText").value,
            cover: coverLink,
          },
          removePhotos: st.photos.filter(p => p.removed).map(p => p.link),
          flyer,
        }, who));
        status("Saved. Loading the updated page…");
        st.dirty = false;
        window.removeEventListener("beforeunload", beforeUnload);
        window.MSTU.editor.previewData = null;
        await opts.onSaved();
      } catch (ex) {
        if (/passcode/i.test(ex.message)) clearPass();
        status(ex.message + " Your changes are still here, so you can try again.", true);
        btn.disabled = false;
        st.saving = false;
      }
    });
  }

  window.MSTU.editor = {
    async open(course, opts) {
      let pass = getPass();
      if (!pass) pass = await askPasscode();
      if (!pass) return;
      start(course, opts);
    },
  };
})();
