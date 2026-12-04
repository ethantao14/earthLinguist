// Run: node test/irb_text.test.js
// No framework on purpose. Reads index.html, the front end JS and the CSS as text and
// checks the IRB-approved Introduction and consent wording (forms approved 2026-11-09).
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const code = fs.readFileSync(path.join(root, 'js/linguisticsFrontEnd.js'), 'utf8');
const cssDir = path.join(root, 'css');
const css = fs.readdirSync(cssDir).filter(f => f.endsWith('.css'))
  .map(f => fs.readFileSync(path.join(cssDir, f), 'utf8')).join('\n');

const EMAIL = 'earthling0319@gmail.com';
const FORM_VERSION = 'irb-2026-11-09';

let failures = 0, passes = 0;
function check(name, ok, detail = '') {
  if (ok) { console.log(`pass  ${name}`); passes++; }
  else { console.log(`FAIL  ${name}${detail ? ': ' + detail : ''}`); failures++; }
}

// ---------- expected text, copied from the IRB-approved forms ----------
const INTRO_HEADING = 'Welcome to the EarthLinguist App!';
const INTRO_PARAGRAPHS = [
  'This app is part of a research project by the EarthLinguist Lab at Carnegie Mellon University.',
  "This project aims to collect samples from spoken human languages in a way that isolates core components of these languages and to make accessible a library of these sound clips for study and linguistics research. The target languages are all the languages spoken across the world (or as many as possible) and the data is to come from users of the app. We chose the name EarthLinguist to represent this aim. EarthLinguist is a word-blend, with 'Earthling' overlapping onto 'Linguist', to remind ourselves that we are co-inhabitants of a solitary planet with a common linguistic heritage. This common heritage makes each one of us on this Earth a linguist.",
  'Having signed up as a User of this app, you are free to go to the Listen tab to select a table and a language and then listen to the sound files. By comparing related sentences and their meanings, you can start to identify sounds, words, and word parts in the language and the underlying structures holding these elements in place. By visiting the transcription page, you can see each sentence as written in its original script. By selecting different languages for the same table, you can compare how different languages express similar ideas.',
  'If you are interested in recording samples from your own language, you can email the EarthLinguist Lab at earthling0319@gmail.com for more information.',
];
const OLD_INTRO_WORDING = ['sole property', 'Our goal is to build a library'];

// Paragraphs shared word for word by both forms.
const SHARED = {
  intro: 'This app for recording language data, EarthLinguist, is part of a research study conducted by The EarthLinguist Lab at Carnegie Mellon University. (PI is Tom Werner.)',
  purpose: 'Purpose The purpose of the research is to provide linguists, language scholars, and students, with accessible language tokens which they can interpret using methods of linguistic comparison.',
  risksHeading: 'Risks',
  benefitsHeading: 'Benefits',
  benefits: 'There may be no personal benefit from your participation in the study, beyond the satisfaction of curiosity about languages, but the knowledge received may be of value in preserving languages and making knowledge about languages more easily available to researchers, linguists, and language students. Knowledge of particular languages helps solve the puzzle of human language in general.',
  compHeading: 'Compensation & Costs',
  comp1: 'There is no compensation for participation in this study.',
  comp2: 'There will be no cost to you if you participate in this study.',
  confHeading: 'Confidentiality',
  conf2: 'Your data and consent form will be kept separate. Your consent form will be stored in a secure location on Carnegie Mellon property and will not be disclosed to third parties. By participating, you understand and agree that the data and information gathered during this study may be used by Carnegie Mellon and published and/or disclosed by Carnegie Mellon to others outside of Carnegie Mellon.  However, your name, contact information and other direct personal identifiers will not be mentioned in any such publication or dissemination of the research data and/or results by Carnegie Mellon. Note that per regulation all research data must be kept for a minimum of 3 years.',
  askHeading: 'Right to Ask Questions & Contact Information',
  irb: 'If you have questions pertaining to your rights as a research participant; or to report concerns to this study, you should contact the Office of Research integrity and Compliance at Carnegie Mellon University.  Email: irb-review@andrew.cmu.edu . Phone: 412-268-4721.',
  volHeading: 'Voluntary Participation',
  vol: 'Your participation in this research is voluntary.  You may discontinue participation at any time during the research activity, but as mentioned previously, should you do so, the sound files and transcriptions you have provided will not be returned or deleted.',
};

