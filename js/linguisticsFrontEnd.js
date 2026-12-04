/*
================================================================================
FUNCTION DICTIONARY
================================================================================

checkLoginStatus(): Promise<void>
- WHAT: Verifies if a Supabase session exists, stores user id, fetches profile,
        hides auth UI, shows app UI, wires up tab buttons, loads examples and
        tables, and sets welcome message.
- WHERE CALLED: After login success, and on DOMContentLoaded (if not DEMO_MODE).
- PARAMS: None.
- RETURNS: Promise<void>.

bootDemo(): void
- WHAT: Enters demo mode: hides auth UI, shows app UI with anonymous greeting,
        hides logout, wires tab buttons, fetches tables, starts wizard.
- WHERE CALLED: On DOMContentLoaded (if DEMO_MODE true).
- PARAMS: None.
- RETURNS: void.

fetchAndRenderTable(): Promise<void>
- WHAT: Builds Tab 2 Subtab B/C table with image grid and audio play headers.
        Queries audio_clips, images, and image_audio_map, then renders table.
- WHERE CALLED: On label/language filter input change; in examples row click.
- PARAMS: None (reads filter inputs directly).
- RETURNS: Promise<void>.

fetchAndRenderExamplesTable(): Promise<void>
- WHAT: Builds the list of example rows (label, language, recording session). Each row click
        sets filters and triggers fetchAndRenderTable().
- WHERE CALLED: In checkLoginStatus() during app init.
- PARAMS: None.
- RETURNS: Promise<void>.

renderSubtab3Table(clips: Array): void
- WHAT: Builds transcription table in Tab 2 Subtab C: audio play buttons + static
        transcriptions from database.
- WHERE CALLED: Inside fetchAndRenderTable().
- PARAMS: clips – array of audio clip objects with path/transcription.
- RETURNS: void.

fetchAndRenderTableD(): Promise<void>
- WHAT: Builds Tab 3 Step 2 table: creates record buttons for each audio clip,
        allows microphone recording, stores blobs in pendingRecordings, shows
        previews, renders image/checkmark rows, and also calls
        renderRecordTranscriptionsTable(clips) at top (placeholder).
- WHERE CALLED: On label/language filter input change; in examples row click;
        inside showStep(2).
- PARAMS: None (reads filter inputs directly).
- RETURNS: Promise<void>.

fetchAndRenderExamplesTableD(): Promise<void>
- WHAT: Builds example selection table for Tab 3 Step 2. Clicking row sets
        currentLanguage/currentLabel and triggers fetchAndRenderTableD().
- WHERE CALLED: Inside showStep(2).
- PARAMS: None.
- RETURNS: Promise<void>.

refreshStep3FromSession(): Promise<void>
- WHAT: Reloads audio clips for the active currentSessionId, sorts them,
        rebuilds Step 3 transcription table via renderRecordTranscriptionsTable().
- WHERE CALLED: After submission (to sync session data).
- PARAMS: None (uses global currentSessionId).
- RETURNS: Promise<void>.

renderRecordTranscriptionsTable(clips: Array): void
- WHAT: Builds Step 3 table where user transcribes their recorded clips.
        Each row: play button + input field, with values cached in
        pendingTranscriptions.
- WHERE CALLED: refreshStep3FromSession(); fetchAndRenderTableD(); showStep(3).
- PARAMS: clips – array of clip objects with id, path, position, transcription.
- RETURNS: void.

openTab(tabId: string, clickedButton: HTMLElement): void
- WHAT: Generic function to switch main tabs (Tab1/2/3).
- WHERE CALLED: Wired in checkLoginStatus() and bootDemo().
- PARAMS: tabId – id of tab content div; clickedButton – tab button element.
- RETURNS: void.

openNestedTab(subTabId: string, clickedButton: HTMLElement, parentTabId: string): void
- WHAT: Switches nested tabs within a parent tab.
- WHERE CALLED: Wired in checkLoginStatus() and bootDemo().
- PARAMS: subTabId – nested content id; clickedButton – button element;
          parentTabId – parent tab’s id.
- RETURNS: void.

showStep(step: number): void
- WHAT: Controls 3-step wizard (Tab 3). Updates active step, progress bar,
        footer button visibility, and triggers data fetch/render for step 2/3.
- WHERE CALLED: At login (step 1), in bootDemo(), and via prev/next buttons.
- PARAMS: step – integer (1–3).
- RETURNS: void.
*/



//Objects/Variables

//Cache of audio clips. Clip ID distinguishes audio, blob is the audio clip, and position is its position in the table. Used in step 2 of tab 3 for submission.
//{ [clipId]: { blob: Blob, position: number } }
let pendingRecordings   = {};

//Cache of transcriptions. Used in step 3 of tab 3 for submission.
//{ [clipId]: string }
let pendingTranscriptions = {};

//Variables
let currentUserId      = null; //String: user's Supabase Auth ID. Used in checkLoginStatus().
let currentLabel       = null; //String: the currently selected examples in tab 3. Used for submission.
let currentLanguage    = null; //String: the language being used to filter in step 2 of tab 3. Should be removed when filtering method improves.
let currentSessionId   = null; //String: the ID of the current submission session the user is doing in tab 3. Used in refreshStep3FromSession().
let currentListenSessionId = null; // recording_session.id for Listen playback (or null → pick default)
let currentFirstName = null;
let currentRole = 'viewer';
let currentApprovalExampleId = null;
let currentListenExampleId = null;
let currentRecordExampleId = null;
let currentRecordingApprovalExampleId = null;
let currentRecordingApprovalSessionId = null;
let currentRecordingApprovalSessions = [];
let currentClassViewableExampleId = null;
let currentClassViewableExamples = [];
let approvalMode = 'approve'; // 'approve' | 'unapprove'
const ALL_TABS = ['tab1', 'tab2', 'tab3', 'tab4', 'tab5', 'tab6', 'tab7', 'tab8', 'tab9'];



//Initialize Supabase client
const { createClient } = supabase; //Destructuring supabase object
const SUPABASE_URL    = 'https://wqmcsvamrfaxcbcvbyxv.supabase.co'; //Project's supabase instance
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndxbWNzdmFtcmZheGNiY3ZieXh2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDY4MTExMDAsImV4cCI6MjA2MjM4NzEwMH0.mQNXXwbn9baTQBQBn84f7ytvD2aYjk6bdnJTdc0wHrY';
const supabaseClient  = createClient(SUPABASE_URL, SUPABASE_ANON_KEY); //Created supabase Client using previous 3 const's

// Rows get their id here rather than from the database. Asking the database to
// return a freshly inserted row requires that row to pass the read policy, and
// a recording waiting for approval deliberately does not. Generating the id up
// front avoids needing to read it back at all.
function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

//Demo version for recruiters
//Uses either ?demo=1 or #demo in the URL
const sp = new URLSearchParams(location.search);
const DEMO_MODE = sp.has('demo') || location.hash.toLowerCase().includes('demo');
//Temporarily close submissions on public app
const SUBMISSIONS_CLOSED = false;
const DEFAULT_SIGNUP_ROLE = 'viewer';
const inviteRole = (sp.get('invite_role') || '').toLowerCase();
const signupRole = inviteRole === 'student' ? 'student' : DEFAULT_SIGNUP_ROLE;
const isStudentInvite = signupRole === 'student';
const signupVariantTitle = document.getElementById('signup-variant-title');
if (signupVariantTitle) {
  signupVariantTitle.style.display = isStudentInvite ? 'block' : 'none';
}


//Toggle between login and signup: change active button and which page is visible
document.getElementById('login-page-btn').addEventListener('click', () => {
  document.getElementById('login-page').style.display = 'block';
  document.getElementById('signup-page').style.display = 'none';
  document.getElementById('login-page-btn').classList.add('active');
  document.getElementById('signup-page-btn').classList.remove('active');
});

document.getElementById('signup-page-btn').addEventListener('click', () => {
  document.getElementById('signup-page').style.display = 'block';
  document.getElementById('login-page').style.display = 'none';
  document.getElementById('signup-page-btn').classList.add('active');
  document.getElementById('login-page-btn').classList.remove('active');
});

function wirePasswordToggle(toggleBtn, inputEl) {
  if (!toggleBtn || !inputEl) return;
  toggleBtn.addEventListener('click', () => {
    const show = inputEl.type === 'password';
    inputEl.type = show ? 'text' : 'password';
    toggleBtn.textContent = show ? 'Hide' : 'Show';
    toggleBtn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    toggleBtn.setAttribute('aria-pressed', show ? 'true' : 'false');
  });
}

wirePasswordToggle(
  document.getElementById('login-password-toggle'),
  document.getElementById('password')
);
wirePasswordToggle(
  document.getElementById('signup-password-toggle'),
  document.getElementById('password-signup')
);

//Sign-up
document.getElementById('signup-btn').addEventListener('click', async () => {
  const email = document.getElementById('email-signup').value.trim();         //user email
  const password = document.getElementById('password-signup').value;          //user password
  const firstName = document.getElementById('first-name').value.trim();       //user fname
  const lastName = document.getElementById('last-name').value.trim();         //user lname
  const username  = document.getElementById('username-signup').value.trim();  //user username

  const msg = document.getElementById('auth-message-signup');                 //feedback message seen by users

  //Making sure user enters username, gives error message and ends function if doesn't
  if (!username) {
    msg.textContent = 'Please choose a username.';
    return;
  }

  //Calls a supabase method to sign up using email and password, then uses object destructuring to get the important data (signUpData) and errors (signUpError)
  const { data: signUpData, error: signUpError } = await supabaseClient.auth.signUp({ email, password });

  //If there was an error for the supabase sign up call, then the error message is shown, and the function stops
  if (signUpError) {
    document.getElementById('auth-message-signup').textContent = signUpError.message;
    return;
  }

  //Using optional chaining to access user ID from previous supabase call
  const userId = signUpData.user?.id;

  //if the user ID exists, then tries to insert id, fname, lname, username, and email into profiles table in database using supabase's fluent API, then destructures object...
  //... returned by supabase insertion to access potential errors (profileErr)
  if (userId) {
    const { error: profileErr } = await supabaseClient
    .from('profiles')
    .insert([{
      id: userId,
      first_name: firstName,
      last_name: lastName,
      username: username,
      email: email,
      status: signupRole
    }]);

    //if there is an error, an error is thrown to the console. If it was because the username is taken, the UI indicates so. 
    // If not, then the user is given a general failure message. The function then ends.
    if (profileErr) {
      console.error('Failed to insert profile:', profileErr);

      if (String(profileErr.message).toLowerCase().includes('duplicate')) {   //this line accesses the error message from profileErr (initialized earlier), manipulates it, then checks for the word duplicate anywhere inside the error
        msg.textContent = 'That username is already taken. Please pick another.'; //duplicate error message
      }

      else {
        msg.textContent = 'Signed up, but failed to save profile info.'; //non-duplicate error message
      }

      return;
    }
  }

  //if there was no error, the user is notified, and the login page is loaded
  document.getElementById('auth-message-signup').textContent = 'Sign-up successful! Please log in.';
  document.getElementById('login-page-btn').click();
});

// Log-in (username OR email)
document.getElementById('login-btn').addEventListener('click', async () => {

  //getting email/username and password entered by user
  const identifier = document.getElementById('identifier').value.trim();   //email or username
  const password   = document.getElementById('password').value;            //password
  const msg        = document.getElementById('auth-message');              //feedback

  let emailToUse = identifier;

  // If the user entered a username, looks into profile table in database to determine email corresponding to that username
  if (!identifier.includes('@')) {
    // Uses an RPC rather than reading the profiles table: signed-out visitors
    // have no read access to profiles, so this returns one email and nothing else.
    const { data: emailForUsername, error: profErr } = await supabaseClient
      .rpc('email_for_username', { u: identifier });

    //Error query failed or could not find username, show user a message and end function
    if (profErr || !emailForUsername) {
      msg.textContent = 'Invalid login credentials.';
      return;
    }

    //converts the username to email for log-in
    emailToUse = emailForUsername;
  }
  
  //tries to use supabase sign in using email and password and uses object destructuring to get error
  const { error } = await supabaseClient.auth.signInWithPassword({
    email: emailToUse,
    password
  });

  //if there is an error, throws generic error and shows an error message to user
  if (error) {
    console.error('Login failed:', error);
    msg.textContent = 'Invalid login credentials.';
    return;
  }

  //clear out error message since no errors
  msg.textContent = '';

  //if successfully logged in, shifts from sign up/login UI to actual app
  await checkLoginStatus();

  //reset sign-up fields
  document.getElementById('first-name').value = '';
  document.getElementById('last-name').value = '';
  document.getElementById('email-signup').value = '';
  document.getElementById('password-signup').value = '';
  document.getElementById('auth-message-signup').textContent = '';
  document.getElementById('username-signup').value = '';
});

// When pressing Enter in either login input, click "Log In"
['identifier', 'password'].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('login-btn').click();
    }
  });
});

// When pressing Enter in any sign-up input, click "Sign Up"
['first-name', 'last-name', 'username-signup', 'email-signup', 'password-signup'].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('signup-btn').click();
    }
  });
});

//If logout button clicked, supabase logs out user
document.getElementById('logout-btn').addEventListener('click', async () => {
  await supabaseClient.auth.signOut();
  //reset page
  location.reload();
});

//shifts from login/signup UI to actual app if a successful login occurs
async function checkLoginStatus() {
  //safeguard in case called in demo
  if (DEMO_MODE) return;

  //gets the data from the object that getSession() returns through object destructuring. If the session in the data is null, the user is not logged in
  const { data: sessionData } = await supabaseClient.auth.getSession();
  const session = sessionData?.session;
  if (!session) return;

  //stores user ID in local and global variable for later use
  const userId = session.user.id;
  currentUserId = userId;

  //gets fname and lname from the given user's profile as a single object
  const { data: profileData } = await supabaseClient
    .from('profiles')
    .select('first_name, last_name, status')
    .eq('id', userId)
    .single();

  currentFirstName = profileData?.first_name || null;
  currentRole = profileData?.status || 'viewer';

  //checks if there is an element in auth-wrapper (safety check). If there is, they are made not visible.
  const authWrapper = document.querySelector('.auth-wrapper');
  if (authWrapper) authWrapper.style.display = 'none';

  //app is now visible
  document.getElementById('app-section').style.display = 'block';

  //starts the wizard process on tab 3 on step 1
  showStep(1);


  //when a tab button is clicked, the openTab function is called to switch tabs accordingly
  document.getElementById("tab1-btn").addEventListener("click", function() {
    openTab("tab1", this);
  });
  document.getElementById("tab2-btn").addEventListener("click", function() {
    openTab("tab2", this);
  });
  document.getElementById("tab3-btn").addEventListener("click", function() {
    openTab("tab3", this);
    openRecordTab();
  });
  document.getElementById("subtabB-btn").addEventListener("click", function() {
    openNestedTab("subtabB", this, "tab2");
  });
  document.getElementById("subtabC-btn").addEventListener("click", function() {
    openNestedTab("subtabC", this, "tab2");
  });
  document.getElementById("tab4-btn").addEventListener("click", function() {
    openTab("tab4", this);
    openCreateExampleTab();
    a_wireWizardOnce();
  });
  document.getElementById("tab5-btn").addEventListener("click", function() {
    openTab("tab5", this);
    renderApprovalModeUI();
  });
  document.getElementById("tab6-btn").addEventListener("click", function() {
    openTab("tab6", this);
    fetchAndRenderRecordingApprovalExamplesTable();
  });
  document.getElementById("tab7-btn").addEventListener("click", function() {
    openTab("tab7", this);
    fetchAndRenderClassViewableExamplesTable();
  });
  document.getElementById("tab8-btn").addEventListener("click", function() {
    openTab("tab8", this);
    wireCategoriesOnce();
    fetchAndRenderCategories();
  });
  document.getElementById("tab9-btn").addEventListener("click", function() {
    openTab("tab9", this);
    fetchAndRenderTagExamples();
  });

  //Updating UI with name. If profile data exists, it sets the welcome message text to include first and last name. If not, the email is used instead (ternary operator)
  const nameSpan = document.getElementById('welcome-name');
  if (nameSpan) {
    nameSpan.textContent = profileData
      ? `${profileData.first_name} ${profileData.last_name}`
      : session.user.email;
  }

  //Fetch tables for tab 2 subtab 2. The transcriptions table for tab 2 subtab 3 is also constructed via a function call inside of fetchAndRenderTable()
  fetchAndRenderTable();
  fetchAndRenderExamplesTable();

  //Render Create Examples tab's wizard
  a_wireWizardOnce();

  applyRoleVisibility();
}

