/**
 * TML course site: Google Apps Script for the "TML Course Site Data" spreadsheet.
 *
 * What it does
 *   - setup()      run once (and after pasting a new version): adds checkboxes, protects the
 *                  header rows, writes the README tab, installs the nightly sync, runs the first sync.
 *   - syncAll()    nightly: fills the Syllabi tab from the Syllabi folder and the Photos tab
 *                  from the shared photo folder.
 *   - addSemester() / checkSheet()  menu helpers for the program manager (see the README tab).
 *   - doGet()      the web app the site reads. Returns every tab (except README and History)
 *                  as JSON, without hidden rows.
 *   - doPost()     the "Edit this page" feature on the site: checks the edit passcode, saves
 *                  photos to the shared Drive folder and page text to the Pages tab.
 *                  Set the passcode once with the menu TML site > Set edit passcode.
 *
 * Paste this whole file into Extensions > Apps Script and save. Then, in the sheet, choose
 * TML site > Run setup again, and deploy a new version (Deploy > Manage deployments).
 */

const CONFIG = {
  // Shared folder where faculty upload photos and flyers, one subfolder per course code.
  PHOTOS_FOLDER_ID: '1VDbsCPj9TFOqMJ2TCUSQkxD20qwy2acO',
  // Top "Syllabi" folder (Syllabi > AY 26-27 > Fall 2026). Leave blank to find it from the file below.
  SYLLABI_FOLDER_ID: '',
  // Any syllabus PDF inside a semester folder. Used only to find the Syllabi folder.
  KNOWN_SYLLABUS_FILE_ID: '1Va6D8ug1IxNun_jaw-crQR00Qfwehga6',
  SITE_URL: 'https://jooeunshim.github.io/tml-courses/',   // update after moving the site to a TML account
  NEW_PHOTOS_VISIBLE: true,   // photos found in the shared folder show on the site unless unticked
  SYNC_HOUR: 5,               // nightly sync time (hour, spreadsheet time zone)
  SKIP_TABS: ['README', 'Form responses', 'History'],
  MAX_PASSCODE_TRIES: 5,      // wrong passcodes allowed per 15 minutes before editing pauses
};

const PAGES_HEADER = ['Show', 'Course code', 'Course title (special topics only)', 'Instructor', 'Tagline',
  'Highlight 1 title', 'Highlight 1 text', 'Highlight 2 title', 'Highlight 2 text', 'Highlight 3 title', 'Highlight 3 text',
  'Highlight 4 title', 'Highlight 4 text', 'Highlight 5 title', 'Highlight 5 text',
  'Story title', 'Story text', 'Cover photo link (optional)', 'Submitted', 'Note'];

/* ------------------------------------------------------------------ menu */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('TML site')
    .addItem('Add a semester', 'addSemester')
    .addItem('Check the sheet', 'checkSheet')
    .addSeparator()
    .addItem('Sync syllabi and photos now', 'syncAll')
    .addItem('Set edit passcode', 'setEditPasscode')
    .addSeparator()
    .addItem('Run setup again', 'setup')
    .addToUi();
}

/* Any edit in the sheet clears the web app cache, so the site shows the change on the next visit */
function onEdit() {
  CacheService.getScriptCache().remove('site-json');
}