const CREATOR_PARAGRAPHS = [
  SHARED.intro,
  'If you participate in this app under the status of Creator, you will be able to create tables on the app for the collection of sentence descriptions in a target language of ordinary objects and arrangements of objects as shown in pictures.',
  SHARED.purpose,
  'Procedures',
  'The app contains tables with pictures in rows and checkmarks in columns. Recorders are asked to provide, for each column, a native-language description applying separately to the picture in each checkmarked row. Recording a chart and filling out the transcription should take no more than twenty to thirty minutes. You as Creator, will have access to the table creating portion of the app. The tables you create are subject to approval by the PI before they are posted on the app. If you wish to record descriptions on the tables you create, or any other table on the app, you will need to provide consent as Recorder at the bottom of this document.',
  'Participant Requirements',
  'Participation in this study is limited to individuals age 18 and older. Participants are asked to be native speakers of the language they record, but there is no language requirement for Creators creating tables.',
  SHARED.risksHeading,
  'The risks and discomfort associated with participation in this study are no greater than those ordinarily encountered in daily life or during other online activities.  It is possible that a Recorder may be puzzled by the arrangement of pictures and checkmarks, and this confusion can result in mild levels of discomfort. Creators may experience mild levels of confusion, given the particular logical structure of the tables.',
  SHARED.benefitsHeading,
  SHARED.benefits,
  SHARED.compHeading,
  SHARED.comp1,
  SHARED.comp2,
  'Future Use of Information  The tables you design may be posted on the app for Recorders to use in recording their own language. In some cases, the sound files collected with a table you have designed may be shared with linguists conducting research on this or related languages without EarthLinguist obtaining additional consent from you. No identifying information about the table creator will be posted on the app.',
  'In the event that you should withdraw participation in the app, the tables you have created remain the property of the app and will not be returned or deleted.',
  SHARED.confHeading,
  'By participating in this research, you understand and agree that Carnegie Mellon may be required to disclose your consent form, data and other personally identifiable information (name, email address) as required by law, regulation, subpoena or court order.  Otherwise, your confidentiality will be maintained in the following manner:',
  SHARED.conf2,
  SHARED.askHeading,
  'If you have any questions about this study, you should feel free to ask them by contacting the Principal Investigator now at Tom Werner, Department of Philosophy, 5000 Forbes Avenue, Pennsylvania, 15213, USA 412 953-5368, earthling0319@gmail.com.  If you have questions later, desire additional information, or wish to withdraw your participation please contact the Principal Investigator by mail, phone or e-mail in accordance with the contact information listed above.',
  SHARED.irb,
  SHARED.volHeading,
  SHARED.vol,
  'Here is the consent form for Creators of tables on the EarthLinguist app.',
];

const RECORDER_PARAGRAPHS = [
  SHARED.intro,
  'If you participate in this app under the status of Recorder, you will provide sentences from a language of which you are a native speaker and provide transcriptions of those sentences in the writing system of this language. The sentences will be descriptions of ordinary objects and arrangements of objects as shown in pictures.',
  SHARED.purpose,
  'Procedures',
  'The app contains tables with pictures in rows and checkmarks in columns. Recorders are asked to provide, for each column, a native-language description applying separately to the picture in each checkmarked row. Recording a chart and filling out the transcription should take no more than thirty to forty minutes.',
  'Participant Requirements',
  'Participation in this study is limited to individuals age 18 and older. Participants are asked to be native speakers of the language they provide.',
  SHARED.risksHeading,
  'The risks and discomfort associated with participation in this study are no greater than those ordinarily encountered in daily life or during other online activities.  It is possible that a Recorder may be puzzled by the arrangement of pictures and checkmarks, and this confusion can result in mild levels of discomfort.',
  SHARED.benefitsHeading,
  SHARED.benefits,
  SHARED.compHeading,
  SHARED.comp1,
  SHARED.comp2,
  'Future Use of Information  The descriptions you record may be posted on the app for interested parties to listen to and use to understand features of the language. In some cases, the sound files may be shared with linguists conducting research on this or related languages without EarthLinguist obtaining additional consent from you. The sound files and transcriptions would be posted with no identifying information about the speaker, except the name of the language and possibly the dialectical region of the speaker.',
  'In the event that you should withdraw participation in the app, the sound files and transcriptions remain the property of the app and will not be returned or deleted.',
  SHARED.confHeading,
  'By participating in this research, you understand and agree that Carnegie Mellon may be required to disclose your consent form, data and other personally identifiable information (email address) as required by law, regulation, subpoena or court order.  Otherwise, your confidentiality will be maintained in the following manner:',
  SHARED.conf2,
  SHARED.askHeading,
  // The one approved substitution: the source's "(email)" becomes the lab address.
  'If you have any questions about this study, you should feel free to ask them by contacting the Principal Investigator now at Tom Werner, Department of Philosophy, 5000 Forbes Avenue, Pennsylvania, 15213, USA 412 953-5368, earthling0319@gmail.com.  If you have questions later, desire additional information, or wish to withdraw your participation please contact the Principal Investigator by mail, phone or e-mail in accordance with the contact information listed above.',
  SHARED.irb,
  SHARED.volHeading,
  SHARED.vol,
];