function bootDemo() {
  //checks if there is an element in auth-wrapper (safety check). If there is, they are made not visible.
  const authWrapper = document.querySelector('.auth-wrapper');
  if (authWrapper) authWrapper.style.display = 'none';

  //checks if there is an element in app-section (safety check). If there is, they are made visible.
  const app = document.getElementById('app-section');
  if (app) app.style.display = 'block';

  //Changes greeting to anonymous
  const nameSpan = document.getElementById('welcome-name');
  if (nameSpan) nameSpan.textContent = 'Anonymous';

  //Removes log out button for demo
  const logoutBtn = document.getElementById('logout-btn');
  if (logoutBtn) logoutBtn.style.display = 'none';

  //when a tab button is clicked, the openTab function is called to switch tabs accordingly
  document.getElementById("tab1-btn").addEventListener("click", function() { openTab("tab1", this); });
  document.getElementById("tab2-btn").addEventListener("click", function() { openTab("tab2", this); });
  document.getElementById("tab3-btn").addEventListener("click", function() { openTab("tab3", this); openRecordTab(); });
  document.getElementById("subtabB-btn").addEventListener("click", function() { openNestedTab("subtabB", this, "tab2"); });
  document.getElementById("subtabC-btn").addEventListener("click", function() { openNestedTab("subtabC", this, "tab2"); });
  document.getElementById("tab4-btn").addEventListener("click", function() { openTab("tab4", this); openCreateExampleTab(); a_wireWizardOnce();});
  document.getElementById("tab5-btn").addEventListener("click", function() { openTab("tab5", this); renderApprovalModeUI();});
  document.getElementById("tab6-btn").addEventListener("click", function() { openTab("tab6", this); fetchAndRenderRecordingApprovalExamplesTable();});
  document.getElementById("tab7-btn").addEventListener("click", function() { openTab("tab7", this); fetchAndRenderClassViewableExamplesTable();});
  document.getElementById("tab8-btn").addEventListener("click", function() { openTab("tab8", this); wireCategoriesOnce(); fetchAndRenderCategories();});
  document.getElementById("tab9-btn").addEventListener("click", function() { openTab("tab9", this); fetchAndRenderTagExamples();});

  //Fetch tables for tab 2 subtab 2. The transcriptions table for tab 2 subtab 3 is also constructed via a function call inside of fetchAndRenderTable()
  fetchAndRenderTable();
  fetchAndRenderExamplesTable();

  // Demo shows every tab; real "creator" accounts no longer see approval/class-viewable tabs.
  currentRole = 'admin';
  applyRoleVisibility();

  //starts the wizard process on tab 3 on step 1
  showStep(1);
}

//skips authentication if using demo. Also checks if should log in a prior session the user logged in to
document.addEventListener('DOMContentLoaded', () => {
  if (DEMO_MODE) {
    bootDemo();
  } else {
    checkLoginStatus();
  }
});

//refetching the top table displaying the selected example everytime the filters are changed for tab 2 subtab 2
const langInput = document.getElementById('language-search-input');
const labelInput = document.getElementById('label-search-input');
labelInput.addEventListener('input', () => {
  currentListenExampleId = null;
  currentListenSessionId = null;
  fetchAndRenderTable();
});
langInput.addEventListener('input', () => {
  currentListenSessionId = null;
  fetchAndRenderTable();
});

//refetching the top table displaying the selected example everytime the filters are changed for tab 3 step 2
const langInputD  = document.getElementById('language-search-input-d');
const labelInputD = document.getElementById('label-search-input-d');
labelInputD.addEventListener('input', () => {
  currentRecordExampleId = null;
  fetchAndRenderTableD();
});
langInputD.addEventListener('input',  fetchAndRenderTableD);

function listenSessionLabel(user, createdAt, sessionId) {
  const u = (user || '').trim() || sessionId.slice(0, 8);
  const d = createdAt ? new Date(createdAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : '';
  return d ? `${u} — ${d}` : u;
}

/** Newest verified recording_session (full set) for example + language, or null. */
async function pickDefaultListenSessionId(exampleId, languageFilter, width) {
  const need = width && width > 0 ? width : null;
  if (!need || !languageFilter) return null;
  const { data: rows, error } = await supabaseClient
    .from('audio')
    .select(`
      position,
      recording_session:recording_session!inner(id, created_at, example_id, language, verification_status, irb_hold)
    `)
    .eq('recording_session.example_id', exampleId)
    .eq('recording_session.language', languageFilter)
    .eq('recording_session.verification_status', true)
    .eq('recording_session.irb_hold', false);
  if (error || !rows?.length) return null;
  const bySession = new Map();
  for (const row of rows) {
    const s = row.recording_session;
    if (!s?.id) continue;
    let entry = bySession.get(s.id);
    if (!entry) {
      entry = { createdAt: s.created_at, posSet: new Set() };
      bySession.set(s.id, entry);
    }
    if (row.position != null) entry.posSet.add(row.position);
  }
  const full = [];
  for (const [id, { createdAt, posSet }] of bySession) {
    let ok = true;
    for (let i = 1; i <= need; i++) {
      if (!posSet.has(i)) { ok = false; break; }
    }
    if (ok) full.push({ id, createdAt });
  }
  full.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return full[0]?.id || null;
}

// Build the "Listen" table for a single example (images + audio columns + checkmarks)
async function fetchAndRenderTable() {
  // Read filters from the inputs
  const labelFilter    = labelInput.value.trim();
  const languageFilter = langInput.value.trim(); // filter via recording_session.language
  const wrap = document.getElementById('listen-table-wrap');


  // If no example title, clear the table and stop
  if (!labelFilter) {
    wrap.classList.add('hidden');
    document.querySelector('#image-table thead tr').innerHTML = '';
    document.querySelector('#image-table tbody').innerHTML = '';
    document.getElementById('subtabC').innerHTML = '';
    return;
  }

  let exampleId = currentListenExampleId;

  // Fallback when an ID is not currently selected (e.g. user manually typed label):
  // choose the latest matching title instead of requiring exactly one row.
  if (!exampleId) {
    let exLookup = supabaseClient
      .from('example')
      .select('id')
      .eq('title', labelFilter)
      .eq('verification_status', true)
      .eq('irb_hold', false)
      .order('created_at', { ascending: false })
      .limit(1);

    if (currentRole === 'student') {
      exLookup = exLookup.eq('class_viewable', true);
    }

    const { data: exRows, error: exErr } = await exLookup;
    if (exErr) { console.error('Error loading example:', exErr); return; }
    exampleId = exRows?.[0]?.id || null;
  }

  if (!exampleId) {
    document.querySelector('#image-table thead tr').innerHTML = '<th>Image</th>';
    document.querySelector('#image-table tbody').innerHTML = '';
    document.getElementById('subtabC').innerHTML = '';
    return;
  }

  const { data: exGate, error: exGateErr } = await supabaseClient
    .from('example')
    .select('verification_status, width, irb_hold')
    .eq('id', exampleId)
    .single();
  if (exGateErr) { console.error('Error loading example:', exGateErr); return; }
  if (!exGate?.verification_status || exGate?.irb_hold) {
    wrap.classList.add('hidden');
    document.querySelector('#image-table thead tr').innerHTML = '';
    document.querySelector('#image-table tbody').innerHTML = '';
    document.getElementById('subtabC').innerHTML = '';
    return;
  }

  let clips = [];
  if (languageFilter) {
    let effectiveSessionId = currentListenSessionId;
    if (!effectiveSessionId) {
      effectiveSessionId = await pickDefaultListenSessionId(exampleId, languageFilter, exGate.width);
    }
    if (effectiveSessionId) {
      let q = supabaseClient
        .from('audio')
        .select(`
          id, audio_path, transcription, position,
          recording_session:recording_session!inner(example_id, language, "user", verification_status, irb_hold)
        `)
        .eq('recording_session.example_id', exampleId)
        .eq('recording_session.language', languageFilter)
        .eq('recording_session.verification_status', true)
        .eq('recording_session.irb_hold', false)
        .eq('recording_session_id', effectiveSessionId)
        .order('position', { ascending: true });
      const { data, error: clipsError } = await q;
      if (clipsError) { console.error('Error loading audio:', clipsError); return; }
      clips = data || [];
    }
  }

  // Keep Subtab C in sync: it expects `path`, so map audio_path -> path
  renderSubtab3Table((clips || []).map(c => ({ ...c, path: c.audio_path })));

  // Header: first "Image" col, then one Play button per audio column
  wrap.classList.remove('hidden');
  const theadRow = document.querySelector('#image-table thead tr');
  theadRow.innerHTML = '';
  theadRow.insertAdjacentHTML('beforeend', '<th>Image</th>');

  (clips || []).forEach(clip => {
    const th  = document.createElement('th');
    const btn = document.createElement('button');
    btn.textContent = 'Play';
    btn.classList.add('custom-button');
    btn.addEventListener('click', () => new Audio(clip.audio_path).play());
    th.appendChild(btn);
    theadRow.appendChild(th);
  });

  // Rows: images for this example (ordered by position)
  const { data: images, error: imgError } = await supabaseClient
    .from('image')
    .select('id, image_path, position')
    .eq('example_id', exampleId)
    .order('position', { ascending: true });
  if (imgError) { console.error('Error loading images:', imgError); return; }

  // Checkmarks addressed by (row_index, column_index) for this example
  const { data: checks, error: ckErr } = await supabaseClient
    .from('checkmarks')
    .select('row_index, column_index')
    .eq('example_id', exampleId);
  if (ckErr) { console.error('Error loading checkmarks:', ckErr); }

  // Build body
  const tbody = document.querySelector('#image-table tbody');
  tbody.innerHTML = '';

  (images || []).forEach(img => {
    const tr = document.createElement('tr');

    // Left image cell
    const tdImg = document.createElement('td');
    const el = document.createElement('img');
    el.src = img.image_path;
    el.alt = labelFilter || '';
    el.style.width = '100px';
    el.style.height = 'auto';
    tdImg.appendChild(el);
    tr.appendChild(tdImg);

    // One cell per audio column; add ✔ if checkmarks say so
    (clips || []).forEach((_, clipIndex) => {
      const td = document.createElement('td');
      const columnNumber = clipIndex + 1;

      const hasMark = (checks || []).some(c =>
        c.row_index === img.position && c.column_index === columnNumber
      );
      if (hasMark) {
        const mark = document.createElement('img');
        mark.src = 'images/checkmark.png';
        mark.alt = '✔';
        mark.style.width = '20px';
        mark.style.height = '20px';
        td.appendChild(mark);
      }
      tr.appendChild(td);
    });

    tbody.appendChild(tr);
  });
}

// Build the examples list: Title | Languages(dropdown) | Session(dropdown)
// - Only verified examples; only VERIFIED recording_session rows are considered
// - Languages dropdown lists languages with at least one session that has a FULL set (positions 1..width)
// - Session dropdown lists recording_session rows (same user may appear multiple times) with a full set
// - Clicking a row or changing a dropdown sets filters + currentListenSessionId, then loads the main table
async function fetchAndRenderExamplesTable() {
  // 1) Fetch examples (need width to know how many positions a "full set" means)
  let exQuery = supabaseClient
  .from('example')
  .select('id, title, width, created_at')
  .eq('verification_status', true)
  .eq('irb_hold', false)
  .order('created_at', { ascending: false });

  if (currentRole === 'student') {
    exQuery = exQuery.eq('class_viewable', true);
  }

  const { data: examples, error } = await exQuery;

  if (error) { console.error('Error fetching examples:', error); return; }

  const ids = (examples || []).map(e => e.id);
  const categoriesLoad = loadExampleCategories(ids); // runs alongside the audio fetch below

  // 2) Fetch VERIFIED audio joined to recording_session → per-session position sets (no user-level merge)
  // Build nested map: example_id -> Map(language -> Map(session_id -> { user, createdAt, posSet }))
  const byExLangSession = new Map();

  if (ids.length) {
    const { data: auds, error: audErr } = await supabaseClient
      .from('audio')
      .select(`
        position,
        recording_session:recording_session!inner(id, example_id, language, "user", verification_status, irb_hold, created_at)
      `)
      .in('recording_session.example_id', ids)
      .eq('recording_session.verification_status', true) // ONLY verified sessions
      .eq('recording_session.irb_hold', false);          // never held sessions

    if (audErr) {
      console.error('Error fetching audio/recording_session:', audErr);
    } else {
      for (const row of (auds || [])) {
        const sess = row.recording_session;
        const exId = sess?.example_id;
        const lang = sess?.language;
        const sid  = sess?.id;
        const pos  = row.position;
        if (!exId || !lang || !sid) continue;

        let langMap = byExLangSession.get(exId);
        if (!langMap) { langMap = new Map(); byExLangSession.set(exId, langMap); }

        let sessMap = langMap.get(lang);
        if (!sessMap) { sessMap = new Map(); langMap.set(lang, sessMap); }

        let entry = sessMap.get(sid);
        if (!entry) {
          entry = { user: sess.user, createdAt: sess.created_at, posSet: new Set() };
          sessMap.set(sid, entry);
        }

        if (pos != null) entry.posSet.add(pos);
      }
    }
  }

  // Helper: does a Set contain positions 1..need ?
  const hasFullSet = (posSet, need) => {
    if (!need || need <= 0) return false;
    for (let i = 1; i <= need; i++) if (!posSet.has(i)) return false;
    return true;
  };

  // Languages with at least one recording session having a full set
  function fullLanguagesForExample(ex) {
    const need = ex.width && ex.width > 0 ? ex.width : null;
    const langMap = byExLangSession.get(ex.id) || new Map();
    const out = [];
    for (const [lang, sessMap] of langMap.entries()) {
      const ok = Array.from(sessMap.values()).some(entry => hasFullSet(entry.posSet, need));
      if (ok) out.push(lang);
    }
    return out.sort();
  }

  // Recording sessions with a full set for given example+language (newest first)
  function fullSessionsForExampleLang(ex, lang) {
    const need = ex.width && ex.width > 0 ? ex.width : null;
    const langMap = byExLangSession.get(ex.id) || new Map();
    const sessMap = langMap.get(lang) || new Map();
    const out = [];
    for (const [sessionId, entry] of sessMap.entries()) {
      if (hasFullSet(entry.posSet, need)) {
        out.push({ id: sessionId, user: entry.user, createdAt: entry.createdAt });
      }
    }
    out.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return out;
  }

  const { categories, tagsByExample } = await categoriesLoad;

  // 3) Render (Title | Languages | Session)
  const thead = document.querySelector('#examples-table thead tr');
  if (thead) thead.innerHTML = '<th>Title</th><th>Languages</th><th>Session</th>';

  const tbody = document.querySelector('#examples-table tbody');
  tbody.innerHTML = '';
  const filterRows = [];

  (examples || []).forEach(ex => {
    // Skip examples with no verified audio at all
    const langMap = byExLangSession.get(ex.id);
    if (!langMap || !langMap.size) return;

    const langsFull = fullLanguagesForExample(ex);
    const tr = document.createElement('tr');

    // Title
    const tdTitle = document.createElement('td');
    tdTitle.textContent = ex.title || '';
    const tagIds = tagsByExample.get(ex.id) || new Set();
    renderCategoryLabels(tdTitle, categories, tagIds);
    filterRows.push({ tr, tagIds });
    tr.appendChild(tdTitle);

    // Languages dropdown (only languages with a full set)
    const tdLangs = document.createElement('td');
    const selLang = document.createElement('select');
    selLang.style.minWidth = '160px';
    if (langsFull.length) {
      langsFull.forEach(l => {
        const opt = document.createElement('option');
        opt.value = opt.textContent = l;
        selLang.appendChild(opt);
      });
    } else {
      const opt = document.createElement('option');
      opt.textContent = 'No complete set';
      opt.value = '';
      selLang.appendChild(opt);
      selLang.disabled = true;
    }
    tdLangs.appendChild(selLang);
    tr.appendChild(tdLangs);

    // Session dropdown (one option per recording_session with a full set)
    const tdSessions = document.createElement('td');
    const selSession = document.createElement('select');
    selSession.style.minWidth = '280px';

    const refreshSessions = () => {
      selSession.innerHTML = '';
      if (selLang.disabled) {
        const opt = document.createElement('option');
        opt.textContent = 'No sessions';
        opt.value = '';
        selSession.appendChild(opt);
        selSession.disabled = true;
        return;
      }
      const sessions = fullSessionsForExampleLang(ex, selLang.value);
      if (!sessions.length) {
        const opt = document.createElement('option');
        opt.textContent = 'No sessions';
        opt.value = '';
        selSession.appendChild(opt);
        selSession.disabled = true;
        return;
      }
      selSession.disabled = false;
      const preferId =
        currentListenExampleId === ex.id && currentListenSessionId &&
        sessions.some(s => s.id === currentListenSessionId)
          ? currentListenSessionId
          : sessions[0].id;
      sessions.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = listenSessionLabel(s.user, s.createdAt, s.id);
        selSession.appendChild(opt);
      });
      selSession.value = preferId;
    };

    refreshSessions();
    tdSessions.appendChild(selSession);
    tr.appendChild(tdSessions);

    // Clicking row → set filters (title + language + recording session) and load
    tr.style.cursor = 'pointer';
    tr.addEventListener('click', () => {
      currentListenExampleId = ex.id;
      document.getElementById('label-search-input').value = ex.title || '';
      document.getElementById('language-search-input').value = selLang.disabled ? '' : (selLang.value || '');
      currentListenSessionId = selSession.disabled ? null : (selSession.value || null);
      fetchAndRenderTable();
    });

    // Changing language → repopulate sessions and reload
    selLang.addEventListener('change', () => {
      currentListenExampleId = ex.id;
      refreshSessions();
      document.getElementById('label-search-input').value = ex.title || '';
      document.getElementById('language-search-input').value = selLang.value || '';
      currentListenSessionId = selSession.disabled ? null : (selSession.value || null);
      fetchAndRenderTable();
    });

    // Changing session → reload
    selSession.addEventListener('change', () => {
      currentListenExampleId = ex.id;
      document.getElementById('label-search-input').value = ex.title || '';
      document.getElementById('language-search-input').value = selLang.value || '';
      currentListenSessionId = selSession.disabled ? null : (selSession.value || null);
      fetchAndRenderTable();
    });

    tbody.appendChild(tr);
  });

  const noMatchRow = buildNoMatchRow(3);
  tbody.appendChild(noMatchRow);
  setUpCategoryFilter('listen-category-filter-wrap', 'listen-category-filter',
    categories, listenCategoryFilter, filterRows, noMatchRow);
}