/* ------------------------------------------------------------------ setup */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  const log = [];

  // 1. Syllabi folder
  const syllabiId = findSyllabiFolderId_();
  log.push(syllabiId ? 'Syllabi folder found.' : 'Could not find the Syllabi folder. Put its ID in CONFIG.SYLLABI_FOLDER_ID.');

  // 2. The faculty Google Form is no longer used: stop it and unlink it from this sheet
  const formId = props.getProperty('FORM_ID');
  if (formId) {
    try {
      const form = FormApp.openById(formId);
      form.setAcceptingResponses(false);
      form.removeDestination();
      log.push('The old faculty form was closed and unlinked. You can delete it from Drive and delete the Form responses tab.');
    } catch (e) {
      log.push('The old faculty form could not be opened (it may already be deleted).');
    }
    props.deleteProperty('FORM_ID');
  }

  // 3. Checkboxes on Show columns (data rows only), header protection, README
  tidyCheckboxes_();
  protectHeaders_();
  writeReadme_();
  log.push('Header rows protected (Sheets asks before anyone changes them). README tab updated.');

  // 4. Triggers: the nightly sync and the cache refresh
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncAll').timeBased().everyDays(1).atHour(CONFIG.SYNC_HOUR).create();
  ScriptApp.newTrigger('warmCache').timeBased().everyMinutes(10).create();
  log.push('Nightly sync and cache refresh installed.');

  // 5. First sync
  const result = syncAll();
  log.push(result);

  // 6. Photo folder sharing check
  try {
    const access = DriveApp.getFolderById(CONFIG.PHOTOS_FOLDER_ID).getSharingAccess();
    if (access !== DriveApp.Access.ANYONE_WITH_LINK && access !== DriveApp.Access.ANYONE) {
      log.push('Photo folder is not shared by link yet, so photos will not load on the site. Set it to Anyone with the link: Viewer.');
    }
  } catch (e) {
    log.push('Could not open the photo folder: ' + e.message);
  }

  Logger.log(log.join('\n'));
  try { SpreadsheetApp.getUi().alert('Setup finished', log.join('\n\n'), SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return log.join('\n');
}

/* ------------------------------------------------------------------ nightly sync */

function syncAll() {
  const parts = [];
  try { parts.push(syncSyllabi_()); } catch (e) { parts.push('Syllabi sync failed: ' + e.message); }
  try { parts.push(syncPhotos_()); } catch (e) { parts.push('Photos sync failed: ' + e.message); }
  try { tidyCheckboxes_(); } catch (e) { parts.push('Checkbox tidy failed: ' + e.message); }
  CacheService.getScriptCache().remove('site-json');
  const msg = parts.join('\n');
  Logger.log(msg);
  return msg;
}

/* Syllabi: Syllabi > AY 26-27 > Fall 2026 > F26_MSTU 4083.003.pdf */
function syncSyllabi_() {
  const rootId = findSyllabiFolderId_();
  if (!rootId) return 'Syllabi: folder not found.';
  const rows = [];
  const walk = (folder, depth) => {
    const m = folder.getName().match(/(Fall|Spring|Winter|Summer)\s*(\d{4})/i);
    if (m) {
      const semId = m[2] + '-' + m[1].toLowerCase();
      const files = folder.getFiles();
      while (files.hasNext()) {
        const f = files.next();
        const p = f.getName().match(/([A-Za-z]{4})\s*[-_ ]?\s*(\d{4})(?:\s*[._\-]\s*([A-Za-z]?\d{1,3}))?/);
        if (!p) continue;
        const code = p[1].toUpperCase() + ' ' + p[2];
        const section = p[3] ? (/^\d+$/.test(p[3]) ? ('00' + p[3]).slice(-3) : p[3].toUpperCase()) : '';
        const access = f.getSharingAccess();
        const isPublic = access === DriveApp.Access.ANYONE_WITH_LINK || access === DriveApp.Access.ANYONE;
        rows.push([semId, code, section, f.getName(), f.getUrl(), isPublic ? '' : 'Not shared by link, visitors cannot open it']);
      }
    }
    if (depth < 3) {
      const subs = folder.getFolders();
      while (subs.hasNext()) walk(subs.next(), depth + 1);
    }
  };
  walk(DriveApp.getFolderById(rootId), 0);

  // Same course, no section, more than one file: the site cannot tell them apart.
  const count = {};
  rows.forEach(r => { if (!r[2]) count[r[0] + '|' + r[1]] = (count[r[0] + '|' + r[1]] || 0) + 1; });
  rows.forEach(r => {
    if (!r[2] && count[r[0] + '|' + r[1]] > 1) {
      r[2] = '?';
      r[5] = 'Several files for this course. Add the section to the file name, e.g. ' + r[3].replace(/\.pdf$/i, '') + '.001.pdf';
    }
  });
  rows.sort((a, b) => (a[0] + a[1] + a[2]).localeCompare(b[0] + b[1] + b[2]));
  writeTable_('Syllabi', ['Semester id', 'Course code', 'Section', 'File name', 'Link', 'Note'], rows, 1);
  return 'Syllabi: ' + rows.length + ' files.';
}

/* Photos: shared folder > MSTU 4133 (or MSTU 4083 Shim) > images and flyers */
function syncPhotos_() {
  const sh = sheet_('Photos');
  const header = ['Show', 'Course code', 'Instructor (optional)', 'Type', 'File name', 'Image link', 'Added', 'Source', 'Note'];
  const existing = readTable_('Photos');
  const keep = existing.filter(r => r['Source'] !== 'drive');
  const prevShow = {};
  existing.filter(r => r['Source'] === 'drive').forEach(r => { prevShow[r['Image link']] = r['Show']; });

  const found = [];
  const root = DriveApp.getFolderById(CONFIG.PHOTOS_FOLDER_ID);
  const courseFolders = root.getFolders();
  const tz = Session.getScriptTimeZone();
  while (courseFolders.hasNext()) {
    const cf = courseFolders.next();
    const m = cf.getName().match(/^\s*([A-Za-z]{4})\s*(\d{4})\s*(.*)$/);
    if (!m) continue;
    const code = m[1].toUpperCase() + ' ' + m[2];
    const hint = m[3].replace(/[()\-_,]/g, ' ').trim();
    const collect = folder => {
      const files = folder.getFiles();
      while (files.hasNext()) {
        const f = files.next();
        const mime = f.getMimeType();
        const isImage = mime.indexOf('image/') === 0;
        const isPdf = mime === 'application/pdf';
        if (!isImage && !isPdf) continue;
        const type = /^cover[-_ ]/i.test(f.getName()) ? 'cover' : (isPdf || /flyer/i.test(f.getName())) ? 'flyer' : 'photo';
        const link = isImage ? 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w1600' : f.getUrl();
        const show = link in prevShow ? prevShow[link] : CONFIG.NEW_PHOTOS_VISIBLE;
        found.push({ 'Show': show, 'Course code': code, 'Instructor (optional)': hint, 'Type': type,
          'File name': f.getName(), 'Image link': link,
          'Added': Utilities.formatDate(f.getDateCreated(), tz, 'yyyy-MM-dd'), 'Source': 'drive', 'Note': '' });
      }
      const subs = folder.getFolders();
      while (subs.hasNext()) collect(subs.next());
    };
    collect(cf);
  }
  const rows = keep.concat(found).map(r => header.map(h => r[h] === undefined ? '' : r[h]));
  writeTable_('Photos', header, rows, 2);
  if (rows.length) sh.getRange(2, 1, rows.length, 1).insertCheckboxes();
  return 'Photos: ' + found.length + ' from Drive, ' + keep.length + ' kept from the site.';
}

/* ------------------------------------------------------------------ helpers for the program manager */

/* TML site > Add a semester: copies last year's tab for the same term (Fall 2027 copies 2026-fall),
   clears its syllabus links, and adds a hidden row to the Semesters tab. */
function addSemester() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const r = ui.prompt('Add a semester', 'Which semester? For example: Fall 2027', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const sem = parseSemester_(r.getResponseText());
  if (!sem) { ui.alert('Please type a term and a year, for example: Fall 2027'); return; }

  const semSh = ss.getSheetByName('Semesters');
  if (!semSh) { ui.alert('The Semesters tab is missing.'); return; }
  const semVals = semSh.getDataRange().getDisplayValues();
  const head = semVals[0].map(h => String(h).trim());
  const col = name => head.indexOf(name);
  const rows = semVals.slice(1).filter(x => String(x[col('Semester id')] || '').trim());
  const tabOf = x => String((col('Course tab') !== -1 && x[col('Course tab')]) || x[col('Semester id')]).trim();
  if (rows.some(x => String(x[col('Semester id')]).trim() === sem.id) || ss.getSheetByName(sem.id)) {
    ui.alert(sem.label + ' is already in the sheet.');
    return;
  }

  const source = pickSourceTab_(sem, rows.map(x => ({ id: String(x[col('Semester id')]).trim(), tab: tabOf(x) })),
    name => !!ss.getSheetByName(name));
  if (!source) { ui.alert('Could not find a semester tab to copy.'); return; }

  const d = ui.prompt('Add a semester', 'Dates to show under ' + sem.label + ' (optional). For example: Sep 8 to Dec 18, ' + sem.year,
    ui.ButtonSet.OK_CANCEL);
  if (d.getSelectedButton() !== ui.Button.OK) return;
  const dates = d.getResponseText().trim();

  // Copy the tab and place it after the last semester tab
  const copy = ss.getSheetByName(source).copyTo(ss).setName(sem.id);
  const tabNames = rows.map(tabOf);
  let pos = 0;
  ss.getSheets().forEach((sh, i) => { if (tabNames.indexOf(sh.getName()) !== -1) pos = i + 1; });
  ss.setActiveSheet(copy);
  ss.moveActiveSheet(Math.min(pos + 1, ss.getNumSheets()));

  // Syllabus links belong to one semester; the new semester's syllabi link from the Syllabi folder
  const cHead = copy.getRange(1, 1, 1, copy.getLastColumn()).getDisplayValues()[0];
  const sylCol = cHead.findIndex(h => /^Syllabus link/i.test(String(h).trim()));
  if (sylCol !== -1 && copy.getLastRow() > 1) copy.getRange(2, sylCol + 1, copy.getLastRow() - 1, 1).clearContent();

  // New row in Semesters, hidden from the site until Show is ticked
  const n = lastDataRow_(semSh, 2) + 1;
  const values = { 'Show': false, 'Semester id': sem.id, 'Label': sem.label, 'Dates': dates, 'Course tab': sem.id, 'Default': false };
  head.forEach((h, i) => {
    if (!(h in values)) return;
    const cell = semSh.getRange(n, i + 1);
    if (h === 'Show' || h === 'Default') { cell.insertCheckboxes(); cell.setValue(false); }
    else { cell.setNumberFormat('@'); cell.setValue(values[h]); }
  });

  protectHeaders_([sem.id]);
  CacheService.getScriptCache().remove('site-json');
  ui.alert('Add a semester',
    'Made the ' + sem.id + ' tab by copying ' + source + '.\n\n' +
    'Next:\n' +
    '1. Update the rows that changed. Add a row for a new course. Type x in Hide for a course that is not offered.\n' +
    '2. Check Days & Time, Location, and Instructor for every course.\n' +
    '3. Run TML site > Check the sheet.\n' +
    '4. In the Semesters tab, tick Show for ' + sem.label + ' when it is ready. Tick Default if the site should open on it.',
    ui.ButtonSet.OK);
}

/* "Fall 2027", "fall2027", "2027 Fall" -> { id: '2027-fall', label: 'Fall 2027', term, year } */
function parseSemester_(text) {
  const m = String(text || '').match(/(fall|spring|winter|summer)\s*(\d{4})|(\d{4})\s*[-_ ]?\s*(fall|spring|winter|summer)/i);
  if (!m) return null;
  const term = (m[1] || m[4]).toLowerCase();
  const year = Number(m[2] || m[3]);
  return { id: year + '-' + term, label: term.charAt(0).toUpperCase() + term.slice(1) + ' ' + year, term: term, year: year };
}

/* Tab to copy: the same term in the closest earlier year, else the last listed semester */
function pickSourceTab_(sem, listed, exists) {
  for (let y = sem.year - 1; y >= sem.year - 5; y--) {
    const id = y + '-' + sem.term;
    const row = listed.find(x => x.id === id);
    if (row && exists(row.tab)) return row.tab;
    if (exists(id)) return id;
  }
  for (let i = listed.length - 1; i >= 0; i--) if (exists(listed[i].tab)) return listed[i].tab;
  return '';
}

/* TML site > Check the sheet: lists rows the site cannot read or will show oddly */
function checkSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tabs = {};
  ss.getSheets().forEach(sh => {
    if (CONFIG.SKIP_TABS.indexOf(sh.getName()) === -1) tabs[sh.getName()] = sh.getDataRange().getDisplayValues();
  });
  const issues = checkTabs_(tabs);
  const ui = SpreadsheetApp.getUi();
  if (!issues.length) { ui.alert('Check the sheet', 'No problems found.', ui.ButtonSet.OK); return; }
  const max = 40;
  const lines = issues.slice(0, max).map(i => '- ' + i.tab + (i.row ? ', row ' + i.row : '') + ': ' + i.msg);
  if (issues.length > max) lines.push('... and ' + (issues.length - max) + ' more. Fix these and run the check again.');
  ui.alert('Check the sheet', issues.length + ' thing(s) to look at:\n\n' + lines.join('\n'), ui.ButtonSet.OK);
}

