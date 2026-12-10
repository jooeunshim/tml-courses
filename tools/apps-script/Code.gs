/**
 * TML course site: Google Apps Script for the "TML Course Site Data" spreadsheet.
 *
 * What it does
 *   - setup()      run once: creates the faculty Google Form, links it to this sheet,
 *                  adds checkboxes, installs the nightly sync, runs the first sync.
 *   - syncAll()    nightly: fills the Syllabi tab from the Syllabi folder, fills the Photos tab
 *                  from the shared photo folder, copies new form submissions into Pages.
 *   - doGet()      the web app the site reads. Returns every tab (except README and Form
 *                  responses) as JSON, without hidden rows.
 *   - doPost()     the "Edit this page" feature on the site: checks the edit passcode, saves
 *                  photos to the shared Drive folder and page text to the Pages tab.
 *                  Set the passcode once with the menu TML site > Set edit passcode.
 *
 * Paste this whole file into Extensions > Apps Script, save, choose setup, press Run.
 */

const CONFIG = {
  // Shared folder where faculty upload photos and flyers, one subfolder per course code.
  PHOTOS_FOLDER_ID: '1VDbsCPj9TFOqMJ2TCUSQkxD20qwy2acO',
  // Top "Syllabi" folder (Syllabi > AY 26-27 > Fall 2026). Leave blank to find it from the file below.
  SYLLABI_FOLDER_ID: '',
  // Any syllabus PDF inside a semester folder. Used only to find the Syllabi folder.
  KNOWN_SYLLABUS_FILE_ID: '1Va6D8ug1IxNun_jaw-crQR00Qfwehga6',
  FORM_TITLE: 'TML course page: highlights and stories',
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
    .addItem('Sync now', 'syncAll')
    .addItem('Show form link', 'showFormLink')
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

  // 2. Form
  let form;
  const formId = props.getProperty('FORM_ID');
  if (formId) {
    try { form = FormApp.openById(formId); } catch (e) { form = null; }
  }
  if (!form) {
    form = buildForm_();
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
    props.setProperty('FORM_ID', form.getId());
    SpreadsheetApp.flush();
    Utilities.sleep(2000);
    const linked = ss.getSheets().find(sh => { const u = sh.getFormUrl && sh.getFormUrl(); return u && u.indexOf(form.getId()) !== -1; })
      || ss.getSheets().find(sh => /^Form Responses/i.test(sh.getName()));
    if (linked) linked.setName('Form responses');
    log.push('Form created.');
  } else {
    log.push('Form already exists.');
  }
  refreshNameChoices_(form);

  // 3. Checkboxes on Show columns (data rows only)
  tidyCheckboxes_();

  // 4. Triggers
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncAll').timeBased().everyDays(1).atHour(CONFIG.SYNC_HOUR).create();
  ScriptApp.newTrigger('onFormSubmitHandler').forSpreadsheet(ss).onFormSubmit().create();
  log.push('Nightly sync and form trigger installed.');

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

  log.push('Form link for faculty: ' + form.getPublishedUrl());
  Logger.log(log.join('\n'));
  try { SpreadsheetApp.getUi().alert('Setup finished', log.join('\n\n'), SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return log.join('\n');
}

function showFormLink() {
  const id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
  const msg = id ? FormApp.openById(id).getPublishedUrl() : 'Run setup first.';
  SpreadsheetApp.getUi().alert('Faculty form link', msg, SpreadsheetApp.getUi().ButtonSet.OK);
}

function buildForm_() {
  const form = FormApp.create(CONFIG.FORM_TITLE);
  form.setDescription(
    'Use this form to add or update your course page on the TML course site:\n' + CONFIG.SITE_URL + '\n\n' +
    'Share what makes your course worth taking. Your page is updated after a quick check.\n' +
    'Fill in only what you want to show. You can submit again any time to update your page.\n\n' +
    'Photos and flyers: upload them to the shared Drive folder, in a folder named with your course code (e.g. MSTU 4133):\n' +
    'https://drive.google.com/drive/folders/' + CONFIG.PHOTOS_FOLDER_ID + '\n' +
    'Syllabi are linked automatically from the program syllabus folder.');
  form.setCollectEmail(false);
  form.setAllowResponseEdits(false);
  form.setLimitOneResponsePerUser(false);

  form.addListItem().setTitle('Your name').setRequired(true);
  form.addTextItem().setTitle('Course code').setHelpText('For example: MSTU 4133').setRequired(true)
    .setValidation(FormApp.createTextValidation().requireTextMatchesPattern('^\\s*[A-Za-z]{4}\\s*\\d{4}\\s*$')
      .setHelpText('Use the format MSTU 4133').build());
  form.addTextItem().setTitle('Course title (special topics only)')
    .setHelpText('Only for courses that share a code, such as MSTU 5199. For example: Embodied Learning & Technology');
  form.addTextItem().setTitle('Tagline').setHelpText('One sentence that tells students why to take this course (optional).');
  form.addSectionHeaderItem().setTitle('Course highlights').setHelpText('Up to five. A short title and one or two sentences each.');
  for (let i = 1; i <= 5; i++) {
    form.addTextItem().setTitle('Highlight ' + i + ' title');
    form.addParagraphTextItem().setTitle('Highlight ' + i + ' text');
  }
  form.addSectionHeaderItem().setTitle('Story from the classroom (optional)')
    .setHelpText('One or two sentences about a class activity or showcase. Keep semesters and dates out so the photos can be reused.');
  form.addTextItem().setTitle('Story title').setHelpText('For example: Final showcase');
  form.addParagraphTextItem().setTitle('Story text');
  return form;
}

function refreshNameChoices_(form) {
  const names = readTable_('Names').map(r => r['Full name']).filter(Boolean);
  const unique = Array.from(new Set(names)).sort();
  const item = form.getItems(FormApp.ItemType.LIST).find(i => i.getTitle() === 'Your name');
  if (item && unique.length) item.asListItem().setChoiceValues(unique);
}

/* ------------------------------------------------------------------ nightly sync */

function syncAll() {
  const parts = [];
  try { parts.push(syncSyllabi_()); } catch (e) { parts.push('Syllabi sync failed: ' + e.message); }
  try { parts.push(syncPhotos_()); } catch (e) { parts.push('Photos sync failed: ' + e.message); }
  try { parts.push(importFormResponses_()); } catch (e) { parts.push('Form import failed: ' + e.message); }
  try {
    const id = PropertiesService.getScriptProperties().getProperty('FORM_ID');
    if (id) refreshNameChoices_(FormApp.openById(id));
  } catch (e) { parts.push('Name list refresh failed: ' + e.message); }
  try { tidyCheckboxes_(); } catch (e) { parts.push('Checkbox tidy failed: ' + e.message); }
  CacheService.getScriptCache().remove('site-json');
  const msg = parts.join('\n');
  Logger.log(msg);
  return msg;
}

function onFormSubmitHandler() {
  importFormResponses_();
  CacheService.getScriptCache().remove('site-json');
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

/* Form responses -> Pages (unticked until approved) */
function importFormResponses_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const resp = ss.getSheetByName('Form responses') || ss.getSheets().find(sh => /^Form Responses/i.test(sh.getName()));
  if (!resp || resp.getLastRow() < 2) return 'Form: no submissions yet.';
  const values = resp.getDataRange().getValues();
  const head = values[0].map(String);
  const col = name => head.indexOf(name);
  const pages = sheet_('Pages');
  const tz = Session.getScriptTimeZone();
  const asStamp = v => (v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd HH:mm:ss') : String(v || ''));
  const already = new Set(readTable_('Pages').map(r => asStamp(r['Submitted'])).filter(Boolean));
  const add = [];
  values.slice(1).forEach(v => {
    const ts = v[col('Timestamp')];
    if (!ts) return;
    const stamp = Utilities.formatDate(new Date(ts), tz, 'yyyy-MM-dd HH:mm:ss');
    if (already.has(stamp)) return;
    const get = name => (col(name) >= 0 ? String(v[col(name)] || '').trim() : '');
    const row = {
      'Show': false,
      'Course code': get('Course code').toUpperCase().replace(/^([A-Z]{4})\s*(\d{4})$/, '$1 $2'),
      'Course title (special topics only)': get('Course title (special topics only)'),
      'Instructor': get('Your name'),
      'Tagline': get('Tagline'),
      'Story title': get('Story title'),
      'Story text': get('Story text'),
      'Cover photo link (optional)': '',
      'Submitted': stamp,
      'Note': 'New submission. Check it, then tick Show.',
    };
    for (let i = 1; i <= 5; i++) {
      row['Highlight ' + i + ' title'] = get('Highlight ' + i + ' title');
      row['Highlight ' + i + ' text'] = get('Highlight ' + i + ' text');
    }
    add.push(PAGES_HEADER.map(h => row[h] === undefined ? '' : row[h]));
  });
  if (add.length) {
    const start = lastDataRow_(pages, 2) + 1;
    pages.getRange(start, 2, add.length, PAGES_HEADER.length - 1).setNumberFormat('@');
    pages.getRange(start, 1, add.length, PAGES_HEADER.length).setValues(add);
    pages.getRange(start, 1, add.length, 1).insertCheckboxes();
  }
  return 'Form: ' + add.length + ' new submission(s).';
}

/* ------------------------------------------------------------------ web app for the site */

function doGet() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('site-json');
  if (cached) return json_(cached);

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
  const body = JSON.stringify({ updated: new Date().toISOString(), tabs: tabs });
  try { cache.put('site-json', body, 300); } catch (e) { /* too large to cache, fine */ }
  return json_(body);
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