//This function creates the transcription table shown on tab 2 subtab 3
function renderSubtab3Table(clips) {

  //Resets the transcription table
  const container = document.getElementById('subtabC');
  const old = container.querySelector('table');
  if (old) old.remove();

  //Creating table with clean borders
  const tbl = document.createElement('table');
  tbl.style.width = '100%';
  tbl.style.borderCollapse = 'collapse';

  //Creates table head and header row
  const thead = tbl.createTHead();
  const headerRow = thead.insertRow();

  //Appends audio table head
  const thAudio = document.createElement('th');
  thAudio.textContent = 'Audio';
  thAudio.style.padding = '8px';
  thAudio.style.border = '1px solid #A7A1C2';
  headerRow.appendChild(thAudio);

  //Appends transcription table head
  const thTrans = document.createElement('th');
  thTrans.textContent = 'Transcription';
  thTrans.style.padding = '8px';
  thTrans.style.border = '1px solid #A7A1C2';
  headerRow.appendChild(thTrans);

  clips.forEach(clip => {
    //A row is added for each audio clip in clips
    const tr = tbl.insertRow();

    //Appends play button for this row that plays this audio clip when pressed
    const tdBtn = tr.insertCell();
    const btn = document.createElement('button');
    btn.textContent = 'Play';
    btn.classList.add('custom-button');
    btn.addEventListener('click', () => new Audio(clip.path).play());
    tdBtn.appendChild(btn);

    //Inserts transcription to row, or nothing if no transcription in supabase
    const tdTrans = tr.insertCell();
    tdTrans.style.border = '1px solid #A7A1C2';
    tdTrans.style.padding = '8px';
    tdTrans.textContent = clip.transcription || '';
  });

  //Row added to table
  container.appendChild(tbl);
}

async function fetchAndRenderTableD() {
  const labelFilter    = document.getElementById('label-search-input-d').value.trim();
  const languageFilter = document.getElementById('language-search-input-d').value.trim();
  const wrap = document.getElementById('record-table-wrap');

  if (!labelFilter) {
    wrap.classList.add('hidden');
    document.querySelector('#image-table-d thead tr').innerHTML = '';
    document.querySelector('#image-table-d tbody').innerHTML = '';
    return;
  }

  let ex = null;
  if (currentRecordExampleId) {
    const { data, error: exErr } = await supabaseClient
      .from('example')
      .select('id, width, title')
      .eq('id', currentRecordExampleId)
      .eq('irb_hold', false)
      .maybeSingle();
    if (exErr) {
      console.error('Could not load example for Step 2:', exErr);
    }
    ex = data || null;
  } else {
    const { data: rows, error: exErr } = await supabaseClient
      .from('example')
      .select('id, width, title')
      .eq('title', labelFilter)
      .eq('irb_hold', false)
      .order('created_at', { ascending: false })
      .limit(1);
    if (exErr) {
      console.error('Could not load example for Step 2:', exErr);
    }
    ex = rows?.[0] || null;
    if (ex) currentRecordExampleId = ex.id;
  }

  if (!ex) {
    console.error('Could not load example for Step 2: not found');
    wrap.classList.add('hidden');
    document.querySelector('#image-table-d thead tr').innerHTML = '';
    document.querySelector('#image-table-d tbody').innerHTML = '';
    return;
  }

  const { data: images, error: imgErr } = await supabaseClient
    .from('image')
    .select('id, image_path, position')
    .eq('example_id', ex.id)
    .order('position', { ascending: true });
  if (imgErr) { console.error('Error loading images (Step 2):', imgErr); return; }

  const { data: checks, error: ckErr } = await supabaseClient
    .from('checkmarks')
    .select('row_index, column_index')
    .eq('example_id', ex.id);
  if (ckErr) console.warn('Error loading checkmarks (Step 2):', ckErr);

  const columnsCount = Number.isFinite(ex.width) && ex.width > 0 ? ex.width : (images?.length ? 1 : 0);

  wrap.classList.remove('hidden');
  const tableEl = document.getElementById('image-table-d');
  const theadRow = tableEl.querySelector('thead tr');
  theadRow.innerHTML = '';

  // lock layout + explicit widths
  tableEl.style.tableLayout = 'fixed';
  const IMAGE_COL_PX = 140;  // << adjust as you like
  const COL_WIDTH_PX = 150;  // audio columns

  // --- Header cells ---
  const thImg = document.createElement('th');
  thImg.textContent = 'Image';
  thImg.style.width = IMAGE_COL_PX + 'px';
  thImg.style.verticalAlign = 'middle';
  thImg.style.padding = '8px';
  theadRow.appendChild(thImg);

  for (let c = 1; c <= columnsCount; c++) {
    const th  = document.createElement('th');
    th.style.width = COL_WIDTH_PX + 'px';
    th.style.verticalAlign = 'middle';
    th.style.padding = '8px';
    const isCreator = currentRole === 'creator' || currentRole === 'admin';

    const controls = document.createElement('div');
    controls.style.display = 'flex';
    controls.style.flexWrap = 'nowrap';
    controls.style.flexDirection = isCreator ? 'column' : 'row';
    controls.style.justifyContent = 'center';
    controls.style.alignItems = 'center';
    controls.style.gap = '8px';
    th.appendChild(controls);

    const addPreviewPlayButton = (blob) => {
      controls.querySelectorAll('.preview-play').forEach(el => el.remove());
      const url = URL.createObjectURL(blob);
      const playBtn = document.createElement('button');
      playBtn.textContent = 'Play';
      playBtn.classList.add('custom-button', 'preview-play');
      playBtn.style.whiteSpace = 'nowrap';
      playBtn.addEventListener('click', () => new Audio(url).play());
      controls.appendChild(playBtn);
    };

    const recordBtn = document.createElement('button');
    recordBtn.textContent = 'Record';
    recordBtn.classList.add('custom-button');
    recordBtn.style.whiteSpace = 'nowrap';

    let mediaRecorder, chunks;

    if (isCreator) {
      const uploadBtn = document.createElement('button');
      uploadBtn.textContent = 'Upload';
      uploadBtn.classList.add('custom-button');
      uploadBtn.style.whiteSpace = 'nowrap';

      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'audio/*';
      fileInput.style.display = 'none';

      uploadBtn.addEventListener('click', () => {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          alert('Stop recording before uploading.');
          return;
        }
        fileInput.click();
      });

      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (!file) return;

        delete pendingRecordings[`col-${c}`];
        controls.querySelectorAll('.preview-play').forEach(el => el.remove());
        pendingRecordings[`col-${c}`] = { blob: file, position: c };
        addPreviewPlayButton(file);
        fileInput.value = '';
      });

      controls.appendChild(uploadBtn);
      controls.appendChild(fileInput);
    }

    controls.appendChild(recordBtn);

    recordBtn.addEventListener('click', async () => {
      if (!mediaRecorder || mediaRecorder.state === 'inactive') {
        delete pendingRecordings[`col-${c}`];
        controls.querySelectorAll('.preview-play').forEach(el => el.remove());
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        chunks = [];
        mediaRecorder.ondataavailable = e => chunks.push(e.data);
        mediaRecorder.start();
        recordBtn.textContent = 'Stop';
      } else {
        mediaRecorder.stop();
        recordBtn.textContent = 'Record';
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'audio/webm' });
          pendingRecordings[`col-${c}`] = { blob, position: c };
          addPreviewPlayButton(blob);
        };
      }
    });

    if (pendingRecordings[`col-${c}`]) {
      const { blob } = pendingRecordings[`col-${c}`];
      addPreviewPlayButton(blob);
    }

    theadRow.appendChild(th);
  }

  // --- Body ---
  const tbody = document.querySelector('#image-table-d tbody');
  tbody.innerHTML = '';

  (images || []).forEach(img => {
    const tr = document.createElement('tr');

    const tdImg = document.createElement('td');
    tdImg.style.width = IMAGE_COL_PX + 'px'; // match header width
    tdImg.style.textAlign = 'center';
    const el = document.createElement('img');
    el.src = img.image_path;
    el.alt = ex.title || '';
    el.style.width = '100px';
    el.style.height = 'auto';
    tdImg.appendChild(el);
    tr.appendChild(tdImg);

    for (let c = 1; c <= columnsCount; c++) {
      const td = document.createElement('td');
      td.style.width = COL_WIDTH_PX + 'px';
      td.style.textAlign = 'center';
      const hasMark = (checks || []).some(k =>
        k.row_index === img.position && k.column_index === c
      );
      if (hasMark) {
        const mark = document.createElement('img');
        mark.src = 'images/checkmark.png';
        mark.alt = '✔';
        mark.style.width = '20px';
        mark.style.height = '20px';
        td.appendChild(mark);
      }
      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  });
}

async function fetchAndRenderExamplesTableD() {
  // 1) Fetch VERIFIED examples only
  const { data: examples, error } = await supabaseClient
    .from('example')
    .select('id, title, verification_status')
    .eq('verification_status', true)
    .eq('irb_hold', false)
    .order('created_at', { ascending: false });

  const tbody = document.querySelector('#examples-table-d tbody');
  const thead = document.querySelector('#examples-table-d thead tr');

  if (error) {
    console.error('Error fetching examples for Record tab:', error);
    return;
  }

  const { categories, tagsByExample } = await loadExampleCategories((examples || []).map(ex => ex.id));

  // Set table header
  if (thead) thead.innerHTML = '<th>Title</th>';

  // Clear old rows
  tbody.innerHTML = '';

  // If no verified examples
  if (!examples || examples.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.textContent = 'No verified examples available.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    document.getElementById('record-category-filter-wrap').style.display = 'none';
    return;
  }

  // 2) Render simple table: only verified examples
  const filterRows = [];
  examples.forEach(ex => {
    const tr = document.createElement('tr');
    const td = document.createElement('td');

    td.textContent = ex.title;
    const tagIds = tagsByExample.get(ex.id) || new Set();
    renderCategoryLabels(td, categories, tagIds);
    filterRows.push({ tr, tagIds });
    tr.appendChild(td);

    // Clicking selects example
    tr.style.cursor = 'pointer';
    tr.addEventListener('click', () => {
      document.getElementById('label-search-input-d').value = ex.title;
      currentRecordExampleId = ex.id;
      currentLabel = ex.title;
      currentLanguage = null;

      // This loads Step 2 recording table normally
      fetchAndRenderTableD();
    });

    tbody.appendChild(tr);
  });

  const noMatchRow = buildNoMatchRow(1);
  tbody.appendChild(noMatchRow);
  setUpCategoryFilter('record-category-filter-wrap', 'record-category-filter',
    categories, recordCategoryFilter, filterRows, noMatchRow);
}

async function refreshStep3FromSession() {
  //Only refreshes recording trascription table if in a session
  if (!currentSessionId) return;

  //Fetching audio clips from this session
  const { data: clips, error } = await supabaseClient
    .from('audio_clips')
    .select('id, path, transcription, position')
    .eq('session_id', currentSessionId)
    .order('position', { ascending: true });

  //Throws error if cannot fetch audio clips
  if (error) {
    console.error('Error fetching session clips for step 3:', error);
    return;
  }

  //Organizes audio clips and calls renderRecordTranscriptionsTable() to rebuild the table
  const normalizedClips = clips
    .map(c => ({
      id: c.id,
      path: c.path,
      transcription: c.transcription,
      position: c.position
    }))
    .sort((a, b) => (a.position || 0) - (b.position || 0));

  renderRecordTranscriptionsTable(normalizedClips);
}

function renderRecordTranscriptionsTable(clips) {
  //Remove old transcriptions table
  const container = document.getElementById('step-3');
  const old = container.querySelector('table');
  if (old) old.remove();

  //Create new table
  const tbl = document.createElement('table');
  tbl.style.width = '100%';
  tbl.style.borderCollapse = 'collapse';

  //Creating table Head
  const thead = tbl.createTHead();
  const headerRow = thead.insertRow();

  //"Audio" table header
  const thAudio = document.createElement('th');
  thAudio.textContent = 'Audio';
  thAudio.style.padding = '8px';
  thAudio.style.border = '1px solid #A7A1C2';
  headerRow.appendChild(thAudio);

  //"Your Transcription" table header
  const thInput = document.createElement('th');
  thInput.textContent = 'Your Transcription';
  thInput.style.padding = '8px';
  thInput.style.border = '1px solid #A7A1C2';
  headerRow.appendChild(thInput);

  //Row created for each audio clip
  clips.forEach(clip => {
    const tr = tbl.insertRow();

    //Creates play button for audio
    const tdBtn = tr.insertCell();
    tdBtn.style.border = '1px solid #A7A1C2';
    tdBtn.style.padding = '8px';
    const btn = document.createElement('button');
    btn.textContent = 'Play';
    btn.classList.add('custom-button');
    btn.addEventListener('click', () => {
      new Audio(clip.path).play();
    });
    tdBtn.appendChild(btn);

    //Creates cell for user to type transcription
    const tdInp = tr.insertCell();
    tdInp.style.border = '1px solid #A7A1C2';
    tdInp.style.padding = '8px';
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Type sentence…';
    input.style.width = '100%';

    //The cells where the user types the transcriptions are filled with prior transcriptions from this session so they aren't lost when switching between steps
    input.value = pendingTranscriptions[clip.id] || '';
    //Transcriptions stored in cache
    input.addEventListener('input', e => {
      pendingTranscriptions[clip.id] = e.target.value;
    });

    //Links transcription to audio clip
    input.dataset.clipId = clip.id;

    //Transcription added to table
    tdInp.appendChild(input);
  });

  //Table body added to table
  container.appendChild(tbl);
}

//Function to switch tabs
function openTab(tabId, clickedButton) {
  const btn = clickedButton || document.getElementById(`${tabId}-btn`);

  // Prevent opening disallowed tabs
  if (btn && btn.style.display === 'none') {
    return;
  }

  // Hide all tab contents
  document.querySelectorAll('.tab-content').forEach(tab => {
    tab.classList.remove('active');
    tab.style.display = 'none';
  });

  // Remove 'active' from all buttons
  document.querySelectorAll('.tab-button').forEach(button => {
    button.classList.remove('active');
  });

  // Show the selected tab
  const content = document.getElementById(tabId);
  if (content) {
    content.classList.add('active');
    content.style.display = 'block';
  }

  // Highlight the clicked tab button
  if (btn) {
    btn.classList.add('active');
  }
}