/* tabs: { tab name: rows of display values, header first }. Returns [{ tab, row, msg }] */
function checkTabs_(tabs) {
  const issues = [];
  const add = (tab, row, msg) => issues.push({ tab: tab, row: row, msg: msg });
  const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const normCode = v => clean(v).toUpperCase().replace(/^([A-Z]{4})\s*(\d{4})$/, '$1 $2');
  const pad = x => (/^\d{1,2}$/.test(x) ? ('00' + x).slice(-3) : x);
  const objs = v => {
    if (!v || !v.length) return [];
    const h = v[0].map(clean);
    return v.slice(1).map((r, i) => {
      const o = { _row: i + 2 };
      h.forEach((k, j) => { o[k] = r[j] == null ? '' : String(r[j]); });
      return o;
    });
  };

  // Semesters
  const sem = tabs['Semesters'];
  if (!sem || !sem.length) { add('Semesters', 0, 'The Semesters tab is missing or empty.'); return issues; }
  const sHead = sem[0].map(clean);
  ['Show', 'Semester id', 'Label', 'Course tab', 'Default'].forEach(n => {
    if (sHead.indexOf(n) === -1) add('Semesters', 1, 'The column ' + n + ' is missing. The site needs this exact column name.');
  });
  const listed = [], shownIds = [], defaults = [], ids = {};
  objs(sem).forEach(o => {
    const id = clean(o['Semester id']);
    if (!id) return;
    if (ids[id]) add('Semesters', o._row, id + ' is listed twice.');
    ids[id] = true;
    const tab = clean(o['Course tab']) || id;
    const shown = clean(o['Show']).toUpperCase() !== 'FALSE';
    if (shown) shownIds.push(id);
    if (clean(o['Default']).toUpperCase() === 'TRUE') {
      defaults.push(id);
      if (!shown) add('Semesters', o._row, id + ' is the Default but Show is not ticked.');
    }
    if (!tabs[tab]) add('Semesters', o._row, 'There is no tab named ' + tab + '. Check the Course tab column and the tab name.');
    else listed.push(tab);
  });
  if (!shownIds.length) add('Semesters', 0, 'No semester has Show ticked, so the site has nothing to show.');
  if (defaults.length > 1) add('Semesters', 0, 'Default is ticked for ' + defaults.join(' and ') + '. Tick only one.');
  if (!defaults.length) add('Semesters', 0, 'No Default is ticked, so the site opens on the last semester in the list.');

  // Names, and courses hidden in every semester
  const names = {};
  objs(tabs['Names']).forEach(o => { const k = clean(o['Name in registrar file']).toUpperCase(); if (k) names[k] = clean(o['Full name']); });
  const hiddenEverywhere = {};
  objs(tabs['Hidden courses']).forEach(o => { const code = normCode(o['Course code']); if (code) hiddenEverywhere[code] = true; });

  // Semester tabs
  Object.keys(tabs).forEach(name => {
    const v = tabs[name];
    if (!v || !v.length) return;
    const head = v[0].map(clean);
    const isListed = listed.indexOf(name) !== -1;
    if (!isListed && head.indexOf('Course Code') === -1) return;
    if (!isListed) add(name, 0, 'This tab is not in the Semesters tab, so the site does not show it.');
    const c = n => head.indexOf(n);
    const missing = ['Course Code', 'Section', 'Course Title', 'Instructor'].filter(n => c(n) === -1);
    if (missing.length) { add(name, 1, 'Missing column: ' + missing.join(', ') + '. Column names must match exactly.'); return; }
    const hideCol = head.findIndex(h => /^Hide/i.test(h));
    const seen = {};
    v.slice(1).forEach((r, i) => {
      const rowNum = i + 2;
      if (r.every(x => clean(x) === '')) return;
      const rawCode = clean(r[c('Course Code')]);
      if (!rawCode) { add(name, rowNum, 'No Course Code, so the site skips this row.'); return; }
      const code = normCode(rawCode);
      if (!/^[A-Z]{4} \d{4}$/.test(code)) add(name, rowNum, 'Course Code ' + rawCode + ' should look like MSTU 4133.');
      const hide = hideCol !== -1 ? clean(r[hideCol]) : '';
      if ((hide && hide.toUpperCase() !== 'FALSE') || hiddenEverywhere[code]) return;
      if (!clean(r[c('Course Title')])) add(name, rowNum, code + ' has no Course Title.');
      const secs = clean(r[c('Section')]).split(/[\/,\n]/).map(x => pad(x.trim())).filter(Boolean);
      if (!secs.length) add(name, rowNum, code + ' has no Section.');
      secs.forEach(sec => {
        const key = code + ' ' + sec;
        if (seen[key]) add(name, rowNum, key + ' is also in row ' + seen[key] + '. Delete one, or type x in Hide.');
        else seen[key] = rowNum;
      });
      clean(r[c('Instructor')]).split(/[\/,\n]/).map(x => clean(x)).filter(Boolean).forEach(n => {
        if (/^[A-Z]\.?\s+\S/.test(n) && !names[n.toUpperCase()]) {
          add(name, rowNum, n + ' will show with an initial. Add the full name to the Names tab, or type the full name here.');
        }
      });
      const fmt = c('Format') !== -1 ? clean(r[c('Format')]) : '';
      // same rule as the site: anything else shows as TBA
      if (fmt && !/hybrid|online|in-person|in person|^tba$/i.test(fmt)) add(name, rowNum, 'Format ' + fmt + ' should be In-Person, Online, or Hybrid. The site shows TBA.');
    });
  });

  // Syllabi for the semesters on the site
  objs(tabs['Syllabi']).forEach(o => {
    if (shownIds.indexOf(clean(o['Semester id'])) === -1) return;
    const file = clean(o['File name']);
    if (clean(o['Section']) === '?') {
      add('Syllabi', o._row, file + ': ' + clean(o['Course code']) + ' has several files without a section number. Rename them like F26_MSTU 4083.001.pdf.');
    } else if (/not shared/i.test(o['Note'])) {
      add('Syllabi', o._row, file + ' is not shared by link, so visitors cannot open it.');
    }
  });

  // Pages
  objs(tabs['Pages']).forEach(o => {
    if (clean(o['Show']).toUpperCase() !== 'TRUE') return;
    const code = normCode(o['Course code']);
    if (!/^[A-Z]{4} \d{4}$/.test(code)) add('Pages', o._row, 'Course code ' + clean(o['Course code']) + ' should look like MSTU 4133.');
  });
  return issues;
}