const CREATOR_BOXES = [
  { key: 'age_18_or_older', label: 'I am age 18 or older.' },
  { key: 'read_and_understood', label: 'I have read and understand the information about creating tables above.' },
  { key: 'agrees_to_participate', label: 'I want to participate in this research and construct tables for the EarthLinguist app.' },
];
const RECORDING_BOXES = [
  { key: 'age_18_or_older', label: 'I am age 18 or older.' },
  { key: 'read_and_understood', label: 'I have read and understand the information above.' },
  { key: 'agrees_to_participate', label: 'I want to participate in this research and record native-language descriptions for the EarthLinguist app.' },
];

// ---------- helpers ----------
function decodeEntities(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: '-', hellip: '...' };
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return Object.prototype.hasOwnProperty.call(named, e.toLowerCase()) ? named[e.toLowerCase()] : m;
  });
}
// Same rules for expected and actual text: tags become spaces, entities decoded,
// curly quotes made straight, whitespace collapsed, no space before punctuation.
function normalize(s) {
  return decodeEntities(s.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]*>/g, ' '))
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').replace(/\(\s+/g, '(').trim();
}
// Inner HTML of the element with this id, matching nested tags of the same name.
function innerById(source, id) {
  const open = new RegExp(`<([a-zA-Z][\\w-]*)\\b[^>]*\\bid=["']${id}["'][^>]*>`).exec(source);
  if (!open) return null;
  const tag = open[1].toLowerCase();
  const tagRe = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = open.index + open[0].length;
  let depth = 1, m;
  while ((m = tagRe.exec(source))) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return source.slice(open.index + open[0].length, m.index);
  }
  return null;
}
function openingTagById(source, id) {
  const m = new RegExp(`<[a-zA-Z][\\w-]*\\b[^>]*\\bid=["']${id}["'][^>]*>`).exec(source);
  return m ? m[0] : '';
}
// Checks every paragraph is present and that they appear in source order.
function checkParagraphs(label, text, paragraphs) {
  let cursor = 0, inOrder = true;
  paragraphs.forEach((p, i) => {
    const want = normalize(p);
    const at = text.indexOf(want, cursor);
    const anywhere = at >= 0 ? at : text.indexOf(want);
    check(`${label}: paragraph ${i + 1} word for word ("${want.slice(0, 40)}...")`, anywhere >= 0);
    if (at >= 0) cursor = at + want.length; else if (anywhere >= 0) inOrder = false;
  });
  check(`${label}: paragraphs appear in the source order`, inOrder);
}
// Scrolls if the element's inline style, or a CSS rule naming its id or a class, sets both.
function scrolls(id) {
  const tag = openingTagById(html, id);
  const style = (/\bstyle=["']([^"']*)["']/.exec(tag) || [])[1] || '';
  const classMatch = /\bclass=["']([^"']*)["']/.exec(tag);
  const classes = classMatch ? classMatch[1].split(/\s+/).filter(Boolean) : [];
  let decls = style;
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while ((m = ruleRe.exec(cssNoComments))) {
    const selectors = m[1].split(',').map(s => s.trim());
    const hit = selectors.some(sel => new RegExp(`#${id}(?![\\w-])`).test(sel)
      || classes.some(c => new RegExp(`\\.${c}(?![\\w-])$`).test(sel)));
    if (hit) decls += ';' + m[2];
  }
  const overflow = /(?:^|;|\s)overflow(?:-y)?\s*:\s*auto\b/i.test(decls);
  const maxHeight = /(?:^|;|\s)max-height\s*:\s*[^;]*\d/i.test(decls);
  return { ok: !!tag && overflow && maxHeight, decls };
}
function arrayConstant(name) {
  const m = new RegExp(`const\\s+${name}\\s*=\\s*(\\[[\\s\\S]*?\\]);`).exec(code);
  if (!m) return null;
  try { return vm.runInNewContext(`(${m[1]})`); } catch (e) { return null; }
}
function stringConstant(name) {
  const m = new RegExp(`const\\s+${name}\\s*=\\s*(['"\`])([^'"\`]*)\\1\\s*;`).exec(code);
  return m ? m[2] : null;
}