//Function to switch nested tabs
function openNestedTab(subTabId, clickedButton, parentTabId) {
  // Students cannot access Listen -> Transcriptions
  if (currentRole === 'student' && subTabId === 'subtabC') return;

  //Hide all nested tab contents inside the parent tab
  document.querySelectorAll(`#${parentTabId} .nested-tab-content`).forEach(tab => {
    tab.classList.remove('active');
  });

  //Remove 'active' class from all nested buttons inside the parent tab
  document.querySelectorAll(`#${parentTabId} .nested-tab-button`).forEach(button => {
    button.classList.remove('active');
  });

  //Show the selected nested tab
  document.getElementById(subTabId).classList.add('active');

  //Highlight the clicked nested tab button
  clickedButton.classList.add('active');
}


//Recording Process
const totalSteps = 3;
let currentStep = 1;

async function showStep(step) {
  //Adjusts "active" class to show correct step
  for (let i = 1; i <= totalSteps; i++) {
    document.getElementById(`step-${i}`).classList.toggle('active', i === step);
  }

  //Adjust progress bar
  const pct = (step / totalSteps) * 100;
  document.getElementById('progress-bar').style.width = `${pct}%`;

  //Step-switching based on buttons/current step
  const prevBtn   = document.getElementById('prev-btn');
  const nextBtn   = document.getElementById('next-btn');
  const submitBtn = document.getElementById('submit-recordings-btn');
  const footer    = document.querySelector('.wizard-buttons');

  if (step === 1) {
    prevBtn.style.display       = 'none';
    nextBtn.style.display       = 'inline-block';
    submitBtn.style.display     = 'none';
    footer.style.justifyContent = 'flex-end';
  }
  else if (step === totalSteps) {
    prevBtn.style.display       = 'inline-block';
    nextBtn.style.display       = 'none';
    submitBtn.style.display     = 'inline-block';
    footer.style.justifyContent = 'space-between';
  }
  else {
    prevBtn.style.display       = 'inline-block';
    nextBtn.style.display       = 'inline-block';
    submitBtn.style.display     = 'none';
    footer.style.justifyContent = 'space-between';
  }

  //rendering step 2 tables
  if (step === 2) {
    fetchAndRenderExamplesTableD();
    fetchAndRenderTableD();
  }

  //fetching audio clips and rendering step 3 tables
  if (step === 3) {
    const clips = Object.entries(pendingRecordings).map(([id, { blob, position }]) => ({
      id,
      path: URL.createObjectURL(blob),
      position,
    }))
    .sort((a, b) => a.position - b.position);
    renderRecordTranscriptionsTable(clips);
  }
}

//Setting up buttons
document.getElementById('prev-btn').addEventListener('click', () => {
  if (currentStep > 1)
    showStep(--currentStep);
});
document.getElementById('next-btn').addEventListener('click', async () => {
  if (currentStep === 1) {
    const language = document.getElementById('record-language').value.trim();
    if (!language) {
      alert('Please enter the language of your recording before continuing.');
      return;
    }
  }
  if (currentStep === 2) {
    let ex = null;
    if (currentRecordExampleId) {
      const { data } = await supabaseClient
        .from('example')
        .select('width')
        .eq('id', currentRecordExampleId)
        .eq('irb_hold', false)
        .maybeSingle();
      ex = data || null;
    } else {
      const labelFilter = document.getElementById('label-search-input-d').value.trim();
      if (labelFilter) {
        const { data: rows } = await supabaseClient
          .from('example')
          .select('id, width')
          .eq('title', labelFilter)
          .eq('irb_hold', false)
          .order('created_at', { ascending: false })
          .limit(1);
        ex = rows?.[0] || null;
        if (ex?.id) currentRecordExampleId = ex.id;
      }
    }

    if (ex) {
      const requiredColumns = ex?.width || 0;

      const recordedColumns = Object.values(pendingRecordings).map(r => r.position);
      const uniqueRecorded = new Set(recordedColumns).size;

      if (uniqueRecorded < requiredColumns) {
        alert(`You must provide audio for all ${requiredColumns} columns before continuing.`);
        return;
      }
    }
  }

  if (currentStep < totalSteps) {
    showStep(++currentStep);
  }
});



//Step 3 Submission
document.getElementById('submit-recordings-btn').addEventListener('click', async () => {
  const status = document.getElementById('submit-status');

  if (DEMO_MODE) {
    status.textContent = 'Submissions Not Allowed In Demo Version.';
    return;
  }

  if (currentRole === 'viewer') {
    status.textContent = 'Only recorders or creators can submit recordings.';
    return;
  }

  // Step 1 input
  const language = document.getElementById('record-language').value.trim();

  if (!currentRecordExampleId && !currentLabel) {
    status.textContent = 'Pick an example in Step 2 first.';
    return;
  }

  if (!language) {
    status.textContent = 'Enter a language in Step 1.';
    return;
  }

  if (!Object.keys(pendingRecordings).length) {
    status.textContent = 'Record or upload at least one clip.';
    return;
  }

  status.textContent = 'Preparing…';

  // 1) Resolve example_id from selection (ID-first, title fallback)
  let ex = null;
  let exErr = null;
  if (currentRecordExampleId) {
    const res = await supabaseClient
      .from('example')
      .select('id, title')
      .eq('id', currentRecordExampleId)
      .eq('irb_hold', false)
      .maybeSingle();
    ex = res.data || null;
    exErr = res.error || null;
  } else {
    const res = await supabaseClient
      .from('example')
      .select('id, title')
      .eq('title', currentLabel)
      .eq('irb_hold', false)
      .order('created_at', { ascending: false })
      .limit(1);
    ex = res.data?.[0] || null;
    exErr = res.error || null;
    if (ex?.id) currentRecordExampleId = ex.id;
  }

  if (exErr || !ex) {
    status.textContent = 'Could not find selected example.';
    console.error(exErr);
    return;
  }

  // 2) Build user string for recording_session.user
  let userString = null;
  {
    const { data: prof } = await supabaseClient
      .from('profiles')
      .select('first_name, username, email')
      .eq('id', currentUserId)
      .maybeSingle();

    userString =
      prof?.first_name ||
      prof?.username ||
      prof?.email ||
      'unknown';
  }

  // 3) Insert new row in recording_session
  status.textContent = 'Creating session…';

  // Only an admin's own submission goes live without review.
  const sessionVerified = currentRole === 'admin';

  const newSessionId = newId();
  const { error: sessionErr } = await insertRecordingSession({
    id: newSessionId,
    example_id: ex.id,
    language,
    user: userString,
    verification_status: sessionVerified
  });

  if (sessionErr) {
    status.textContent = sessionErr.message || 'Error creating session';
    console.error('SESSION ERR', sessionErr);
    return;
  }

  const sessionId = newSessionId;
  currentSessionId = sessionId;

  // 4) Upload all clips + insert into audio
  try {
    status.textContent = 'Uploading clips…';

    for (const clipId in pendingRecordings) {
      const { blob, position } = pendingRecordings[clipId];
      const mime = String(blob?.type || '').toLowerCase();
      const extFromMime =
        mime.includes('wav') ? 'wav' :
        mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' :
        mime.includes('ogg') ? 'ogg' :
        mime.includes('aac') ? 'aac' :
        mime.includes('mp4') || mime.includes('m4a') ? 'm4a' :
        'webm';
      const fileNameExt = blob?.name && String(blob.name).includes('.')
        ? String(blob.name).split('.').pop().toLowerCase()
        : extFromMime;

      // The file path MUST start with 'recordings' to satisfy your policy
      const fileName = `recordings/${currentUserId}/${clipId}_${Date.now()}.${fileNameExt}`;

      // Upload to user-recordings bucket
      const up = await supabaseClient.storage
        .from('user-recordings')
        .upload(fileName, blob, {
          cacheControl: '3600',
          upsert: false
        });

      if (up.error) throw up.error;

      // Get public URL
      const { data: pub, error: pubErr } = await supabaseClient
        .storage
        .from('user-recordings')
        .getPublicUrl(fileName);

      if (pubErr) throw pubErr;

      const publicUrl = pub.publicUrl;
      const transcription = pendingTranscriptions[clipId] || null;

      // Insert row into audio
      const { error: audioErr } = await supabaseClient
        .from('audio')
        .insert([{
          recording_session_id: sessionId,
          audio_path: publicUrl,
          position,
          transcription
        }]);

      if (audioErr) throw audioErr;
    }

    // Clean caches
    pendingTranscriptions = {};
    document.querySelectorAll('#step-3 input[type="text"]').forEach(i => i.value = '');
    pendingRecordings = {};

    status.textContent = '✅ All recordings saved!';
    finishRecordingSubmission();
    
    await refreshStep3FromSession();

    currentStep = 3;
    showStep(3);

  } catch (err) {
    console.error(err);
    status.textContent = `Error: ${err.message}`;
  } finally {
    // Clear Step 1 inputs
    document.getElementById('record-language').value = '';
  }
});

//===============================================Variables and functions relevant to "Create Example" Tab
const a = {
  exampleId: null,
  recordingSessionId: null,
  totalSteps: 3,
  currentStep: 1,
  state: {
    language: '',
    title: '',
    rows: 0,
    cols: 0,
    gridRows: 0,   // rows + 1
    gridCols: 0,   // cols + 1
    // Uploads
    images: {},    // { [r:number>=1]: { file: File, url: string } }   (left column)
    audios: {},    // { [c:number>=1]: { file: File, url: string } }   (top row)
    // Check toggles for inner cells
    checks: new Set(), // Set of "r,c" for r>=1 && c>=1
    // in a.state
    transcriptions: {} // { [c:number>=1]: string }
  }
};

// --- Step 1 helpers ---
function a_collectStep1() {
  const language = document.getElementById('a-language')?.value.trim() || '';
  const title    = document.getElementById('a-title')?.value.trim() || '';
  const rows     = parseInt(document.getElementById('a-rows')?.value, 10) || 0;
  const cols     = parseInt(document.getElementById('a-cols')?.value, 10) || 0;
  return { language, title, rows, cols };
}

function a_applyStep1ToState() {
  const { language, title, rows, cols } = a_collectStep1();
  a.state.language = language;
  a.state.title    = title;
  a.state.rows     = rows;
  a.state.cols     = cols;

  // ALWAYS +1 row and +1 column
  a.state.gridRows = Math.max(1, rows) + 1;
  a.state.gridCols = Math.max(1, cols) + 1;

  // reset grid state when dimensions change
  a.state.images = {};
  a.state.audios = {};
  a.state.checks.clear();
  a.state.transcriptions = {};
}

// --- Grid rendering ---
function a_renderCheckmark(td, key) {
  td.innerHTML = '';
  if (a.state.checks.has(key)) {
    const span = document.createElement('span');
    span.textContent = '✔';
    span.style.fontSize = '18px';
    span.style.display = 'inline-block';
    td.appendChild(span);
  }
}

function a_buildGrid() {
  const table = document.getElementById('a-grid-table');
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');
  thead.innerHTML = '';
  tbody.innerHTML = '';

  // Header row (r = 0): top-left blank; c>=1 = audio upload + Play button
  const hr = document.createElement('tr');
  for (let c = 0; c < a.state.gridCols; c++) {
    const th = document.createElement('th');

    if (c > 0) {
      // container
      const wrap = document.createElement('div');
      wrap.style.display = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.gap = '6px';

      // audio upload
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'audio/*';

      // play button (like your first project)
      const playBtn = document.createElement('button');
      playBtn.textContent = 'Play';
      playBtn.className = 'custom-button';
      playBtn.disabled = !a.state.audios[c]?.url;

      // show existing audio state if any
      let audioUrl = a.state.audios[c]?.url || null;
      input.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (audioUrl) { try { URL.revokeObjectURL(audioUrl); } catch {} }
        audioUrl = URL.createObjectURL(file);
        a.state.audios[c] = { file, url: audioUrl };
        playBtn.disabled = false;
      });

      playBtn.addEventListener('click', () => {
        if (!a.state.audios[c]?.url) return;
        new Audio(a.state.audios[c].url).play();
      });

      // label (optional)
      const lbl = document.createElement('div');
      lbl.textContent = `Col ${c}`;

      wrap.appendChild(lbl);
      wrap.appendChild(input);
      wrap.appendChild(playBtn);
      th.appendChild(wrap);
    }

    hr.appendChild(th);
  }
  thead.appendChild(hr);

  // Body rows (r >= 1)
  for (let r = 1; r < a.state.gridRows; r++) {
    const tr = document.createElement('tr');

    for (let c = 0; c < a.state.gridCols; c++) {
      const td = document.createElement('td');

      if (c === 0) {
        // Left column image upload (except we never render the top-left here)
        const wrap = document.createElement('div');
        wrap.style.display = 'flex';
        wrap.style.flexDirection = 'column';
        wrap.style.gap = '6px';

        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.style.width = '100%';

        const preview = document.createElement('img');
        preview.style.width = '100px';
        preview.style.height = 'auto';
        preview.style.display = 'none';
        preview.style.borderRadius = '6px';

        // show existing state if any
        if (a.state.images[r]?.url) {
          preview.src = a.state.images[r].url;
          preview.style.display = 'block';
        }

        input.addEventListener('change', (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (a.state.images[r]?.url) {
            try { URL.revokeObjectURL(a.state.images[r].url); } catch {}
          }
          const url = URL.createObjectURL(file);
          a.state.images[r] = { file, url };
          preview.src = url;
          preview.style.display = 'block';
        });

        const lbl = document.createElement('div');
        lbl.textContent = `Row ${r}`;

        wrap.appendChild(lbl);
        wrap.appendChild(input);
        wrap.appendChild(preview);
        td.appendChild(wrap);
      } else {
        // Inner cells: toggle checkmark
        const key = `${r},${c}`;
        td.style.cursor = 'pointer';
        td.style.textAlign = 'center';
        td.style.verticalAlign = 'middle';
        a_renderCheckmark(td, key);

        td.addEventListener('click', () => {
          if (a.state.checks.has(key)) {
            a.state.checks.delete(key);
          } else {
            a.state.checks.add(key);
          }
          a_renderCheckmark(td, key);
        });
      }

      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  }
}

function a_renderTranscriptions() {
  const wrap = document.getElementById('a-transcriptions');
  if (!wrap) return;

  // fresh table
  wrap.innerHTML = '';
  const tbl = document.createElement('table');
  tbl.style.width = '100%';
  tbl.style.borderCollapse = 'collapse';

  const thead = tbl.createTHead();
  const headerRow = thead.insertRow();

  const thAudio = document.createElement('th');
  thAudio.textContent = 'Audio';
  thAudio.style.padding = '8px';
  thAudio.style.border = '1px solid #A7A1C2';
  headerRow.appendChild(thAudio);

  const thInput = document.createElement('th');
  thInput.textContent = 'Your Transcription';
  thInput.style.padding = '8px';
  thInput.style.border = '1px solid #A7A1C2';
  headerRow.appendChild(thInput);

  const tbody = document.createElement('tbody');

  // One row per audio column (c = 1 .. gridCols-1)
  for (let c = 1; c < a.state.gridCols; c++) {
    // Only render if an audio exists (user may not upload all)
    if (!a.state.audios[c]?.url) continue;

    const tr = tbody.insertRow();

    // left cell: Play button
    const tdBtn = tr.insertCell();
    tdBtn.style.border = '1px solid #A7A1C2';
    tdBtn.style.padding = '8px';

    const playBtn = document.createElement('button');
    playBtn.textContent = 'Play';
    playBtn.className = 'custom-button';
    playBtn.addEventListener('click', () => {
      const url = a.state.audios[c]?.url;
      if (url) new Audio(url).play();
    });
    tdBtn.appendChild(playBtn);

    // right cell: transcription input
    const tdInp = tr.insertCell();
    tdInp.style.border = '1px solid #A7A1C2';
    tdInp.style.padding = '8px';

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Type sentence…';
    input.style.width = '100%';

    // restore if present
    input.value = a.state.transcriptions[c] || '';
    input.addEventListener('input', (e) => {
      a.state.transcriptions[c] = e.target.value;
    });

    tdInp.appendChild(input);
  }

  tbl.appendChild(tbody);
  wrap.appendChild(tbl);
}