/* Warning-only protection: Sheets asks "Are you sure?" before anyone edits these cells */
function protectHeaders_(only) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.getSheets().forEach(sh => {
    const name = sh.getName();
    if (only && only.indexOf(name) === -1) return;
    if (name === 'README' || name === 'Form responses') return;
    sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(p => {
      if (String(p.getDescription() || '').indexOf('TML site') === 0) p.remove();
    });
    if (sh.getLastColumn() < 1) return;
    let range, note;
    if (name === 'Syllabi') {
      range = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
      note = 'TML site: rebuilt every night from the Syllabi folder';
    } else if (name === 'History') {
      range = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
      note = 'TML site: earlier versions of course pages';
    } else {
      range = sh.getRange(1, 1, 1, sh.getMaxColumns());
      note = 'TML site: column names the site reads';
    }
    range.protect().setDescription(note).setWarningOnly(true);
  });
}

function writeReadme_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = sheet_('README');
  const lines = [
    '# TML course site: how this sheet works',
    'The site ' + CONFIG.SITE_URL + ' reads this sheet. A change here shows on the site the next time a page is opened.',
    '',
    '# Courses',
    'Each semester has its own tab, for example 2027-spring. One row is one course section.',
    'Add a course: add a row and fill in Course Code (MSTU 4133), Section (001), Course Title, Instructor, and the other columns.',
    'Hide a course for one semester: type x in the Hide column. Delete the row only if it was added by mistake.',
    'Hide a course in every semester (dissertation, fieldwork, advisement): add its code to the Hidden courses tab.',
    'Instructor names: the Names tab turns registrar initials (J Kuwata) into full names. You can also type a full name directly.',
    '',
    '# New semester',
    'TML site > Add a semester copies the same term from last year. Update the rows that changed, then tick Show in the Semesters tab.',
    'Tick Default for the one semester the site should open on.',
    '',
    '# Syllabi',
    'Linked automatically every night from the Syllabi folder (Syllabi > AY 26-27 > Fall 2026). Name files like F26_MSTU 4083.001.pdf.',
    'The section number after the dot is needed only when a course has several sections. Files must be shared as Anyone with the link.',
    'Until a course has a syllabus for the new semester, the site shows last year\'s syllabus for the same term and says which semester it is from.',
    'A link typed in the Syllabus link column of a semester tab is used before the Syllabi folder (for example a course website).',
    'TML site > Sync syllabi and photos now runs the same update right away.',
    '',
    '# Course pages',
    'Faculty edit their own pages on the site with Edit this page at the bottom of each course page. Set the passcode with TML site > Set edit passcode.',
    'Page text is in the Pages tab and photos are in the Photos tab. Untick Show to hide a row. The History tab keeps earlier versions of each page.',
    '',
    '# Before you finish',
    'TML site > Check the sheet lists anything the site cannot read.',
    'Do not rename tabs or the column names in row 1. Sheets asks before anyone changes them.',
  ];
  sh.clear();
  sh.getRange(1, 1, lines.length, 1).setValues(lines.map(l => [l.replace(/^# /, '')])).setWrap(true).setVerticalAlignment('top');
  lines.forEach((l, i) => { if (/^# /.test(l)) sh.getRange(i + 1, 1).setFontWeight('bold').setFontSize(i === 0 ? 14 : 11); });
  sh.setColumnWidth(1, 900);
  ss.setActiveSheet(sh);
  ss.moveActiveSheet(1);
}

/* ------------------------------------------------------------------ web app for the site */

function doGet() {
  const cached = cacheGet_();
  if (cached) return json_(cached);
  const body = buildSiteJson_();
  cachePut_(body);
  return json_(body);
}

/* Every 10 minutes: rebuild the cached copy if an edit cleared it, so visitors rarely wait for the sheet to be read */
function warmCache() {
  if (!cacheGet_()) cachePut_(buildSiteJson_());
}

/* The cached copy is split into pieces (a cache value holds at most 100 KB). Removing 'site-json' clears it. */
const CACHE_KEY = 'site-json';
const CACHE_SECONDS = 21600;   // 6 hours; any sheet edit, page save, or sync clears it sooner
function cachePut_(body) {
  const size = 30000;
  const parts = {};
  const n = Math.ceil(body.length / size);
  for (let i = 0; i < n; i++) parts[CACHE_KEY + '-' + i] = body.substr(i * size, size);
  try {
    const cache = CacheService.getScriptCache();
    cache.putAll(parts, CACHE_SECONDS);
    cache.put(CACHE_KEY, String(n), CACHE_SECONDS);
  } catch (e) { Logger.log('cachePut_: ' + e.message); }
}
function cacheGet_() {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(CACHE_KEY) || 0);
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(CACHE_KEY + '-' + i);
  const got = cache.getAll(keys);
  let out = '';
  for (let i = 0; i < keys.length; i++) {
    if (got[keys[i]] == null) return null;
    out += got[keys[i]];
  }
  return out;
}

function buildSiteJson_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tabs = {};
  ss.getSheets().forEach(sh => {
    const name = sh.getName();
    if (CONFIG.SKIP_TABS.indexOf(name) !== -1) return;
    const values = sh.getDataRange().getDisplayValues();
    if (!values.length) return;
    const head = values[0];
    const showCol = head.indexOf('Show');
    const hideCol = head.findIndex(h => /^Hide/i.test(h));
    const rows = values.slice(1).filter(r => {
      if (r.every(c => c === '')) return false;
      if (showCol !== -1 && (name === 'Pages' || name === 'Photos') && String(r[showCol]).toUpperCase() !== 'TRUE') return false;
      if (hideCol !== -1 && String(r[hideCol]).trim() !== '' && String(r[hideCol]).toUpperCase() !== 'FALSE') return false;
      return true;
    });
    tabs[name] = [head].concat(rows);
  });
  return JSON.stringify({ updated: new Date().toISOString(), tabs: tabs });
}

function json_(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ editing from the site */

function setEditPasscode() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Edit passcode', 'Passcode faculty type on the site to edit a course page:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const code = r.getResponseText().trim();
  if (!code) { ui.alert('The passcode was not changed.'); return; }
  PropertiesService.getScriptProperties().setProperty('EDIT_PASSCODE', code);
  CacheService.getScriptCache().remove('edit-fails');
  ui.alert('Edit passcode saved.');
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'Bad request.' }); }
  try {
    checkPasscode_(req.passcode);
    if (req.action === 'verify') return out_({ ok: true });
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      if (req.action === 'upload') return out_(handleUpload_(req));
      if (req.action === 'save') return out_(handleSave_(req));
    } finally {
      lock.releaseLock();
    }
    return out_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return out_({ ok: false, error: err.message });
  }
}