// ---------- Introduction tab ----------
const tab1Html = innerById(html, 'tab1');
check('index.html has #tab1', tab1Html !== null);
const tab1 = tab1Html || '';
const tab1Text = normalize(tab1);
const heading = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(tab1);
check('tab1 heading is the new welcome line', !!heading && normalize(heading[1]) === INTRO_HEADING, heading ? normalize(heading[1]) : 'missing');
checkParagraphs('introduction', tab1Text, INTRO_PARAGRAPHS);
const pi = innerById(tab1, 'intro-pi');
check('tab1 has #intro-pi containing "PI: Tom Werner"', pi !== null && normalize(pi).includes('PI: Tom Werner'), pi === null ? 'missing' : normalize(pi));
check('#intro-pi is the last text in tab1', pi !== null && tab1Text.endsWith('PI: Tom Werner'), tab1Text.slice(-60));
check('tab1 links the lab email with mailto',
  new RegExp(`<a\\b[^>]*href=["']mailto:${EMAIL.replace('.', '\\.')}["'][^>]*>\\s*${EMAIL.replace('.', '\\.')}\\s*</a>`, 'i').test(tab1));
for (const old of OLD_INTRO_WORDING) check(`old wording "${old}" is gone from index.html`, !html.includes(old));

// ---------- consent forms ----------
const forms = [
  { label: 'creator form', id: 'creator-consent-text', paragraphs: CREATOR_PARAGRAPHS, title: 'Online Consent for Creators', boxes: CREATOR_BOXES },
  { label: 'recorder form', id: 'recording-consent-text', paragraphs: RECORDER_PARAGRAPHS, title: 'Consent for Recorders', boxes: RECORDING_BOXES },
];
for (const form of forms) {
  const inner = innerById(html, form.id);
  check(`index.html has #${form.id}`, inner !== null);
  const text = normalize(inner || '');
  checkParagraphs(form.label, text, form.paragraphs);
  check(`${form.label}: no "(email)" left`, !text.includes('(email)') && !(inner || '').includes('(email)'));
  check(`${form.label}: no placeholder left`, !(inner || '').includes('[PLACEHOLDER'));
  check(`${form.label}: title line is not inside the text`, !text.includes(form.title));
  check(`${form.label}: Yes/No question lines are not inside the text`, !/\bYes\s+No\b/.test(text), text.match(/.{0,60}\bYes\s+No\b/) || '');
  for (const box of form.boxes) {
    check(`${form.label}: question "${box.label.slice(0, 30)}..." is not inside the text`, !text.includes(normalize(box.label)));
  }
  const scroll = scrolls(form.id);
  check(`${form.label}: #${form.id} scrolls (overflow-y auto and a max-height)`, scroll.ok, scroll.decls || 'no styles found');
}
check('no "(email)" anywhere in index.html', !html.includes('(email)'));
check('no "[PLACEHOLDER" anywhere in index.html', !html.includes('[PLACEHOLDER'));

// ---------- JS constants ----------
check('creator form version is irb-2026-11-09', stringConstant('CREATOR_CONSENT_FORM_VERSION') === FORM_VERSION, String(stringConstant('CREATOR_CONSENT_FORM_VERSION')));
check('recording form version is irb-2026-11-09', stringConstant('RECORDING_CONSENT_FORM_VERSION') === FORM_VERSION, String(stringConstant('RECORDING_CONSENT_FORM_VERSION')));
for (const [name, expected] of [['CREATOR_CONSENT_BOXES', CREATOR_BOXES], ['RECORDING_CONSENT_BOXES', RECORDING_BOXES]]) {
  const boxes = arrayConstant(name);
  const shape = Array.isArray(boxes) ? boxes.map(b => ({ key: b.key, label: b.label })) : null;
  check(`${name} has exactly the three IRB boxes in order`, JSON.stringify(shape) === JSON.stringify(expected), JSON.stringify(shape));
}
check('no "[PLACEHOLDER" anywhere in the front end JS', !code.includes('[PLACEHOLDER'));

console.log(failures ? `\n${passes} passed, ${failures} check(s) failed` : `\n${passes} passed, all checks passed`);
process.exit(failures ? 1 : 0);