// Make safe strings for bucket names / paths
function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')   // non-alphanum -> "-"
    .replace(/^-+|-+$/g, '')       // trim dashes
    .slice(0, 80);
}

async function a_createExampleAndSessionFromStep1() {
  const { language, title, rows, cols } = a_collectStep1();

  // Insert EXAMPLE first
  const exampleId = newId();
  const { error: exErr } = await supabaseClient
    .from('example')
    .insert([{
      id: exampleId,
      width: cols,
      height: rows,
      title,
      user: currentFirstName,
      verification_status: currentRole === 'admin',
      // created_at: leave to DB default (now())
    }]);

  if (exErr) throw exErr;

  // Insert RECORDING SESSION next
  const recordingSessionId = newId();
  const { error: rsErr } = await supabaseClient
    .from('recording_session')
    .insert([{
      id: recordingSessionId,
      example_id: exampleId,
      verification_status: currentRole === 'admin',
      language,                   // from Step 1 input
      user: currentFirstName,
      // created_at: DB default
    }]);

  if (rsErr) {
    // best-effort rollback of the example if session insert fails
    await supabaseClient.from('example').delete().eq('id', exampleId);
    throw rsErr;
  }

  // Save in state for later steps
  a.state.exampleId = exampleId;
  a.state.recordingSessionId = recordingSessionId;

  return { exampleId, recordingSessionId };
}

function a_showStep(step) {
  a.currentStep = step;

  for (let i = 1; i <= a.totalSteps; i++) {
    document.getElementById(`a-step-${i}`).classList.toggle('active', i === step);
  }

  const bar = document.getElementById('progress-bar-admin');
  if (bar) bar.style.width = `${(step / a.totalSteps) * 100}%`;

  const prevBtn   = document.getElementById('a-prev-btn');
  const nextBtn   = document.getElementById('a-next-btn');
  const submitBtn = document.getElementById('a-submit-btn');
  const footer    = document.querySelector('#tab4 .wizard-buttons');

  if (!prevBtn || !nextBtn || !submitBtn || !footer) return;

  if (step === 1) {
    prevBtn.style.display   = 'none';
    nextBtn.style.display   = 'inline-block';
    submitBtn.style.display = 'none';
    footer.style.justifyContent = 'flex-end';
  } else if (step === a.totalSteps) {
  prevBtn.style.display   = 'inline-block';
  nextBtn.style.display   = 'none';
  submitBtn.style.display = 'inline-block';
  footer.style.justifyContent = 'space-between';

  // Make sure the transcription table is up to date whenever Step 3 is shown
  a_renderTranscriptions();
}
 else {
    prevBtn.style.display   = 'inline-block';
    nextBtn.style.display   = 'inline-block';
    submitBtn.style.display = 'none';
    footer.style.justifyContent = 'space-between';
  }
}

function a_wireWizardOnce() {
  if (a._wired) return;
  a._wired = true;

  const prevBtn   = document.getElementById('a-prev-btn');
  const nextBtn   = document.getElementById('a-next-btn');
  const submitBtn = document.getElementById('a-submit-btn');

  prevBtn?.addEventListener('click', () => {
    if (a.currentStep > 1) a_showStep(a.currentStep - 1);
  });

  nextBtn?.addEventListener('click', async () => {
  const statusEl = document.getElementById('a-submit-status');

  if (currentRole !== 'creator' && currentRole !== 'admin') {
    statusEl.textContent = 'Only creators or admins can create examples.';
    return;
  }

  // Leaving Step 1 → validate, persist to DB, then build grid
  if (a.currentStep === 1) {
    const { language, title, rows, cols } = a_collectStep1();
    if (!title || rows < 1 || cols < 1) {
      statusEl.textContent = 'Please fill out Title, Rows, and Columns (≥1).';
      return;
    }

    // Update local state + grid sizes
    a_applyStep1ToState();

    if (DEMO_MODE) {
      // DEMO: no DB write, just local state + grid
      statusEl.textContent = 'Demo mode: example will not be saved to the database.';
      a_buildGrid();
    } 
    else {
      try {
        statusEl.textContent = 'Creating draft in database…';
        const { exampleId, recordingSessionId } = await a_createExampleAndSessionFromStep1();
        statusEl.textContent =
          `Draft created (example: ${exampleId.slice(0,8)}…, session: ${recordingSessionId.slice(0,8)}…).`;

        a_buildGrid();
      } 
      catch (e) {
        console.error('DB insert failed', e);
        statusEl.textContent = 'Failed to create draft. Please try again.';
        return;
      }
    }
  }


  // Advance one step
  if (a.currentStep < a.totalSteps) {
    a_showStep(a.currentStep + 1);
    if (a.currentStep === 2) {
      a_renderTranscriptions(); // keep your existing behavior
    }
  }
});



    submitBtn?.addEventListener('click', async () => {
    const statusEl = document.getElementById('a-submit-status');

    if (currentRole !== 'creator' && currentRole !== 'admin') {
      statusEl.textContent = 'Only creators or admins can create examples.';
      return;
    }

    if (DEMO_MODE) {
      statusEl.textContent = 'Submissions Not Allowed In Demo Version.';
      return;
    }

    try {
      console.log('#1');
      statusEl.textContent = 'Saving checkmarks…';
      const { inserted: chk } = await a_saveCheckmarks();


      console.log('#2');

      statusEl.textContent = `Saved ${chk} checkmark${chk === 1 ? '' : 's'}. Uploading images…`;
      const { inserted: imgs } = await a_saveImages();

      console.log('#3');

      statusEl.textContent =
        `Saved ${chk} checkmark${chk === 1 ? '' : 's'}, ${imgs} image${imgs === 1 ? '' : 's'}. Uploading audios…`;
      const { inserted: auds } = await a_saveAudios();

      console.log('#4');

      statusEl.textContent =
        `✅ Done — ${chk} check${chk === 1 ? '' : 's'}, ${imgs} image${imgs === 1 ? '' : 's'}, ${auds} audio${auds === 1 ? '' : 's'} saved.`;
    } catch (e) {
      console.error('Submit failed', e);
      statusEl.textContent = `Failed: ${e?.message || 'Unknown error'}`;
    }
  });


  // init
  a_showStep(1);
}

async function a_saveCheckmarks() {
  const exampleId = a.state.exampleId;
  if (!exampleId) throw new Error('No exampleId in state — create Step 1 draft first.');

  // Build cells from the Set of "r,c"
  const cells = Array.from(a.state.checks).map((key) => {
    const [r, c] = key.split(',').map((n) => parseInt(n, 10));
    return {
      row_index: r,       // already 1-based in your grid
      column_index: c,    // already 1-based in your grid
    };
  });

  if (cells.length === 0) return { inserted: 0 };

  // Optional: replace existing checkmarks for this example on re-submit
  // (comment this out if you ONLY ever insert once)
  await supabaseClient.from('checkmarks').delete().eq('example_id', exampleId);

  // A creator's delete above matches nothing (drafts are hidden from them),
  // so save_checkmarks skips cells already saved instead of duplicating them.
  const { error } = await supabaseClient
    .rpc('save_checkmarks', { p_example_id: exampleId, p_cells: cells });
  if (error) throw error;

  return { inserted: cells.length };
}

async function a_saveImages() {
  console.log('+++1');
  const exampleId = a.state.exampleId;
  if (!exampleId) throw new Error('No exampleId in state — create Step 1 first.');

  const bucket = 'image';
  const rows = [];

  console.log('+++2');

  for (const [rStr, obj] of Object.entries(a.state.images)) {
    const r = parseInt(rStr, 10);
    if (!obj?.file) continue;

    const file = obj.file;

    console.log('+++3');


    // put all admin images under the subfolder "admin-images/"
    // const path = `admin-images/${exampleId}/row-${r}-${Date.now()}-${slugify(file.name)}`;
    //const path = `row-${r}-${Date.now()}-${slugify(file.name)}`;
    const path = `admin-images/${exampleId}/row-${r}-${Date.now()}-${slugify(file.name)}`; //kyle's line


    console.log('+++4', path);

    const { error: upErr } = await supabaseClient.storage.from(bucket).upload(path, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: file.type || 'application/octet-stream',
    });
    if (upErr) throw upErr;

    console.log('+++5', path);

    const { data: pub } = supabaseClient.storage.from(bucket).getPublicUrl(path);
    rows.push({ example_id: exampleId, image_path: pub.publicUrl, position: r });
  }

  if (!rows.length) return { inserted: 0 };
  const { error } = await supabaseClient.from('image').insert(rows);
  if (error) throw error;
  return { inserted: rows.length, bucket };
}

async function a_saveAudios() {
  const sessionId = a.state.recordingSessionId;
  if (!sessionId) throw new Error('No recordingSessionId — create Step 1 first.');

  const bucket = 'audio';
  const rows = [];

  for (const [cStr, obj] of Object.entries(a.state.audios)) {
    const c = parseInt(cStr, 10);
    if (!obj?.file) continue;

    const file = obj.file;

    // put all admin audios under the subfolder "admin-audios/"
    const path = `admin-audios/${sessionId}/col-${c}-${Date.now()}-${slugify(file.name)}`;

    const { error: upErr } = await supabaseClient.storage.from(bucket).upload(path, file, {
      cacheControl: '3600',
      upsert: true,
      contentType: file.type || 'application/octet-stream',
    });
    if (upErr) throw upErr;

    const { data: pub } = supabaseClient.storage.from(bucket).getPublicUrl(path);
    rows.push({
      recording_session_id: sessionId,
      audio_path: pub.publicUrl,
      position: c,
      transcription: a.state.transcriptions[c] || null,
    });
  }

  if (!rows.length) return { inserted: 0 };
  const { error } = await supabaseClient.from('audio').insert(rows);
  if (error) throw error;
  return { inserted: rows.length, bucket };
}

async function fetchAndRenderApprovalExamplesTable() {
  const tbody = document.querySelector('#approval-examples-table tbody');
  const status = document.getElementById('approval-status');
  const approveBtn = document.getElementById('approve-example-btn');

  if (!tbody) return;
  tbody.innerHTML = '';
  if (status) status.textContent = '';
  if (approveBtn) approveBtn.disabled = true;
  currentApprovalExampleId = null;

  const shouldBeVerified = approvalMode === 'unapprove';

  const { data: examples, error } = await supabaseClient
    .from('example')
    .select('id, title, created_at')
    .eq('verification_status', shouldBeVerified)
    .eq('irb_hold', false)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error loading unverified examples:', error);
    if (status) status.textContent = 'Failed to load unverified examples.';
    return;
  }

  if (!examples || examples.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 2;
    td.textContent = approvalMode === 'approve'
      ? 'No unverified examples.'
      : 'No verified examples.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  examples.forEach(ex => {
    const tr = document.createElement('tr');
    tr.style.cursor = 'pointer';

    const tdTitle = document.createElement('td');
    tdTitle.textContent = ex.title || '';
    tr.appendChild(tdTitle);

    const tdCreated = document.createElement('td');
    tdCreated.textContent = ex.created_at ? new Date(ex.created_at).toLocaleString() : '';
    tr.appendChild(tdCreated);

    tr.addEventListener('click', async () => {
      currentApprovalExampleId = ex.id;
      if (approveBtn) approveBtn.disabled = false;
      renderApprovalCategories(ex.id);
      await fetchAndRenderApprovalTable(ex.id);
    });

    tbody.appendChild(tr);
  });
}

function getApprovalModeConfig() {
  if (approvalMode === 'unapprove') {
    return {
      title: 'Unapproval',
      description: 'Select a verified example, preview it, then unapprove it.',
      listTitle: 'Verified Examples',
      actionLabel: 'Unapprove Example',
      toggleLabel: 'Switch to Approval'
    };
  }

  return {
    title: 'Approval',
    description: 'Select an unverified example, preview it, then approve it.',
    listTitle: 'Unverified Examples',
    actionLabel: 'Approve Example',
    toggleLabel: 'Switch to Unapproval'
  };
}

function applyApprovalActionButtonStyle(btn, isApproveAction) {
  if (!btn) return;
  btn.classList.remove('approve-action', 'unapprove-action');
  btn.classList.add(isApproveAction ? 'approve-action' : 'unapprove-action');
}

function resetApprovalSelectionUI() {
  const wrap = document.getElementById('approval-table-wrap');
  const thead = document.querySelector('#approval-image-table thead tr');
  const tbody = document.querySelector('#approval-image-table tbody');
  const btn = document.getElementById('approve-example-btn');
  const status = document.getElementById('approval-status');

  currentApprovalExampleId = null;
  if (wrap) wrap.classList.add('hidden');
  if (thead) thead.innerHTML = '';
  if (tbody) tbody.innerHTML = '';
  if (btn) btn.disabled = true;
  if (status) status.textContent = '';
  clearApprovalCategories();
}

function renderApprovalModeUI() {
  const cfg = getApprovalModeConfig();

  const title = document.getElementById('approval-title');
  const description = document.getElementById('approval-description');
  const listTitle = document.getElementById('approval-list-title');
  const actionBtn = document.getElementById('approve-example-btn');
  const toggleBtn = document.getElementById('approval-mode-toggle');

  if (title) title.textContent = cfg.title;
  if (description) description.textContent = cfg.description;
  if (listTitle) listTitle.textContent = cfg.listTitle;
  if (actionBtn) actionBtn.textContent = cfg.actionLabel;
  applyApprovalActionButtonStyle(actionBtn, approvalMode === 'approve');
  if (toggleBtn) toggleBtn.textContent = cfg.toggleLabel;

  resetApprovalSelectionUI();
  fetchAndRenderApprovalExamplesTable();
}