function out_(obj) { return json_(JSON.stringify(obj)); }

function checkPasscode_(given) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('edit-fails') || 0);
  if (fails >= CONFIG.MAX_PASSCODE_TRIES) throw new Error('Too many wrong passcodes. Please try again in 15 minutes.');
  const real = PropertiesService.getScriptProperties().getProperty('EDIT_PASSCODE');
  if (!real) throw new Error('Editing is not set up yet.');
  if (String(given || '').trim() !== real) {
    cache.put('edit-fails', String(fails + 1), 900);
    throw new Error('Wrong passcode.');
  }
}

function lastName_(instructors) {
  const first = String((instructors || [])[0] || '').trim();
  return first ? first.split(/\s+/).pop() : '';
}

/* Drive folder for uploads from the site: "<code> <last name>", e.g. "MSTU 4037 Shim" */
function courseFolder_(code, instructors) {
  const root = DriveApp.getFolderById(CONFIG.PHOTOS_FOLDER_ID);
  const name = (code + ' ' + lastName_(instructors)).trim();
  const it = root.getFoldersByName(name);
  return it.hasNext() ? it.next() : root.createFolder(name);
}

function handleUpload_(req) {
  const code = String(req.code || '').trim();
  if (!/^[A-Z]{4} \d{4}$/.test(code)) throw new Error('Unknown course.');
  if (!req.data) throw new Error('No file.');
  const kind = ['photo', 'cover', 'flyer'].indexOf(req.kind) !== -1 ? req.kind : 'photo';
  const prefix = kind === 'photo' ? '' : kind + '-';
  const safe = String(req.name || 'upload').replace(/[^A-Za-z0-9._ -]/g, '_').slice(-80);
  const blob = Utilities.newBlob(Utilities.base64Decode(req.data), req.mime || 'application/octet-stream', prefix + safe);
  const file = courseFolder_(code, req.instructors).createFile(blob);
  const isImage = file.getMimeType().indexOf('image/') === 0;
  const link = isImage ? 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1600' : file.getUrl();

  const sh = sheet_('Photos');
  const row = lastDataRow_(sh, 2) + 1;
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  sh.getRange(row, 2, 1, 8).setNumberFormat('@');
  sh.getRange(row, 1, 1, 9).setValues([[true, code, lastName_(req.instructors), kind, file.getName(), link, today, 'drive', '']]);
  sh.getRange(row, 1).insertCheckboxes();
  return { ok: true, link: link };
}