async function fetchAndRenderApprovalTable(exampleId) {
  const wrap = document.getElementById('approval-table-wrap');
  const theadRow = document.querySelector('#approval-image-table thead tr');
  const tbody = document.querySelector('#approval-image-table tbody');

  if (!wrap || !theadRow || !tbody) return;

  const { data: exMeta, error: exMetaErr } = await supabaseClient
    .from('example')
    .select('width')
    .eq('id', exampleId)
    .eq('irb_hold', false)
    .maybeSingle();

  if (exMetaErr) {
    console.error('Error loading example metadata for approval:', exMetaErr);
    return;
  }

  // No row means the example was put on hold after this list was loaded.
  if (!exMeta) {
    theadRow.innerHTML = '';
    tbody.innerHTML = '';
    wrap.classList.add('hidden');
    return;
  }

  // Audio columns via recording_session -> example
  const { data: clips, error: clipsError } = await supabaseClient
    .from('audio')
    .select(`
      id, audio_path, position,
      recording_session:recording_session!inner(example_id, irb_hold)
    `)
    .eq('recording_session.example_id', exampleId)
    .eq('recording_session.irb_hold', false)
    .order('position', { ascending: true });

  if (clipsError) {
    console.error('Error loading approval audio:', clipsError);
    return;
  }

  const { data: images, error: imgError } = await supabaseClient
    .from('image')
    .select('id, image_path, position')
    .eq('example_id', exampleId)
    .order('position', { ascending: true });

  if (imgError) {
    console.error('Error loading approval images:', imgError);
    return;
  }

  const { data: checks, error: ckErr } = await supabaseClient
    .from('checkmarks')
    .select('row_index, column_index')
    .eq('example_id', exampleId);

  if (ckErr) console.error('Error loading approval checkmarks:', ckErr);

  wrap.classList.remove('hidden');
  theadRow.innerHTML = '<th>Image</th>';
  tbody.innerHTML = '';

  const maxCheckCol = (checks || []).reduce((m, c) => Math.max(m, c.column_index || 0), 0);
  const configuredWidth = Number.isFinite(exMeta?.width) ? exMeta.width : 0;
  const maxColumns = Math.max(configuredWidth, maxCheckCol, ...(clips || []).map(c => c.position || 0), 0);

  const clipByPosition = new Map();
  (clips || []).forEach((clip) => {
    if (!clipByPosition.has(clip.position)) {
      clipByPosition.set(clip.position, clip);
    }
  });

  for (let col = 1; col <= maxColumns; col++) {
    const th = document.createElement('th');
    const clip = clipByPosition.get(col);
    if (clip) {
      const btn = document.createElement('button');
      btn.textContent = 'Play';
      btn.classList.add('custom-button');
      btn.addEventListener('click', () => new Audio(clip.audio_path).play());
      th.appendChild(btn);
    } else {
      th.textContent = `Col ${col}`;
    }
    theadRow.appendChild(th);
  }

  (images || []).forEach(img => {
    const tr = document.createElement('tr');

    const tdImg = document.createElement('td');
    const imageEl = document.createElement('img');
    imageEl.src = img.image_path;
    imageEl.style.width = '100px';
    imageEl.style.height = 'auto';
    tdImg.appendChild(imageEl);
    tr.appendChild(tdImg);

    for (let col = 1; col <= maxColumns; col++) {
      const td = document.createElement('td');
      const hasMark = (checks || []).some(c => c.row_index === img.position && c.column_index === col);
      if (hasMark) {
        const mark = document.createElement('img');
        mark.src = 'images/checkmark.png';
        mark.alt = '✔';
        mark.style.width = '20px';
        mark.style.height = '20px';
        td.appendChild(mark);
      }
      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  });
}

document.getElementById('approve-example-btn')?.addEventListener('click', async () => {
  const status = document.getElementById('approval-status');
  const wrap = document.getElementById('approval-table-wrap');
  const thead = document.querySelector('#approval-image-table thead tr');
  const tbody = document.querySelector('#approval-image-table tbody');
  const btn = document.getElementById('approve-example-btn');

  if (!currentApprovalExampleId) {
    if (status) status.textContent = 'Select an example first.';
    return;
  }

  const isUnapprove = approvalMode === 'unapprove';
  if (status) status.textContent = isUnapprove ? 'Unapproving...' : 'Approving...';

  const { error: exErr } = await supabaseClient
    .from('example')
    .update({ verification_status: !isUnapprove })
    .eq('id', currentApprovalExampleId)
    .eq('irb_hold', false);

  if (exErr) {
    console.error('Failed to approve example:', exErr);
    if (status) status.textContent = isUnapprove ? 'Failed to unapprove example.' : 'Failed to approve example.';
    return;
  }

  currentApprovalExampleId = null;
  if (btn) btn.disabled = true;
  if (wrap) wrap.classList.add('hidden');
  if (thead) thead.innerHTML = '';
  if (tbody) tbody.innerHTML = '';
  clearApprovalCategories();

  if (status) status.textContent = isUnapprove ? 'Example unapproved.' : 'Example approved.';
  await fetchAndRenderApprovalExamplesTable();
});

document.getElementById('approval-mode-toggle')?.addEventListener('click', () => {
  approvalMode = approvalMode === 'approve' ? 'unapprove' : 'approve';
  renderApprovalModeUI();
});

function recordingSessionOptionLabel(session) {
  const dt = session.created_at ? new Date(session.created_at).toLocaleString() : 'Unknown time';
  const lang = session.language || 'No language';
  const user = session.user || 'Unknown user';
  const state = session.verification_status ? 'Approved' : 'Unapproved';
  return `${dt} | ${lang} | ${user} | ${state}`;
}

function clearRecordingApprovalPreview() {
  const wrap = document.getElementById('recording-approval-preview-wrap');
  const theadRow = document.querySelector('#recording-approval-preview-table thead tr');
  const tbody = document.querySelector('#recording-approval-preview-table tbody');
  if (wrap) wrap.classList.add('hidden');
  if (theadRow) theadRow.innerHTML = '';
  if (tbody) tbody.innerHTML = '';
}

async function renderRecordingApprovalPreview(exampleId, sessionId) {
  const wrap = document.getElementById('recording-approval-preview-wrap');
  const theadRow = document.querySelector('#recording-approval-preview-table thead tr');
  const tbody = document.querySelector('#recording-approval-preview-table tbody');
  const status = document.getElementById('recording-approval-status');
  if (!wrap || !theadRow || !tbody) return;

  clearRecordingApprovalPreview();
  if (!exampleId || !sessionId) return;

  const { data: exMeta, error: exMetaErr } = await supabaseClient
    .from('example')
    .select('width, title')
    .eq('id', exampleId)
    .eq('irb_hold', false)
    .maybeSingle();
  if (exMetaErr) {
    console.error('Failed to load example metadata for recording preview:', exMetaErr);
    if (status) status.textContent = 'Failed to load preview metadata.';
    return;
  }

  // No row means the example was put on hold after the dropdown was populated.
  if (!exMeta) {
    clearRecordingApprovalPreview();
    if (status) status.textContent = 'That example is no longer available.';
    return;
  }

  const { data: clips, error: clipsErr } = await supabaseClient
    .from('audio')
    .select('id, audio_path, position, recording_session:recording_session!inner(irb_hold)')
    .eq('recording_session_id', sessionId)
    .eq('recording_session.irb_hold', false)
    .order('position', { ascending: true });
  if (clipsErr) {
    console.error('Failed to load session audio for recording preview:', clipsErr);
    if (status) status.textContent = 'Failed to load session audio.';
    return;
  }

  const { data: images, error: imgErr } = await supabaseClient
    .from('image')
    .select('id, image_path, position')
    .eq('example_id', exampleId)
    .order('position', { ascending: true });
  if (imgErr) {
    console.error('Failed to load images for recording preview:', imgErr);
    if (status) status.textContent = 'Failed to load images.';
    return;
  }

  const { data: checks, error: checksErr } = await supabaseClient
    .from('checkmarks')
    .select('row_index, column_index')
    .eq('example_id', exampleId);
  if (checksErr) {
    console.error('Failed to load checkmarks for recording preview:', checksErr);
    if (status) status.textContent = 'Failed to load checkmarks.';
    return;
  }

  const maxCheckCol = (checks || []).reduce((m, c) => Math.max(m, c.column_index || 0), 0);
  const configuredWidth = Number.isFinite(exMeta?.width) ? exMeta.width : 0;
  const maxColumns = Math.max(configuredWidth, maxCheckCol, ...(clips || []).map(c => c.position || 0), 0);

  const clipByPosition = new Map();
  (clips || []).forEach((clip) => {
    if (!clipByPosition.has(clip.position)) {
      clipByPosition.set(clip.position, clip);
    }
  });

  theadRow.innerHTML = '<th>Image</th>';
  for (let col = 1; col <= maxColumns; col++) {
    const th = document.createElement('th');
    const clip = clipByPosition.get(col);
    if (clip) {
      const btn = document.createElement('button');
      btn.textContent = 'Play';
      btn.classList.add('custom-button');
      btn.addEventListener('click', () => new Audio(clip.audio_path).play());
      th.appendChild(btn);
    } else {
      th.textContent = `Col ${col}`;
    }
    theadRow.appendChild(th);
  }

  tbody.innerHTML = '';
  (images || []).forEach((img) => {
    const tr = document.createElement('tr');

    const tdImg = document.createElement('td');
    const imageEl = document.createElement('img');
    imageEl.src = img.image_path;
    imageEl.alt = exMeta?.title || '';
    imageEl.style.width = '100px';
    imageEl.style.height = 'auto';
    tdImg.appendChild(imageEl);
    tr.appendChild(tdImg);

    for (let col = 1; col <= maxColumns; col++) {
      const td = document.createElement('td');
      const hasMark = (checks || []).some(c => c.row_index === img.position && c.column_index === col);
      if (hasMark) {
        const mark = document.createElement('img');
        mark.src = 'images/checkmark.png';
        mark.alt = '✔';
        mark.style.width = '20px';
        mark.style.height = '20px';
        td.appendChild(mark);
      }
      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  });

  wrap.classList.remove('hidden');
}

function updateRecordingSessionActionUI() {
  const select = document.getElementById('recording-session-select');
  const btn = document.getElementById('toggle-recording-session-approval-btn');
  const status = document.getElementById('recording-approval-status');
  if (!select || !btn) return;

  const selectedId = select.value || null;
  currentRecordingApprovalSessionId = selectedId;

  const session = currentRecordingApprovalSessions.find(s => s.id === selectedId) || null;
  btn.disabled = !session;
  if (!session) {
    btn.textContent = 'Approve Session';
    applyApprovalActionButtonStyle(btn, true);
    clearRecordingApprovalPreview();
    if (status) status.textContent = '';
    return;
  }

  btn.textContent = session.verification_status ? 'Unapprove Session' : 'Approve Session';
  applyApprovalActionButtonStyle(btn, !session.verification_status);
  renderRecordingApprovalPreview(currentRecordingApprovalExampleId, session.id);
}

async function fetchAndRenderRecordingApprovalSessions(exampleId) {
  const select = document.getElementById('recording-session-select');
  const btn = document.getElementById('toggle-recording-session-approval-btn');
  const status = document.getElementById('recording-approval-status');
  if (!select || !btn) return;

  select.innerHTML = '';
  select.disabled = true;
  btn.disabled = true;
  applyApprovalActionButtonStyle(btn, true);
  currentRecordingApprovalSessionId = null;
  currentRecordingApprovalSessions = [];
  clearRecordingApprovalPreview();
  if (status) status.textContent = '';

  const { data: sessions, error } = await supabaseClient
    .from('recording_session')
    .select('id, created_at, language, "user", verification_status')
    .eq('example_id', exampleId)
    .eq('irb_hold', false)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to load recording sessions:', error);
    if (status) status.textContent = 'Failed to load recording sessions.';
    return;
  }

  currentRecordingApprovalSessions = sessions || [];
  if (!currentRecordingApprovalSessions.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No recording sessions for this example';
    select.appendChild(opt);
    return;
  }

  currentRecordingApprovalSessions.forEach((session) => {
    const opt = document.createElement('option');
    opt.value = session.id;
    opt.textContent = recordingSessionOptionLabel(session);
    select.appendChild(opt);
  });

  select.disabled = false;
  select.value = currentRecordingApprovalSessions[0].id;
  updateRecordingSessionActionUI();
}

async function fetchAndRenderRecordingApprovalExamplesTable() {
  const tbody = document.querySelector('#recording-approval-examples-table tbody');
  const select = document.getElementById('recording-session-select');
  const btn = document.getElementById('toggle-recording-session-approval-btn');
  const status = document.getElementById('recording-approval-status');
  if (!tbody || !select || !btn) return;

  tbody.innerHTML = '';
  currentRecordingApprovalExampleId = null;
  currentRecordingApprovalSessionId = null;
  currentRecordingApprovalSessions = [];
  select.innerHTML = '<option value="">Select an example first</option>';
  select.disabled = true;
  btn.disabled = true;
  btn.textContent = 'Approve Session';
  applyApprovalActionButtonStyle(btn, true);
  clearRecordingApprovalPreview();
  if (status) status.textContent = '';

  const { data: examples, error } = await supabaseClient
    .from('example')
    .select('id, title, created_at')
    .eq('irb_hold', false)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to load examples for recording approval:', error);
    if (status) status.textContent = 'Failed to load examples.';
    return;
  }

  if (!examples || !examples.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 2;
    td.textContent = 'No examples found.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  examples.forEach((ex) => {
    const tr = document.createElement('tr');
    tr.style.cursor = 'pointer';

    const tdTitle = document.createElement('td');
    tdTitle.textContent = ex.title || '';
    tr.appendChild(tdTitle);

    const tdCreated = document.createElement('td');
    tdCreated.textContent = ex.created_at ? new Date(ex.created_at).toLocaleString() : '';
    tr.appendChild(tdCreated);

    tr.addEventListener('click', async () => {
      currentRecordingApprovalExampleId = ex.id;
      await fetchAndRenderRecordingApprovalSessions(ex.id);
    });

    tbody.appendChild(tr);
  });
}

document.getElementById('recording-session-select')?.addEventListener('change', () => {
  updateRecordingSessionActionUI();
});

document.getElementById('toggle-recording-session-approval-btn')?.addEventListener('click', async () => {
  const status = document.getElementById('recording-approval-status');
  const select = document.getElementById('recording-session-select');
  if (!select) return;
  const sessionId = select.value || null;
  if (!sessionId) {
    if (status) status.textContent = 'Select a recording session first.';
    return;
  }

  const session = currentRecordingApprovalSessions.find(s => s.id === sessionId);
  if (!session) {
    if (status) status.textContent = 'Session not found in current list.';
    return;
  }

  const nextStatus = !session.verification_status;
  if (status) status.textContent = nextStatus ? 'Approving session...' : 'Unapproving session...';

  const { error } = await supabaseClient
    .from('recording_session')
    .update({ verification_status: nextStatus })
    .eq('id', sessionId)
    .eq('irb_hold', false);

  if (error) {
    console.error('Failed to update session status:', error);
    if (status) status.textContent = 'Failed to update recording session.';
    return;
  }

  session.verification_status = nextStatus;
  const selectedIndex = select.selectedIndex;
  if (selectedIndex >= 0) {
    select.options[selectedIndex].textContent = recordingSessionOptionLabel(session);
  }
  updateRecordingSessionActionUI();
  if (status) status.textContent = nextStatus ? 'Recording session approved.' : 'Recording session unapproved.';
});

function updateClassViewableActionUI() {
  const btn = document.getElementById('toggle-class-viewable-btn');
  const status = document.getElementById('class-viewable-status');
  if (!btn) return;

  const ex = currentClassViewableExamples.find(e => e.id === currentClassViewableExampleId) || null;
  btn.disabled = !ex;
  if (!ex) {
    btn.textContent = 'Make Class-Viewable';
    applyApprovalActionButtonStyle(btn, true);
    if (status) status.textContent = '';
    return;
  }

  const isViewable = !!ex.class_viewable;
  btn.textContent = isViewable ? 'Make Not Class-Viewable' : 'Make Class-Viewable';
  applyApprovalActionButtonStyle(btn, !isViewable);
}

async function fetchAndRenderClassViewableExamplesTable() {
  const tbody = document.querySelector('#class-viewable-examples-table tbody');
  const status = document.getElementById('class-viewable-status');
  const btn = document.getElementById('toggle-class-viewable-btn');
  if (!tbody || !btn) return;

  tbody.innerHTML = '';
  currentClassViewableExampleId = null;
  currentClassViewableExamples = [];
  btn.disabled = true;
  btn.textContent = 'Make Class-Viewable';
  applyApprovalActionButtonStyle(btn, true);
  if (status) status.textContent = '';

  const { data: examples, error } = await supabaseClient
    .from('example')
    .select('id, title, created_at, class_viewable')
    .eq('irb_hold', false)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to load examples for class viewable tab:', error);
    if (status) status.textContent = 'Failed to load examples.';
    return;
  }

  currentClassViewableExamples = examples || [];
  if (!currentClassViewableExamples.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 3;
    td.textContent = 'No examples found.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  currentClassViewableExamples.forEach((ex) => {
    const tr = document.createElement('tr');
    tr.style.cursor = 'pointer';

    const tdTitle = document.createElement('td');
    tdTitle.textContent = ex.title || '';
    tr.appendChild(tdTitle);

    const tdCreated = document.createElement('td');
    tdCreated.textContent = ex.created_at ? new Date(ex.created_at).toLocaleString() : '';
    tr.appendChild(tdCreated);

    const tdViewable = document.createElement('td');
    tdViewable.textContent = ex.class_viewable ? 'Yes' : 'No';
    tr.appendChild(tdViewable);

    tr.addEventListener('click', () => {
      currentClassViewableExampleId = ex.id;
      updateClassViewableActionUI();
    });

    tbody.appendChild(tr);
  });
}

document.getElementById('toggle-class-viewable-btn')?.addEventListener('click', async () => {
  const btn = document.getElementById('toggle-class-viewable-btn');
  const status = document.getElementById('class-viewable-status');
  const tbody = document.querySelector('#class-viewable-examples-table tbody');
  if (!btn || !tbody) return;

  const ex = currentClassViewableExamples.find(e => e.id === currentClassViewableExampleId) || null;
  if (!ex) {
    if (status) status.textContent = 'Select an example first.';
    return;
  }

  const nextValue = !ex.class_viewable;
  if (status) status.textContent = nextValue ? 'Making class-viewable...' : 'Making not class-viewable...';

  const { error } = await supabaseClient
    .from('example')
    .update({ class_viewable: nextValue })
    .eq('id', ex.id)
    .eq('irb_hold', false);

  if (error) {
    console.error('Failed to update class_viewable:', error);
    if (status) status.textContent = 'Failed to update class-viewable status.';
    return;
  }

  ex.class_viewable = nextValue;
  if (status) status.textContent = nextValue ? 'Example is now class-viewable.' : 'Example is now not class-viewable.';

  // Re-render quickly so the "Class Viewable" column stays accurate.
  await fetchAndRenderClassViewableExamplesTable();
  currentClassViewableExampleId = ex.id;
  updateClassViewableActionUI();
});



//================================Security based on enum role

// ===== Categories tab (admins manage the list) =====

let categoriesWired = false;
let categoriesFetchId = 0; // only the latest fetch may draw the table

function wireCategoriesOnce() {
  if (categoriesWired) return;
  categoriesWired = true;

  const input = document.getElementById('new-category-input');
  document.getElementById('add-category-btn').addEventListener('click', addCategory);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addCategory();
  });
}

function setCategoriesStatus(text) {
  const status = document.getElementById('categories-status');
  if (status) status.textContent = text;
}

// Turns database refusals into something an admin can act on.
function categoryErrorMessage(error) {
  if (error?.code === '23505') return 'A category with that name already exists.';
  if (error?.code === '23514') return 'Names must be 1 to 50 characters.';
  if (error?.code === '42501') return 'Only admins can change categories.';
  return 'Something went wrong. Please try again.';
}

async function fetchAndRenderCategories() {
  const tbody = document.querySelector('#categories-table tbody');
  if (!tbody) return;
  const fetchId = ++categoriesFetchId;

  const { data: categories, error } = await supabaseClient
    .from('categories')
    .select('id, category_type')
    .order('category_type', { ascending: true });

  if (fetchId !== categoriesFetchId) return;
  tbody.innerHTML = '';

  if (error) {
    console.error('Failed to load categories:', error);
    setCategoriesStatus('Failed to load categories.');
    return;
  }

  if (!categories.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 2;
    td.textContent = 'No categories yet.';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  categories.forEach((category) => tbody.appendChild(buildCategoryRow(category)));
}

function buildCategoryRow(category) {
  const tr = document.createElement('tr');

  const tdName = document.createElement('td');
  tdName.textContent = category.category_type;
  tr.appendChild(tdName);

  const tdActions = document.createElement('td');
  const renameBtn = document.createElement('button');
  renameBtn.textContent = 'Rename';
  renameBtn.classList.add('custom-button');
  renameBtn.addEventListener('click', () => startRenameCategory(tdName, category));

  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = 'Delete';
  deleteBtn.classList.add('custom-button');
  deleteBtn.style.marginLeft = '8px';
  deleteBtn.addEventListener('click', () => deleteCategory(category));

  tdActions.appendChild(renameBtn);
  tdActions.appendChild(deleteBtn);
  tr.appendChild(tdActions);
  return tr;
}

async function addCategory() {
  if (DEMO_MODE) {
    setCategoriesStatus('Changes Not Allowed In Demo Version.');
    return;
  }
  const input = document.getElementById('new-category-input');
  const name = input.value.trim();
  if (!name) {
    setCategoriesStatus('Type a category name first.');
    return;
  }

  const { error } = await supabaseClient.from('categories').insert([{ category_type: name }]);
  if (error) {
    console.error('Failed to add category:', error);
    setCategoriesStatus(categoryErrorMessage(error));
    return;
  }

  input.value = '';
  input.focus();
  setCategoriesStatus(`Added "${name}".`);
  fetchAndRenderCategories();
}

function startRenameCategory(tdName, category) {
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 50;
  input.value = category.category_type;

  const saveBtn = document.createElement('button');
  saveBtn.textContent = 'Save';
  saveBtn.classList.add('custom-button');
  saveBtn.style.marginLeft = '8px';

  const cancelBtn = document.createElement('button');
  cancelBtn.textContent = 'Cancel';
  cancelBtn.classList.add('custom-button');
  cancelBtn.style.marginLeft = '8px';

  tdName.textContent = '';
  tdName.append(input, saveBtn, cancelBtn);
  input.focus();

  const save = () => renameCategory(category, input.value.trim());
  saveBtn.addEventListener('click', save);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') save();
    if (e.key === 'Escape') fetchAndRenderCategories();
  });
  cancelBtn.addEventListener('click', () => fetchAndRenderCategories());
}

async function renameCategory(category, newName) {
  if (DEMO_MODE) {
    setCategoriesStatus('Changes Not Allowed In Demo Version.');
    return;
  }
  if (!newName) {
    setCategoriesStatus('Type a category name first.');
    return;
  }
  if (newName === category.category_type) {
    fetchAndRenderCategories();
    return;
  }

  // A refused update reports zero rows rather than an error, so read them back.
  const { data, error } = await supabaseClient
    .from('categories')
    .update({ category_type: newName })
    .eq('id', category.id)
    .select('id');

  if (error || !data?.length) {
    console.error('Failed to rename category:', error);
    setCategoriesStatus(error ? categoryErrorMessage(error) : 'Only admins can change categories.');
    return;
  }

  setCategoriesStatus(`Renamed "${category.category_type}" to "${newName}".`);
  fetchAndRenderCategories();
}

async function deleteCategory(category) {
  if (DEMO_MODE) {
    setCategoriesStatus('Changes Not Allowed In Demo Version.');
    return;
  }
  const { count } = await supabaseClient
    .from('categories_example')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', category.id);
  const usage = count ? ` ${count} example${count === 1 ? '' : 's'} will lose this tag.` : '';
  if (!window.confirm(`Delete the category "${category.category_type}"?${usage}`)) return;

  const { data, error } = await supabaseClient
    .from('categories')
    .delete()
    .eq('id', category.id)
    .select('id');

  if (error || !data?.length) {
    console.error('Failed to delete category:', error);
    setCategoriesStatus(error ? categoryErrorMessage(error) : 'Only admins can change categories.');
    return;
  }

  setCategoriesStatus(`Deleted "${category.category_type}".`);
  fetchAndRenderCategories();
}

// Draws one toggle chip per category; selectedIds marks the ones that are on.
function renderCategoryChips(container, categories, selectedIds, onToggle, disabled = false) {
  container.innerHTML = '';
  if (!categories.length) {
    const empty = document.createElement('span');
    empty.className = 'category-chips-empty';
    empty.textContent = 'No categories yet. An admin can add them on the Create Categories tab.';
    container.appendChild(empty);
    return;
  }

  categories.forEach((category) => {
    const isOn = selectedIds.has(category.id);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = isOn ? 'category-chip selected' : 'category-chip';
    chip.textContent = category.category_type;
    chip.setAttribute('aria-pressed', String(isOn));
    chip.disabled = disabled;
    chip.addEventListener('click', () => onToggle(category.id));
    container.appendChild(chip);
  });
}

// ===== Category labels and filter on the Listen and Record example lists =====
const CATEGORY_LABEL_CAP = 3; // labels shown per example before "+N"
const listenCategoryFilter = new Set(); // category ids picked in the Listen filter
const recordCategoryFilter = new Set(); // category ids picked in the Record filter

// Loads the category list plus each example's tags, as example id -> Set of category ids.
async function loadExampleCategories(exampleIds) {
  const noTags = { data: [], error: null };
  const [list, tags] = await Promise.all([
    supabaseClient.from('categories').select('id, category_type').order('category_type', { ascending: true }),
    exampleIds.length
      ? supabaseClient.from('categories_example').select('category_id, example_id').in('example_id', exampleIds)
      : noTags,
  ]);
  if (list.error || tags.error) {
    console.error('Failed to load categories for the example list:', list.error || tags.error);
    return { categories: [], tagsByExample: new Map() };
  }

  const tagsByExample = new Map();
  tags.data.forEach((tag) => {
    if (!tagsByExample.has(tag.example_id)) tagsByExample.set(tag.example_id, new Set());
    tagsByExample.get(tag.example_id).add(tag.category_id);
  });
  return { categories: list.data, tagsByExample };
}

// An example matches only when it has every selected category. Nothing selected matches all.
function matchesAllCategories(tagIds, selectedIds) {
  for (const id of selectedIds) {
    if (!tagIds.has(id)) return false;
  }
  return true;
}

// Adds an example's category labels under its title, capped with "+N" for the rest.
function renderCategoryLabels(cell, categories, tagIds) {
  const names = categories.filter((c) => tagIds.has(c.id)).map((c) => c.category_type);
  if (!names.length) return;

  const wrap = document.createElement('div');
  wrap.className = 'category-labels';
  names.slice(0, CATEGORY_LABEL_CAP).forEach((name) => {
    const label = document.createElement('span');
    label.className = 'category-label';
    label.textContent = name;
    wrap.appendChild(label);
  });

  const hidden = names.slice(CATEGORY_LABEL_CAP);
  if (hidden.length) {
    const more = document.createElement('span');
    more.className = 'category-label more';
    more.textContent = `+${hidden.length}`;
    more.title = hidden.join(', ');
    wrap.appendChild(more);
  }
  cell.appendChild(wrap);
}

// Draws the filter chips and shows only rows whose example has every picked category.
// rows is a list of { tr, tagIds }; noMatchRow appears when the filter hides them all.
function setUpCategoryFilter(wrapId, chipsId, categories, selectedIds, rows, noMatchRow) {
  const wrap = document.getElementById(wrapId);
  const chips = document.getElementById(chipsId);
  if (!wrap || !chips) return;

  // Forget picks for categories an admin has since deleted.
  const known = new Set(categories.map((c) => c.id));
  selectedIds.forEach((id) => { if (!known.has(id)) selectedIds.delete(id); });

  wrap.style.display = categories.length && rows.length ? '' : 'none';

  const apply = () => {
    let shown = 0;
    rows.forEach(({ tr, tagIds }) => {
      const matches = matchesAllCategories(tagIds, selectedIds);
      tr.style.display = matches ? '' : 'none';
      if (matches) shown++;
    });
    noMatchRow.style.display = rows.length && !shown ? '' : 'none';
    renderCategoryChips(chips, categories, selectedIds, (id) => {
      if (selectedIds.has(id)) selectedIds.delete(id);
      else selectedIds.add(id);
      apply();
    });
  };
  apply();
}

// A hidden table row that says no example has all the picked categories.
function buildNoMatchRow(columnCount) {
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  td.colSpan = columnCount;
  td.textContent = 'No examples have all of the selected categories.';
  tr.appendChild(td);
  tr.style.display = 'none';
  return tr;
}

let approvalCategoriesFetchId = 0; // only chips for the latest selection may draw

function clearApprovalCategories() {
  approvalCategoriesFetchId++;
  const container = document.getElementById('approval-categories');
  if (container) container.innerHTML = '';
}

async function renderApprovalCategories(exampleId) {
  const container = document.getElementById('approval-categories');
  const status = document.getElementById('approval-status');
  if (!container || exampleId !== currentApprovalExampleId) return;
  const fetchId = ++approvalCategoriesFetchId;
  // Chips may only ever show, and change, the example that is selected now.
  const stillSelected = () => fetchId === approvalCategoriesFetchId && exampleId === currentApprovalExampleId;

  const [list, tags] = await Promise.all([
    supabaseClient.from('categories').select('id, category_type').order('category_type', { ascending: true }),
    supabaseClient.from('categories_example').select('category_id').eq('example_id', exampleId),
  ]);
  if (!stillSelected()) return;

  if (list.error || tags.error) {
    console.error('Failed to load categories for approval:', list.error || tags.error);
    container.textContent = 'Categories could not be loaded.';
    return;
  }

  let selected = new Set(tags.data.map((t) => t.category_id));
  const draw = (saving) => renderCategoryChips(container, list.data, selected, async (id) => {
    if (DEMO_MODE) {
      if (status) status.textContent = 'Changes Not Allowed In Demo Version.';
      return;
    }
    if (!stillSelected()) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);

    draw(true);
    const { error } = await supabaseClient
      .rpc('set_example_categories', { p_example_id: exampleId, p_category_ids: [...next] });
    if (!stillSelected()) return;

    if (error) {
      console.error('Failed to update categories:', error);
      if (status) status.textContent = 'Failed to update categories.';
    } else {
      selected = next;
      if (status) status.textContent = 'Categories updated.';
    }
    draw(false);
  }, saving);
  draw(false);
}

let tagExamplesFetchId = 0;
const pendingTagExampleSaves = new Set();

async function fetchAllTagExampleRows(query) {
  const data = [];
  for (let from = 0; ; from += 1000) {
    const page = await query.range(from, from + 999);
    if (page.error) throw page.error;
    data.push(...page.data);
    if (page.data.length < 1000) return { data, error: null };
  }
}

async function fetchAndRenderTagExamples() {
  const tbody = document.querySelector('#tag-examples-table tbody');
  const status = document.getElementById('tag-examples-status');
  if (!tbody) return;
  const fetchId = ++tagExamplesFetchId;
  const stillCurrent = () => fetchId === tagExamplesFetchId;
  tbody.innerHTML = '';
  if (status) status.textContent = '';

  try {
    while (pendingTagExampleSaves.size) {
      await Promise.allSettled([...pendingTagExampleSaves]);
    }
    if (!stillCurrent()) return;
    const [examples, categories, tags] = await Promise.all([
      fetchAllTagExampleRows(supabaseClient.from('example').select('id, title, user, verification_status, irb_hold').order('title', { ascending: true }).order('id', { ascending: true })),
      supabaseClient.from('categories').select('id, category_type').order('category_type', { ascending: true }),
      fetchAllTagExampleRows(supabaseClient.from('categories_example').select('example_id, category_id').order('id', { ascending: true })),
    ]);
    if (!stillCurrent()) return;
    if (examples.error || categories.error || tags.error) {
      throw examples.error || categories.error || tags.error;
    }

    if (!examples.data.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.textContent = 'No examples yet.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    const tagsByExample = new Map();
    tags.data.forEach((tag) => {
      if (!tagsByExample.has(tag.example_id)) tagsByExample.set(tag.example_id, new Set());
      tagsByExample.get(tag.example_id).add(tag.category_id);
    });
    examples.data.sort((a, b) => (a.title || '').localeCompare(b.title || '')).forEach((example) => {
      const tr = document.createElement('tr');
      const exampleStatus = example.irb_hold ? 'Held' : example.verification_status ? 'Approved' : 'Awaiting approval';
      [example.title, example.user, exampleStatus].forEach((text) => {
        const td = document.createElement('td');
        td.textContent = text || '';
        tr.appendChild(td);
      });
      const chips = document.createElement('td');
      tr.appendChild(chips);
      tbody.appendChild(tr);
      let selected = tagsByExample.get(example.id) || new Set();
      let saving = false;
      const draw = () => renderCategoryChips(chips, categories.data, selected, async (id) => {
        if (!stillCurrent() || saving) return;
        if (status) status.textContent = '';
        if (DEMO_MODE) {
          if (status) status.textContent = 'Changes Not Allowed In Demo Version.';
          return;
        }
        const previous = selected;
        selected = new Set(selected);
        if (selected.has(id)) selected.delete(id);
        else selected.add(id);
        saving = true;
        draw();
        let pendingSave;
        try {
          pendingSave = Promise.resolve(supabaseClient.rpc('set_example_categories', {
            p_example_id: example.id, p_category_ids: [...selected],
          }));
          pendingTagExampleSaves.add(pendingSave);
          const { error } = await pendingSave;
          if (error) throw error;
          if (stillCurrent() && status && !status.textContent.includes('Failed')) {
            status.textContent = 'Categories updated.';
          }
        } catch (error) {
          selected = previous;
          console.error('Failed to update categories:', error);
          if (stillCurrent() && status) status.textContent = `Failed to update categories for ${example.title}.`;
        } finally {
          pendingTagExampleSaves.delete(pendingSave);
          saving = false;
          if (stillCurrent()) draw();
        }
      }, saving);
      draw();
    });
  } catch (error) {
    if (!stillCurrent()) return;
    tbody.innerHTML = '';
    console.error('Failed to load examples for tagging:', error);
    if (status) status.textContent = 'Failed to load examples for tagging.';
  }
}

function applyRoleVisibility() {
  const role = currentRole || 'viewer';
  console.log('applyRoleVisibility – active role:', role);

  let allowedTabs;
  if (role === 'admin') {
    allowedTabs = ['tab1', 'tab2', 'tab3', 'tab4', 'tab5', 'tab6', 'tab7', 'tab8', 'tab9'];
  } else if (role === 'creator') {
    allowedTabs = ['tab1', 'tab2', 'tab3', 'tab4'];
  } else if (role === 'recorder') {
    allowedTabs = ['tab1', 'tab2', 'tab3'];
  } else {
    // default: viewer
    allowedTabs = ['tab1', 'tab2'];
  }

  ALL_TABS.forEach((tabId) => {
    const btn = document.getElementById(`${tabId}-btn`);
    const content = document.getElementById(tabId);
    const isAllowed = allowedTabs.includes(tabId);

    if (btn) {
      btn.style.display = isAllowed ? 'inline-block' : 'none';
    }

    if (content) {
      // Remove active class if not allowed
      if (!isAllowed) {
        content.classList.remove('active');
        content.style.display = 'none';
      } else {
        // We'll re-activate one allowed tab below
        if (!content.classList.contains('active')) {
          content.style.display = 'none';
        }
      }
    }
  });

  // Ensure there is exactly one active, allowed tab
  let activeAllowed = allowedTabs.find((tabId) => {
    const content = document.getElementById(tabId);
    return content && content.classList.contains('active');
  });

  if (!activeAllowed) {
    // default to the first allowed tab
    activeAllowed = allowedTabs[0];
  }

  const activeBtn = document.getElementById(`${activeAllowed}-btn`);
  openTab(activeAllowed, activeBtn);

  // Listen nested tabs visibility by role
  const subtabBBtn = document.getElementById('subtabB-btn'); // Images
  const subtabCBtn = document.getElementById('subtabC-btn'); // Transcriptions

  if (role === 'student') {
    if (subtabCBtn) subtabCBtn.style.display = 'none';
    if (subtabBBtn) subtabBBtn.style.display = 'inline-block';
    if (subtabBBtn) openNestedTab('subtabB', subtabBBtn, 'tab2'); // force Images
  } else {
    if (subtabCBtn) subtabCBtn.style.display = 'inline-block';
    if (subtabBBtn) subtabBBtn.style.display = 'inline-block';
  }

}

// ===== Creator consent (creators agree once before the Create Example wizard) =====
const CREATOR_CONSENT_FORM_VERSION = 'irb-2026-11-09';
const CREATOR_CONSENT_BOXES = [
  { key: 'age_18_or_older', label: 'I am age 18 or older.' },
  { key: 'read_and_understood', label: 'I have read and understand the information about creating tables above.' },
  { key: 'agrees_to_participate', label: 'I want to participate in this research and construct tables for the EarthLinguist app.' },
];
const CREATOR_CONSENT_DECLINED_MESSAGE = 'Sorry, we cannot let you create without consent.';

let creatorConsentConfirmedFor = null; // user id whose consent was confirmed this page load
let creatorConsentCheckNumber = 0;     // only the latest check may change the screen
let creatorConsentButtonsWired = false;
let creatorConsentSaving = false;

function setCreatorConsentView(showWizard, showConsentPage) {
  document.getElementById('a-wizard').style.display = showWizard ? '' : 'none';
  document.getElementById('creator-consent-page').style.display = showConsentPage ? '' : 'none';
  // The message sits outside the page, so clear it once the wizard takes over.
  if (showWizard) setCreatorConsentMessage('');
}

function setCreatorConsentMessage(text) {
  document.getElementById('creator-consent-message').textContent = text;
}

function wireCreatorConsentButtonsOnce() {
  if (creatorConsentButtonsWired) return;
  creatorConsentButtonsWired = true;
  document.getElementById('creator-consent-submit').addEventListener('click', submitCreatorConsent);
  document.getElementById('creator-consent-decline').addEventListener('click', declineCreatorConsent);
}

// Fresh, unticked checkboxes with both buttons ready.
function renderCreatorConsentForm() {
  const boxesEl = document.getElementById('creator-consent-boxes');
  boxesEl.replaceChildren();
  for (const box of CREATOR_CONSENT_BOXES) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = false;
    input.setAttribute('data-key', box.key);
    const label = document.createElement('label');
    label.append(input, ' ' + box.label);
    const row = document.createElement('div');
    row.appendChild(label);
    boxesEl.appendChild(row);
  }
  boxesEl.style.display = '';

  const submitBtn = document.getElementById('creator-consent-submit');
  const declineBtn = document.getElementById('creator-consent-decline');
  submitBtn.style.display = '';
  declineBtn.style.display = '';
  submitBtn.disabled = false;
  declineBtn.disabled = false;
  setCreatorConsentMessage('');
}