function matchesCourse_(rowCode, rowWho, code, instructors) {
  if (String(rowCode).trim().toUpperCase() !== code) return false;
  const who = String(rowWho || '').trim().toLowerCase();
  if (!who) return true;
  return (instructors || []).some(n => String(n).toLowerCase().indexOf(who) !== -1);
}

function handleSave_(req) {
  const code = String(req.code || '').trim();
  if (!/^[A-Z]{4} \d{4}$/.test(code)) throw new Error('Unknown course.');
  const instructors = req.instructors || [];
  const lowerInstr = instructors.map(n => String(n).toLowerCase());
  const title = String(req.title || '').replace(/^iss:\s*/i, '').trim();
  const isSpecialTopic = /^iss:/i.test(String(req.title || ''));
  const page = req.page || {};
  const tz = Session.getScriptTimeZone();
  const now = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');

  // 1. Pages: update the newest ticked row for this course and instructor, or add one
  const pages = sheet_('Pages');
  const values = pages.getDataRange().getValues();
  const head = values[0].map(String);
  const c = name => head.indexOf(name);
  let target = -1, targetTime = -1;
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (r[c('Show')] !== true) continue;
    if (String(r[c('Course code')]).trim().toUpperCase() !== code) continue;
    const who = String(r[c('Instructor')] || '').trim().toLowerCase();
    if (who && lowerInstr.indexOf(who) === -1) continue;
    const t = String(r[c('Course title (special topics only)')] || '').replace(/^iss:\s*/i, '').trim().toLowerCase();
    const tk = title.toLowerCase();
    if (t && tk.indexOf(t) === -1 && t.indexOf(tk) === -1) continue;
    const time = r[c('Submitted')] instanceof Date ? r[c('Submitted')].getTime() : (Date.parse(r[c('Submitted')]) || 0);
    if (time >= targetTime) { target = i; targetTime = time; }
  }
  const row = {};
  head.forEach(h => { row[h] = ''; });
  if (target !== -1) {
    head.forEach((h, j) => { row[h] = values[target][j]; });
    const hist = sheet_('History');
    if (hist.getLastRow() === 0) hist.appendRow(['Saved', 'Course code', 'Instructor', 'Previous version']);
    hist.appendRow([now, code, row['Instructor'], JSON.stringify(row)]);
  } else {
    row['Course code'] = code;
    row['Instructor'] = instructors[0] || '';
    row['Course title (special topics only)'] = isSpecialTopic ? title : '';
  }
  row['Show'] = true;
  row['Tagline'] = String(page.tagline || '').trim();
  const hl = Array.isArray(page.highlights) ? page.highlights.slice(0, 5) : [];
  for (let i = 1; i <= 5; i++) {
    const h = hl[i - 1] || {};
    row['Highlight ' + i + ' title'] = String(h.title || '').trim();
    row['Highlight ' + i + ' text'] = String(h.text || '').trim();
  }
  row['Story title'] = String(page.storyTitle || '').trim();
  row['Story text'] = String(page.storyText || '').trim();
  row['Cover photo link (optional)'] = String(page.cover || '').trim();
  row['Submitted'] = now;
  row['Note'] = 'Edited on the site';
  const out = head.map(h => (row[h] instanceof Date ? Utilities.formatDate(row[h], tz, 'yyyy-MM-dd HH:mm:ss') : row[h]));
  const rowNum = target !== -1 ? target + 1 : lastDataRow_(pages, 2) + 1;
  pages.getRange(rowNum, 2, 1, head.length - 1).setNumberFormat('@');
  pages.getRange(rowNum, 1, 1, head.length).setValues([out]);
  pages.getRange(rowNum, 1).insertCheckboxes();

  // 2. Photos: hide removed photos, keep a single cover and a single flyer
  const ph = sheet_('Photos');
  const pv = ph.getDataRange().getValues();
  const ph_ = pv[0].map(String);
  const pc = name => ph_.indexOf(name);
  const removed = new Set((req.removePhotos || []).map(String));
  const cover = row['Cover photo link (optional)'];
  for (let i = 1; i < pv.length; i++) {
    const r = pv[i];
    if (!matchesCourse_(r[pc('Course code')], r[pc('Instructor (optional)')], code, instructors)) continue;
    const link = String(r[pc('Image link')]);
    const type = String(r[pc('Type')]).toLowerCase();
    let show = r[pc('Show')];
    if (removed.has(link)) show = false;
    if (type === 'cover') show = !!cover && link === cover;
    if (type === 'flyer' && req.flyer) show = !!req.flyer.link && link === req.flyer.link;
    if (show !== r[pc('Show')]) ph.getRange(i + 1, pc('Show') + 1).setValue(show);
  }

  CacheService.getScriptCache().remove('site-json');
  return { ok: true };
}