async function openCreateExampleTab() {
  wireCreatorConsentButtonsOnce();
  const checkNumber = ++creatorConsentCheckNumber;

  if (DEMO_MODE || currentRole === 'admin') {
    setCreatorConsentView(true, false);
    return;
  }
  if (creatorConsentConfirmedFor !== null && creatorConsentConfirmedFor === currentUserId) {
    setCreatorConsentView(true, false);
    return;
  }

  setCreatorConsentView(false, false);
  setCreatorConsentMessage('');
  const userId = currentUserId;
  const { data, error } = await supabaseClient
    .from('creator_consent')
    .select('id')
    .eq('user_id', userId)
    .eq('form_version', CREATOR_CONSENT_FORM_VERSION)
    .limit(1);

  if (checkNumber !== creatorConsentCheckNumber) return;

  if (error) {
    console.error('creator consent check failed:', error);
    setCreatorConsentView(false, false);
    setCreatorConsentMessage('Could not check consent. Please try again.');
    return;
  }
  if (data && data.length > 0) {
    creatorConsentConfirmedFor = userId;
    setCreatorConsentView(true, false);
    return;
  }
  renderCreatorConsentForm();
  setCreatorConsentView(false, true);
}

async function submitCreatorConsent() {
  if (DEMO_MODE || creatorConsentSaving) return;

  const inputs = document.getElementById('creator-consent-boxes').querySelectorAll('input[type="checkbox"]');
  const answers = {};
  for (const box of CREATOR_CONSENT_BOXES) {
    const input = Array.from(inputs).find(i => i.getAttribute('data-key') === box.key);
    if (!input || !input.checked) {
      setCreatorConsentMessage('Please tick every box to give consent.');
      return;
    }
    answers[box.key] = true;
  }

  const submitBtn = document.getElementById('creator-consent-submit');
  creatorConsentSaving = true;
  submitBtn.disabled = true;
  setCreatorConsentMessage('Saving...');

  const userId = currentUserId;
  const row = { user_id: userId, form_version: CREATOR_CONSENT_FORM_VERSION, answers };
  const { error } = await supabaseClient.from('creator_consent').insert(row);
  creatorConsentSaving = false;

  // 23505 means a consent row already exists, which counts as consented.
  if (!error || error.code === '23505') {
    creatorConsentCheckNumber++; // older in-flight checks must not re-show the form
    creatorConsentConfirmedFor = userId;
    setCreatorConsentView(true, false);
    return;
  }
  console.error('creator consent save failed:', error);
  setCreatorConsentMessage('Could not save your consent. Please try again.');
  submitBtn.disabled = false;
}

function declineCreatorConsent() {
  document.getElementById('creator-consent-boxes').style.display = 'none';
  document.getElementById('creator-consent-submit').style.display = 'none';
  document.getElementById('creator-consent-decline').style.display = 'none';
  setCreatorConsentMessage(CREATOR_CONSENT_DECLINED_MESSAGE);
  setCreatorConsentView(false, true);
}
// ===== End creator consent

// ===== Recording consent (asked before the Record wizard) =====
const RECORDING_CONSENT_FORM_VERSION = 'irb-2026-11-09';
const RECORDING_CONSENT_BOXES = [
  { key: 'age_18_or_older', label: 'I am age 18 or older.' },
  { key: 'read_and_understood', label: 'I have read and understand the information above.' },
  { key: 'agrees_to_participate', label: 'I want to participate in this research and record native-language descriptions for the EarthLinguist app.' },
];
const RECORDING_CONSENT_DECLINED_MESSAGE = 'Sorry, we cannot let you record without consent.';
const RECORDING_CONSENT_MISSING_MESSAGE =
  'Consent for the person being recorded is missing. Please choose who you are recording again.';
const RECORDING_MODE_MISSING_MESSAGE = 'Please choose who you are recording first.';

let recordingMode = null;          // null, 'self' or 'other'
let recordingModeFor = null;       // user id that chose the current mode
let pendingOtherConsent = null;    // { subjectName, answers } until the session is saved
let recordingConsentFlow = null;   // which flow the shown form belongs to: 'self' or 'other'
let recordingConsentConfirmedFor = null; // user id whose self consent was confirmed this page load
let recordingConsentCheckNumber = 0;     // only the latest check may change the screen
let recordingConsentButtonsWired = false;
let recordingConsentSaving = false;

// view is 'wizard', 'mode', 'form' or 'none'.
function setRecordingView(view) {
  document.getElementById('record-wizard').style.display = view === 'wizard' ? '' : 'none';
  document.getElementById('recording-mode-page').style.display = view === 'mode' ? '' : 'none';
  document.getElementById('recording-consent-page').style.display = view === 'form' ? '' : 'none';
  const showChange = view === 'wizard' && !DEMO_MODE;
  document.getElementById('recording-mode-change').style.display = showChange ? '' : 'none';
  if (view === 'wizard' || view === 'mode') setRecordingConsentMessage('');
}

function setRecordingConsentMessage(text) {
  document.getElementById('recording-consent-message').textContent = text;
}

function wireRecordingConsentButtonsOnce() {
  if (recordingConsentButtonsWired) return;
  recordingConsentButtonsWired = true;
  document.getElementById('recording-mode-self').addEventListener('click', () => chooseRecordingMode('self'));
  document.getElementById('recording-mode-other').addEventListener('click', () => chooseRecordingMode('other'));
  document.getElementById('recording-consent-submit').addEventListener('click', submitRecordingConsent);
  document.getElementById('recording-consent-decline').addEventListener('click', declineRecordingConsent);
  document.getElementById('recording-mode-change').addEventListener('click', changeRecordingMode);
}

function setRecordingMode(mode) {
  recordingMode = mode;
  recordingModeFor = mode === null ? null : currentUserId;
}

// Forgets the chosen mode and any unsaved someone-else consent, and
// stops older self checks from changing the screen.
function resetRecordingChoice() {
  recordingConsentCheckNumber++;
  setRecordingMode(null);
  pendingOtherConsent = null;
  recordingConsentFlow = null;
}

// Fresh, unticked checkboxes with both buttons ready. The name field shows only for 'other'.
function renderRecordingConsentForm(flow) {
  recordingConsentFlow = flow;
  const boxesEl = document.getElementById('recording-consent-boxes');
  boxesEl.replaceChildren();
  for (const box of RECORDING_CONSENT_BOXES) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = false;
    input.setAttribute('data-key', box.key);
    const label = document.createElement('label');
    label.append(input, ' ' + box.label);
    const row = document.createElement('div');
    row.appendChild(label);
    boxesEl.appendChild(row);
  }
  boxesEl.style.display = '';

  document.getElementById('recording-subject-name').value = '';
  document.getElementById('recording-subject-wrap').style.display = flow === 'other' ? '' : 'none';

  const submitBtn = document.getElementById('recording-consent-submit');
  const declineBtn = document.getElementById('recording-consent-decline');
  submitBtn.style.display = '';
  declineBtn.style.display = '';
  submitBtn.disabled = false;
  declineBtn.disabled = false;
  setRecordingConsentMessage('');
  setRecordingView('form');
}

function openRecordTab() {
  wireRecordingConsentButtonsOnce();
  if (DEMO_MODE) {
    setRecordingView('wizard');
    return;
  }
  const sameUser = recordingModeFor !== null && recordingModeFor === currentUserId;
  const selfReady = recordingMode === 'self' && sameUser
    && (currentRole === 'admin' || recordingConsentConfirmedFor === currentUserId);
  const otherReady = recordingMode === 'other' && sameUser && pendingOtherConsent !== null;
  if (selfReady || otherReady) {
    setRecordingView('wizard');
    return;
  }
  resetRecordingChoice();
  setRecordingView('mode');
}

async function chooseRecordingMode(mode) {
  if (DEMO_MODE) {
    setRecordingView('wizard');
    return;
  }
  resetRecordingChoice();
  const checkNumber = recordingConsentCheckNumber;

  if (mode === 'other') {
    renderRecordingConsentForm('other');
    return;
  }

  const userId = currentUserId;
  if (currentRole === 'admin' || (recordingConsentConfirmedFor !== null && recordingConsentConfirmedFor === userId)) {
    setRecordingMode('self');
    setRecordingView('wizard');
    return;
  }

  setRecordingView('none');
  setRecordingConsentMessage('');
  const { data, error } = await supabaseClient
    .from('recording_consent')
    .select('id')
    .eq('user_id', userId)
    .eq('form_version', RECORDING_CONSENT_FORM_VERSION)
    .is('subject_name', null)
    .limit(1);

  if (checkNumber !== recordingConsentCheckNumber) return;

  if (error) {
    console.error('recording consent check failed:', error);
    setRecordingView('none');
    setRecordingConsentMessage('Could not check consent. Please try again.');
    return;
  }
  if (data && data.length > 0) {
    recordingConsentConfirmedFor = userId;
    setRecordingMode('self');
    setRecordingView('wizard');
    return;
  }
  renderRecordingConsentForm('self');
}

async function submitRecordingConsent() {
  if (DEMO_MODE || recordingConsentSaving) return;

  const inputs = document.getElementById('recording-consent-boxes').querySelectorAll('input[type="checkbox"]');
  const answers = {};
  for (const box of RECORDING_CONSENT_BOXES) {
    const input = Array.from(inputs).find(i => i.getAttribute('data-key') === box.key);
    if (!input || !input.checked) {
      setRecordingConsentMessage('Please tick every box to give consent.');
      return;
    }
    answers[box.key] = true;
  }

  // Someone else: nothing is saved now; the consent is saved with the session.
  if (recordingConsentFlow === 'other') {
    const subjectName = document.getElementById('recording-subject-name').value.trim();
    if (subjectName === '') {
      setRecordingConsentMessage('Please enter the name of the person being recorded.');
      return;
    }
    recordingConsentCheckNumber++;
    pendingOtherConsent = { subjectName, answers };
    setRecordingMode('other');
    setRecordingView('wizard');
    return;
  }
  if (recordingConsentFlow !== 'self') return;

  const submitBtn = document.getElementById('recording-consent-submit');
  recordingConsentSaving = true;
  submitBtn.disabled = true;
  setRecordingConsentMessage('Saving...');

  const userId = currentUserId;
  const row = { user_id: userId, form_version: RECORDING_CONSENT_FORM_VERSION, answers };
  const { error } = await supabaseClient.from('recording_consent').insert(row);
  recordingConsentSaving = false;

  // 23505 means a self consent row already exists, which counts as consented.
  if (!error || error.code === '23505') {
    recordingConsentCheckNumber++; // older in-flight checks must not re-show the form
    recordingConsentConfirmedFor = userId;
    setRecordingMode('self');
    setRecordingView('wizard');
    return;
  }
  console.error('recording consent save failed:', error);
  setRecordingConsentMessage('Could not save your consent. Please try again.');
  submitBtn.disabled = false;
}

function declineRecordingConsent() {
  resetRecordingChoice();
  document.getElementById('recording-consent-boxes').style.display = 'none';
  document.getElementById('recording-subject-wrap').style.display = 'none';
  document.getElementById('recording-consent-submit').style.display = 'none';
  document.getElementById('recording-consent-decline').style.display = 'none';
  setRecordingView('form');
  setRecordingConsentMessage(RECORDING_CONSENT_DECLINED_MESSAGE);
}

// Back to the mode choice. A cached self consent stays cached.
function changeRecordingMode() {
  resetRecordingChoice();
  setRecordingView('mode');
}

// Someone else: the consent row and the session are saved together in one call.
async function insertRecordingSession(row) {
  if (recordingMode === 'other') {
    if (pendingOtherConsent === null) {
      return { error: { message: RECORDING_CONSENT_MISSING_MESSAGE } };
    }
    const { error } = await supabaseClient.rpc('submit_recording_session_for_other', {
      p_session_id: row.id,
      p_example_id: row.example_id,
      p_language: row.language,
      p_user: row.user,
      p_subject_name: pendingOtherConsent.subjectName,
      p_form_version: RECORDING_CONSENT_FORM_VERSION,
      p_answers: pendingOtherConsent.answers,
    });
    return { error: error || null };
  }
  if (recordingMode === null && currentRole !== 'admin') {
    return { error: { message: RECORDING_MODE_MISSING_MESSAGE } };
  }
  const { error } = await supabaseClient.from('recording_session').insert([row]);
  return { error: error || null };
}

// A someone-else consent covers one session, so the next recording asks again.
function finishRecordingSubmission() {
  if (recordingMode !== 'other') return;
  resetRecordingChoice();
  setRecordingView('mode');
}
// ===== End recording consent