/* ------------------------------------------------------------------ helpers */

function findSyllabiFolderId_() {
  const props = PropertiesService.getScriptProperties();
  if (CONFIG.SYLLABI_FOLDER_ID) return CONFIG.SYLLABI_FOLDER_ID;
  const saved = props.getProperty('SYLLABI_FOLDER_ID');
  if (saved) return saved;
  try {
    let folder = DriveApp.getFileById(CONFIG.KNOWN_SYLLABUS_FILE_ID).getParents().next();  // Fall 2026
    for (let i = 0; i < 3 && folder; i++) {
      if (/syllabi/i.test(folder.getName())) break;
      const parents = folder.getParents();
      folder = parents.hasNext() ? parents.next() : null;
    }
    if (folder && /syllabi/i.test(folder.getName())) {
      props.setProperty('SYLLABI_FOLDER_ID', folder.getId());
      return folder.getId();
    }
  } catch (e) { Logger.log('findSyllabiFolderId_: ' + e.message); }
  return '';
}

/* Last row (1-based) that has a value in column keyCol, or 1 when there is only the header */
function lastDataRow_(sh, keyCol) {
  const n = sh.getLastRow();
  if (n < 2) return 1;
  const vals = sh.getRange(2, keyCol, n - 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) {
    if (String(vals[i][0]).trim() !== '') return i + 2;
  }
  return 1;
}

/* Checkboxes only on rows that hold data; empty rows below lose theirs */
function tidyCheckboxes_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  [['Pages', [1]], ['Photos', [1]], ['Semesters', [1, 6]]].forEach(([name, cols]) => {
    const sh = ss.getSheetByName(name);
    if (!sh) return;
    const last = lastDataRow_(sh, 2);
    const max = sh.getMaxRows();
    cols.forEach(c => {
      if (last >= 2) sh.getRange(2, c, last - 1, 1).insertCheckboxes();
      if (max > last) sh.getRange(last + 1, c, max - last, 1).removeCheckboxes();
    });
  });
}

function sheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function readTable_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const values = sh.getDataRange().getValues();
  const head = values[0].map(String);
  // A row counts only if it has something besides an unticked checkbox
  return values.slice(1).filter(r => r.some(c => c !== '' && c !== false && c !== null)).map(r => {
    const o = {};
    head.forEach((h, i) => { o[h] = r[i]; });
    return o;
  });
}

/* textFromCol: first column (1-based) kept as plain text, so 001 stays 001 and dates stay as written */
function writeTable_(name, header, rows, textFromCol) {
  const sh = sheet_(name);
  sh.clearContents();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (rows.length) {
    const from = textFromCol || 1;
    sh.getRange(2, from, rows.length, header.length - from + 1).setNumberFormat('@');
    sh.getRange(2, 1, rows.length, header.length).setValues(rows);
  }
  sh.setFrozenRows(1);
}
