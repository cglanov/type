const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwrM6WVBBfHqpRBtfmUPgZS67stJyUkMSbQkP6zWF5RjytAzVNkZA1NvvZHQWudmbT1/exec';
const LS_TEACHER_KEY = 'typing_app_selected_teacher';
const LS_ROSTER_CACHE = 'typing_app_roster_cache';

const state = {
  students: [],
  mode: 'guest', // 'account' | 'guest'
  selectedTeacher: localStorage.getItem(LS_TEACHER_KEY) || '',
  currentStudent: null,
  levelIndex: 0, // 0-based level index (Col E)
  lowercaseKeys: true,
  handsHidden: false,

  // Active gameplay state
  prompts: [],
  promptIdx: 0,
  charIdx: 0,
  wrongTail: '', // Used in Level 9 for red trailing letters to backspace
  mistakes: 0,
  correctStrokes: 0,
  activeElapsedMs: 0,
  lastResumeTimestamp: null,
  isPaused: true,
  hintTimerId: null,
  fingerTimerId: null,
  hudTimerId: null,
  demoIntervalId: null,

  // Measured hand-to-keyboard coordinate frames
  handLayouts: {
    left: null,
    right: null
  }
};

/* ==========================================================================
   16-LEVEL CURRICULUM
   ========================================================================== */
const HOME_LETTERS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'];
const TOP_LETTERS = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const BOTTOM_LETTERS = ['z', 'x', 'c', 'v', 'b', 'n', 'm'];

const HOME_CVC = ['sad', 'dog', 'fad', 'gas', 'had', 'lad', 'sag', 'lag', 'hag'];
const HOME_TOP_CVC = [
  'top', 'pot', 'hot', 'dot', 'rot', 'lot', 'got', 'pet', 'set', 'red',
  'fed', 'led', 'wet', 'jet', 'sit', 'fit', 'hit', 'kit', 'lit', 'pit',
  'rip', 'tip', 'lip', 'sip', 'hip', 'rat', 'hat', 'sat', 'pat', 'fat'
];
const ALL_CVC = [
  'cat', 'bat', 'map', 'sun', 'run', 'fun', 'bug', 'rug', 'cup', 'box',
  'fox', 'van', 'jam', 'zip', 'web', 'net', 'pen', 'cub', 'mud', 'fin',
  'win', 'big', 'pig', 'dog'
];
const WORDS_4_TO_6 = [
  'planet', 'school', 'friend', 'garden', 'summer', 'winter', 'rocket',
  'tiger', 'apple', 'pencil', 'cloud', 'bridge', 'castle', 'music',
  'forest', 'silver', 'bright', 'market', 'button', 'flower'
];
const WORD_COMBOS = [
  'a red fox', 'my blue hat', 'big green tree', 'fast race car',
  'sunny warm day', 'happy small dog', 'bright gold star',
  'cold ice water', 'read a book', 'jump up high', 'two cute cats',
  'sweet red apple'
];
const BASE_PROPER_NOUNS = [
  'Boston', 'Hartford', 'Texas', 'Florida', 'Canada', 'London',
  'Paris', 'Africa', 'Maya', 'Liam', 'Noah', 'Emma', 'Sofia', 'Lucas'
];
const PERIOD_SENTENCES = [
  'The dog runs fast.',
  'My cat likes milk.',
  'We read good books.',
  'Birds fly up high.',
  'The sun is bright.',
  'I like to learn.',
  'Frogs jump in ponds.',
  'Stars shine at night.'
];
const COMMA_SENTENCES = [
  'I like apples, pears, and plums.',
  'Yes, we can go outside.',
  'First, wash your hands.',
  'Red, blue, and green are bright.',
  'After lunch, we read books.',
  'Mom, Dad, and I went hiking.'
];
const QUESTION_SENTENCES = [
  'Where is my hat?',
  'Can we play now?',
  'What time is it?',
  'Do you like dogs?',
  'Who has the ball?',
  'Is the sky blue?',
  'How are you today?',
  'May I read next?'
];
const EXCLAMATION_SENTENCES = [
  'Watch out for ice!',
  'What a great job!',
  'Happy birthday to you!',
  'We won the game!',
  'Look at that star!',
  'Way to go team!',
  'That puppy is cute!',
  'You did it!'
];
const APOSTROPHE_SENTENCES = [
  "It's a sunny day today.",
  "Don't forget your hat!",
  "That is Maya's red bike.",
  "We're going to the park.",
  "Liam's dog loves to run.",
  "I can't wait to read!",
  "She's my best friend.",
  "Where's the cat's toy?"
];
const QUOTATION_SENTENCES = [
  'Mom said, "Time for lunch."',
  '"Look at that star!" said Mia.',
  '"Where is my hat?" asked Sam.',
  'Dad said, "Great job today!"',
  '"Let\'s play a game," said Leo.',
  '"I love reading," said Emma.',
  'Noah asked, "Can I help you?"',
  '"We won the game!" she cheered.'
];

const LEVELS = [
  {
    name: 'Home Row Letters',
    banner: 'Keep your fingers resting on the home keys and type each letter.',
    visibleRows: ['home'],
    maxMistakes: 3,
    maxAvgSecPerStroke: 4.5,
    buildPrompts: () => pickRandom(HOME_LETTERS, 16)
  },
  {
    name: 'Home Row Words',
    banner: 'Type each home-row word.',
    visibleRows: ['home'],
    maxMistakes: 4,
    maxAvgSecPerStroke: 4.3,
    buildPrompts: () => shuffle([...HOME_CVC, ...pickRandom(HOME_CVC, 3)])
  },
  {
    name: 'Home + Top Row Letters',
    banner: 'Reach up to the top row and return your fingers to the home row.',
    visibleRows: ['home', 'top'],
    maxMistakes: 4,
    maxAvgSecPerStroke: 4.3,
    buildPrompts: () => pickRandom([...HOME_LETTERS, ...TOP_LETTERS], 18)
  },
  {
    name: 'Home + Top Row Words',
    banner: 'Type short words using the home row and top row.',
    visibleRows: ['home', 'top'],
    maxMistakes: 5,
    maxAvgSecPerStroke: 4.1,
    buildPrompts: () => pickRandom(HOME_TOP_CVC, 12)
  },
  {
    name: 'All Three Rows: Letters',
    banner: 'Practice letters from the top, home, and bottom rows.',
    visibleRows: ['home', 'top', 'bottom'],
    maxMistakes: 5,
    maxAvgSecPerStroke: 4.1,
    buildPrompts: () => pickRandom([...HOME_LETTERS, ...TOP_LETTERS, ...BOTTOM_LETTERS], 20)
  },
  {
    name: 'All Three Rows: CVC Words',
    banner: 'Type 3-letter words using all three rows.',
    visibleRows: ['home', 'top', 'bottom'],
    maxMistakes: 5,
    maxAvgSecPerStroke: 4.0,
    buildPrompts: () => pickRandom(ALL_CVC, 12)
  },
  {
    name: '4 to 6 Letter Words',
    banner: 'Type longer 4 to 6 letter words smoothly.',
    visibleRows: ['home', 'top', 'bottom'],
    maxMistakes: 6,
    maxAvgSecPerStroke: 3.9,
    buildPrompts: () => pickRandom(WORDS_4_TO_6, 10)
  },
  {
    name: 'The Space Key',
    banner: 'Use your thumb on the Spacebar between words.',
    visibleRows: ['home', 'top', 'bottom', 'space'],
    maxMistakes: 6,
    maxAvgSecPerStroke: 4.0,
    popup: {
      title: 'Meet the Space Key!',
      text: 'The long bar at the bottom of your keyboard is the Space key. Tap it once with your thumb to put a space between words.',
      demoType: 'space'
    },
    buildPrompts: () => pickRandom(WORD_COMBOS, 7)
  },
  {
    name: 'Fixing Mistakes with Backspace',
    banner: 'Press Backspace to erase the red letters, then type the right ones!',
    visibleRows: ['home', 'top', 'bottom', 'number', 'space'],
    maxMistakes: 5,
    maxAvgSecPerStroke: 4.4,
    isBackspaceLevel: true,
    popup: {
      title: 'Meet the Backspace Key!',
      text: 'Look at the top-right corner of the keyboard to find Backspace. Pressing Backspace erases the letter to the left so you can fix mistakes!',
      demoType: 'backspace'
    },
    buildPrompts: () => {
      const words = pickRandom(WORDS_4_TO_6.filter(w => w.length >= 5), 8);
      const decoys = ['x', 'z', 'q', 'k', 'm', 'p'];
      return words.map(word => {
        const stem = word.slice(0, -2);
        const bad1 = decoys.find(c => c !== word[word.length - 2]) || 'x';
        const bad2 = decoys.find(c => c !== word[word.length - 1] && c !== bad1) || 'z';
        return {
          target: word,
          initialTypedCount: stem.length,
          wrongTail: bad1 + bad2
        };
      });
    }
  },
  {
    name: 'Shift & Proper Nouns',
    banner: 'Hold Shift to capitalize the first letter of each name or place.',
    visibleRows: ['home', 'top', 'bottom', 'number', 'space'],
    maxMistakes: 6,
    maxAvgSecPerStroke: 4.4,
    popup: {
      title: 'Capital Letters & The Shift Key',
      text: 'Capital letters belong at the beginning of names of people and places. Hold down a Shift key while pressing the first letter to make it a capital letter!',
      demoType: 'shift'
    },
    buildPrompts: () => buildProperNounPrompts()
  },
  {
    name: 'Sentences & Periods',
    banner: 'Start each sentence with a capital letter and end with a period (.).',
    visibleRows: ['home', 'top', 'bottom', 'number', 'space'],
    maxMistakes: 7,
    maxAvgSecPerStroke: 4.4,
    popup: {
      title: 'Starting & Ending Sentences',
      text: 'Capital letters also belong at the very beginning of every sentence, and sentences end with a period. Find the period key on the bottom row to the right of M.',
      demoType: 'period'
    },
    buildPrompts: () => pickRandom(PERIOD_SENTENCES, 6)
  },
  {
    name: 'Using Commas',
    banner: 'Press the comma key (,) for short pauses inside a sentence.',
    visibleRows: ['home', 'top', 'bottom', 'number', 'space'],
    maxMistakes: 8,
    maxAvgSecPerStroke: 4.6,
    popup: {
      title: 'Pausing with Commas (,)',
      text: 'A comma shows a quick pause between items in a list or parts of a sentence. Find the comma key right next to M on the bottom row!',
      demoType: 'comma'
    },
    buildPrompts: () => pickRandom(COMMA_SENTENCES, 5)
  },
  {
    name: 'Question Marks',
    banner: 'Hold Shift + ? to type a question mark (?) at the end.',
    visibleRows: ['home', 'top', 'bottom', 'number', 'space'],
    maxMistakes: 7,
    maxAvgSecPerStroke: 4.6,
    popup: {
      title: 'Asking Questions with ?',
      text: 'Questions end with a question mark. Hold down the Shift key and press the question mark key on the bottom right to type a question mark!',
      demoType: 'question'
    },
    buildPrompts: () => pickRandom(QUESTION_SENTENCES, 6)
  },
  {
    name: 'Exclamation Points',
    banner: 'Hold Shift + 1 to type an exclamation point (!).',
    visibleRows: ['home', 'top', 'bottom', 'number', 'space'],
    maxMistakes: 7,
    maxAvgSecPerStroke: 4.6,
    popup: {
      title: 'Showing Excitement with !',
      text: 'Exciting sentences end with an exclamation point. Hold down Shift and press the number 1 key at the top left to type an exclamation point!',
      demoType: 'exclamation'
    },
    buildPrompts: () => pickRandom(EXCLAMATION_SENTENCES, 6)
  },
  {
    name: 'Apostrophes',
    banner: 'Press the apostrophe key (\') next to Enter for contractions and possessives.',
    visibleRows: ['home', 'top', 'bottom', 'number', 'space'],
    maxMistakes: 8,
    maxAvgSecPerStroke: 4.6,
    popup: {
      title: 'Using Apostrophes (\')',
      text: 'An apostrophe goes in contractions like don\'t and it\'s, or to show ownership like Sam\'s dog. Find the apostrophe key on the home row just to the left of Enter!',
      demoType: 'apostrophe'
    },
    buildPrompts: () => pickRandom(APOSTROPHE_SENTENCES, 6)
  },
  {
    name: 'Quotation Marks',
    banner: 'Hold Shift + \' to type quotation marks (") around spoken words.',
    visibleRows: ['home', 'top', 'bottom', 'number', 'space'],
    maxMistakes: 8,
    maxAvgSecPerStroke: 4.8,
    popup: {
      title: 'Quotation Marks (")',
      text: 'Quotation marks go before and after the exact words someone says. Hold down Shift and press the apostrophe key next to Enter to type quotation marks!',
      demoType: 'quotation'
    },
    buildPrompts: () => pickRandom(QUOTATION_SENTENCES, 5)
  }
];

/* ==========================================================================
   NATURALISTIC WHOLE-HAND GEOMETRY & KINEMATICS (NO FINGER STRETCHING)
   ========================================================================== */
const HAND_WRISTS = {
  left:  { wx: 112, wy: 255.2 }, // Matches transform-origin: 35% 88% on 320x290 viewBox
  right: { wx: 208, wy: 255.2 }  // Matches transform-origin: 65% 88% on 320x290 viewBox
};

// Knuckle pivots (kx, ky) and resting fingertip centers (tx, ty) in 320x290 SVG space
const FINGER_SPECS = {
  'L-pinky':  { hand: 'left',  kx: 52,  ky: 146, tx: 44,  ty: 66 },
  'L-ring':   { hand: 'left',  kx: 96,  ky: 136, tx: 92,  ty: 48 },
  'L-middle': { hand: 'left',  kx: 140, ky: 132, tx: 140, ty: 40 },
  'L-index':  { hand: 'left',  kx: 184, ky: 138, tx: 188, ty: 50 },
  'L-thumb':  { hand: 'left',  kx: 198, ky: 206, tx: 242, ty: 154 },

  'R-thumb':  { hand: 'right', kx: 122, ky: 206, tx: 78,  ty: 154 },
  'R-index':  { hand: 'right', kx: 136, ky: 138, tx: 132, ty: 50 },
  'R-middle': { hand: 'right', kx: 180, ky: 132, tx: 180, ty: 40 },
  'R-ring':   { hand: 'right', kx: 224, ky: 136, tx: 228, ty: 48 },
  'R-pinky':  { hand: 'right', kx: 268, ky: 146, tx: 276, ty: 66 }
};

function rotatePoint2D(px, py, ox, oy, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = px - ox;
  const dy = py - oy;
  return {
    x: ox + dx * cos - dy * sin,
    y: oy + dx * sin + dy * cos
  };
}

function getKeyCenterRelToKeyboard(code) {
  const kb = document.getElementById('keyboard');
  const keyEl = document.querySelector(`.key[data-code="${code}"]`);
  if (!kb || !keyEl) return null;

  const kbRect = kb.getBoundingClientRect();
  const keyRect = keyEl.getBoundingClientRect();
  return {
    x: (keyRect.left - kbRect.left) + keyRect.width / 2,
    y: (keyRect.top - kbRect.top) + keyRect.height / 2
  };
}

/**
 * Dynamically positions and scales both transparent SVG hands so that
 * at rest, every fingertip sits dead-center on its home key (A,S,D,F and J,K,L,;).
 */
function positionHandsOnHomeKeys() {
  const leftSvg = document.getElementById('left-hand-svg');
  const rightSvg = document.getElementById('right-hand-svg');
  if (!leftSvg || !rightSvg) return;

  leftSvg.classList.add('no-transition');
  rightSvg.classList.add('no-transition');

  const posA = getKeyCenterRelToKeyboard('KeyA');
  const posF = getKeyCenterRelToKeyboard('KeyF');
  if (posA && posF && posF.x > posA.x) {
    // In Left Hand SVG: A tip is (44, 66), F tip is (188, 50) -> horizontal span = 144 SVG units
    const scaleL = (posF.x - posA.x) / 144;
    const leftX = posA.x - 44 * scaleL;
    const leftY = posA.y - 66 * scaleL;

    leftSvg.style.width = `${320 * scaleL}px`;
    leftSvg.style.height = `${290 * scaleL}px`;
    leftSvg.style.left = `${leftX}px`;
    leftSvg.style.top = `${leftY}px`;
    state.handLayouts.left = { left: leftX, top: leftY, scale: scaleL };
  }

  const posJ = getKeyCenterRelToKeyboard('KeyJ');
  const posSemi = getKeyCenterRelToKeyboard('Semicolon');
  if (posJ && posSemi && posSemi.x > posJ.x) {
    // In Right Hand SVG: J tip is (132, 50), ; tip is (276, 66) -> horizontal span = 144 SVG units
    const scaleR = (posSemi.x - posJ.x) / 144;
    const rightX = posJ.x - 132 * scaleR;
    const rightY = posJ.y - 50 * scaleR;

    rightSvg.style.width = `${320 * scaleR}px`;
    rightSvg.style.height = `${290 * scaleR}px`;
    rightSvg.style.left = `${rightX}px`;
    rightSvg.style.top = `${rightY}px`;
    state.handLayouts.right = { left: rightX, top: rightY, scale: scaleR };
  }

  // Force style flush before removing no-transition
  void leftSvg.offsetWidth;
  leftSvg.classList.remove('no-transition');
  rightSvg.classList.remove('no-transition');
}

/**
 * Moves and pivots the entire hand at the wrist (with a subtle, fixed-length
 * knuckle rotation on the active finger) so the fingertip lands dead-center on
 * the target key without ever distorting or stretching finger proportions.
 */
function reachHandToKey(fingerId, targetKeyCode) {
  const spec = FINGER_SPECS[fingerId];
  const fingerEl = document.querySelector(`.finger-articulator[data-finger="${fingerId}"]`);
  if (!spec || !fingerEl) return;

  const handSvg = document.getElementById(spec.hand === 'left' ? 'left-hand-svg' : 'right-hand-svg');
  const layout = state.handLayouts[spec.hand];
  const wrist = HAND_WRISTS[spec.hand];
  const targetPos = getKeyCenterRelToKeyboard(targetKeyCode);
  if (!handSvg || !layout || !wrist || !targetPos) return;

  // Home position of this fingertip in keyboard coordinates
  const homeTipX = layout.left + spec.tx * layout.scale;
  const homeTipY = layout.top + spec.ty * layout.scale;

  // Raw delta from this finger's home key to the target key (in SVG units)
  const rawDxSvg = (targetPos.x - homeTipX) / layout.scale;
  const rawDySvg = (targetPos.y - homeTipY) / layout.scale;

  // Natural ergonomic wrist pivot + subtle fixed-length finger angle (pure rotation, zero scaling)
  let wristDeg = 0;
  let knuckleDeg = 0;

  if (fingerId.endsWith('thumb')) {
    // Thumb swings slightly inward toward the spacebar while the hand lowers slightly
    wristDeg = spec.hand === 'left' ? 3 : -3;
    knuckleDeg = spec.hand === 'left' ? 9 : -9;
  } else {
    // Lateral reach causes a gentle natural wrist turn + slight finger abduction
    wristDeg = Math.max(-13, Math.min(13, rawDxSvg * 0.14));
    knuckleDeg = Math.max(-9, Math.min(9, rawDxSvg * 0.11));

    // Slight additional wrist tilt when reaching down to bottom-row outer keys (Shift / ? / Z)
    if (rawDySvg > 25 && Math.abs(rawDxSvg) > 20) {
      wristDeg += rawDxSvg < 0 ? -3.5 : 3.5;
    }
  }

  // 1. Rotate fingertip around its knuckle by knuckleDeg (preserves exact finger length)
  const afterKnuckle = rotatePoint2D(spec.tx, spec.ty, spec.kx, spec.ky, knuckleDeg);

  // 2. Rotate that fingertip around the wrist by wristDeg
  const afterWrist = rotatePoint2D(afterKnuckle.x, afterKnuckle.y, wrist.wx, wrist.wy, wristDeg);

  // 3. Solve exact whole-hand translation (dx, dy) so the rotated fingertip hits targetPos dead-center
  const handDx = targetPos.x - (layout.left + afterWrist.x * layout.scale);
  const handDy = targetPos.y - (layout.top + afterWrist.y * layout.scale);

  handSvg.classList.add('hand-reaching');
  handSvg.style.transform = `translate(${handDx.toFixed(2)}px, ${handDy.toFixed(2)}px) rotate(${wristDeg.toFixed(2)}deg)`;

  fingerEl.classList.add('finger-reaching');
  fingerEl.style.transform = `rotate(${knuckleDeg.toFixed(2)}deg)`;
}

function resetAllHandsToHome() {
  document.querySelectorAll('.hand-svg').forEach(handSvg => {
    handSvg.classList.remove('hand-reaching');
    handSvg.style.transform = 'translate(0px, 0px) rotate(0deg)';
  });

  document.querySelectorAll('.finger-articulator').forEach(fingerEl => {
    fingerEl.classList.remove('finger-reaching');
    fingerEl.style.transform = 'rotate(0deg)';
  });
}

/* ==========================================================================
   INITIALIZATION & ROSTER LOADING
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  bindUIEvents();
  updateKeyboardLabels();
  loadRoster();
});

async function loadRoster() {
  const statusEl = document.getElementById('roster-status');
  const accountBtn = document.getElementById('btn-choose-account');

  const cached = localStorage.getItem(LS_ROSTER_CACHE);
  if (cached) {
    try {
      state.students = JSON.parse(cached);
      if (state.students.length > 0) {
        accountBtn.disabled = false;
        statusEl.textContent = `${state.students.length} students ready`;
      }
    } catch (_) {}
  }

  if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL.includes('YOUR_GOOGLE_APPS_SCRIPT')) {
    statusEl.textContent = 'Set APPS_SCRIPT_URL in app.js';
    return;
  }

  try {
    const res = await fetch(APPS_SCRIPT_URL);
    const data = await res.json();
    if (data.status === 'ok' && Array.isArray(data.students)) {
      state.students = data.students;
      localStorage.setItem(LS_ROSTER_CACHE, JSON.stringify(data.students));
      accountBtn.disabled = false;
      statusEl.textContent = `${state.students.length} students loaded`;
    }
  } catch (err) {
    if (state.students.length === 0) {
      statusEl.textContent = 'Offline - Play as Guest';
    }
  }
}

function normalizeTeacher(rawClass) {
  return String(rawClass || '').trim().replace(/\s+/g, ' ');
}

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
  if (screenId === 'screen-game') {
    requestAnimationFrame(positionHandsOnHomeKeys);
  }
}

/* ==========================================================================
   NAVIGATION SCREENS (WELCOME -> TEACHER -> STUDENT / GUEST LEVELS)
   ========================================================================== */
function bindUIEvents() {
  document.getElementById('btn-choose-account').addEventListener('click', () => {
    state.mode = 'account';
    const savedTeacher = localStorage.getItem(LS_TEACHER_KEY);
    const teachers = getUniqueTeachers();

    if (savedTeacher && teachers.includes(savedTeacher)) {
      state.selectedTeacher = savedTeacher;
      renderStudentScreen(savedTeacher);
    } else {
      renderTeacherScreen();
    }
  });

  document.getElementById('btn-choose-guest').addEventListener('click', () => {
    state.mode = 'guest';
    state.currentStudent = null;
    renderGuestLevelsScreen();
  });

  document.getElementById('btn-teachers-back').addEventListener('click', () => showScreen('screen-welcome'));
  document.getElementById('btn-students-home').addEventListener('click', () => showScreen('screen-welcome'));
  document.getElementById('btn-guest-back').addEventListener('click', () => showScreen('screen-welcome'));

  document.getElementById('btn-change-teacher').addEventListener('click', () => {
    renderTeacherScreen();
  });

  document.getElementById('btn-game-menu').addEventListener('click', () => {
    stopTimers();
    window.speechSynthesis.cancel();
    if (state.mode === 'account' && state.selectedTeacher) {
      renderStudentScreen(state.selectedTeacher);
    } else {
      renderGuestLevelsScreen();
    }
  });

  document.getElementById('btn-toggle-case').addEventListener('click', () => {
    state.lowercaseKeys = !state.lowercaseKeys;
    updateKeyboardLabels();
  });

  document.getElementById('btn-toggle-hands').addEventListener('click', () => {
    state.handsHidden = !state.handsHidden;
    const overlay = document.getElementById('hands-overlay');
    const btn = document.getElementById('btn-toggle-hands');
    overlay.classList.toggle('hidden-hands', state.handsHidden);
    btn.textContent = state.handsHidden ? 'SHOW HANDS' : 'HIDE HANDS';
  });

  document.getElementById('btn-read-aloud').addEventListener('click', () => {
    const title = document.getElementById('lesson-title').textContent;
    const body = document.getElementById('lesson-body').textContent;
    speakText(`${title}. ${body}`);
  });

  document.getElementById('btn-start-lesson').addEventListener('click', () => {
    window.speechSynthesis.cancel();
    clearInterval(state.demoIntervalId);
    document.getElementById('modal-lesson').classList.add('hidden');
    resumeGameClock();
    scheduleHintTimer();
  });

  document.getElementById('btn-result-menu').addEventListener('click', () => {
    document.getElementById('modal-complete').classList.add('hidden');
    if (state.mode === 'account' && state.selectedTeacher) {
      renderStudentScreen(state.selectedTeacher);
    } else {
      renderGuestLevelsScreen();
    }
  });

  document.getElementById('btn-result-retry').addEventListener('click', () => {
    document.getElementById('modal-complete').classList.add('hidden');
    startLevel(state.levelIndex);
  });

  document.getElementById('btn-result-next').addEventListener('click', () => {
    document.getElementById('modal-complete').classList.add('hidden');
    const nextIdx = Math.min(LEVELS.length - 1, state.levelIndex + 1);
    startLevel(nextIdx);
  });

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('resize', () => {
    if (document.getElementById('screen-game').classList.contains('active')) {
      positionHandsOnHomeKeys();
    }
  });
}

function getUniqueTeachers() {
  const set = new Set();
  state.students.forEach(s => {
    const norm = normalizeTeacher(s.className);
    if (norm) set.add(norm);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function formatTeacherButtonLabel(teacher) {
  return String(teacher || '').split(' - ')[0].trim();
}

function renderTeacherScreen() {
  const grid = document.getElementById('teacher-grid');
  grid.innerHTML = '';

  getUniqueTeachers().forEach(teacher => {
    const btn = document.createElement('button');
    btn.className = 'chunky-btn grid-choice-btn';
    btn.innerHTML = `<span>${escapeHtml(formatTeacherButtonLabel(teacher))}</span>`;
    btn.addEventListener('click', () => {
      state.selectedTeacher = teacher;
      localStorage.setItem(LS_TEACHER_KEY, teacher);
      renderStudentScreen(teacher);
    });
    grid.appendChild(btn);
  });

  showScreen('screen-teachers');
}

function renderStudentScreen(teacher) {
  document.getElementById('selected-teacher-title').textContent = teacher;
  const grid = document.getElementById('student-grid');
  grid.innerHTML = '';

  const classStudents = state.students
    .filter(s => normalizeTeacher(s.className) === teacher)
    .sort((a, b) => a.first.localeCompare(b.first));

  classStudents.forEach(student => {
    const lastInitial = student.last ? student.last.trim().charAt(0) : '';
    const displayName = `${student.first} ${lastInitial}`.trim();
    const lvl = Math.min(LEVELS.length - 1, Math.max(0, parseInt(student.level, 10) || 0));

    const btn = document.createElement('button');
    btn.className = 'chunky-btn grid-choice-btn';
    btn.innerHTML = `
      <span>${escapeHtml(displayName)}</span>
      <span class="sub-tag">Level ${lvl + 1}</span>
    `;
    btn.addEventListener('click', () => {
      state.currentStudent = student;
      startLevel(lvl);
    });
    grid.appendChild(btn);
  });

  showScreen('screen-students');
}

function renderGuestLevelsScreen() {
  const grid = document.getElementById('guest-level-grid');
  grid.innerHTML = '';

  LEVELS.forEach((lvlObj, levelValue) => {
    const btn = document.createElement('button');
    btn.className = 'chunky-btn grid-choice-btn';
    btn.innerHTML = `
      <span>Level ${levelValue + 1}</span>
      <span class="sub-tag">${escapeHtml(lvlObj.name)}</span>
    `;
    btn.addEventListener('click', () => {
      startLevel(levelValue);
    });
    grid.appendChild(btn);
  });

  showScreen('screen-guest-levels');
}

/* ==========================================================================
   PROPER NOUNS BUILDER FOR LEVEL 10 (< 9 LETTERS)
   ========================================================================== */
function buildProperNounPrompts() {
  const custom = new Set();

  if (state.currentStudent) {
    const nameParts = `${state.currentStudent.first} ${state.currentStudent.last}`
      .split(/[\s-]+/)
      .map(w => w.replace(/[^A-Za-z]/g, ''));

    nameParts.forEach(part => {
      if (part.length >= 2 && part.length < 9) {
        custom.add(part.charAt(0).toUpperCase() + part.slice(1).toLowerCase());
      }
    });

    const rawClass = String(state.currentStudent.className || '');
    const beforeDash = rawClass.split(' - ')[0].trim();
    const beforeSlash = beforeDash.split('/')[0].trim().replace(/[^A-Za-z]/g, '');
    if (beforeSlash.length >= 2 && beforeSlash.length < 9) {
      custom.add(beforeSlash.charAt(0).toUpperCase() + beforeSlash.slice(1).toLowerCase());
    }
  }

  const pool = [...custom, ...BASE_PROPER_NOUNS.filter(n => n.length < 9)];
  const uniquePool = Array.from(new Set(pool));
  const guaranteed = Array.from(custom);
  const filler = pickRandom(
    uniquePool.filter(w => !custom.has(w)),
    Math.max(0, 10 - guaranteed.length)
  );
  return shuffle([...guaranteed, ...filler]);
}

/* ==========================================================================
   GAMEPLAY ENGINE & LEVEL START
   ========================================================================== */
function startLevel(levelIndex) {
  stopTimers();
  clearKeyHighlights();

  state.levelIndex = Math.min(LEVELS.length - 1, Math.max(0, levelIndex));
  const level = LEVELS[state.levelIndex];

  state.prompts = level.buildPrompts();
  state.promptIdx = 0;
  state.mistakes = 0;
  state.correctStrokes = 0;
  state.activeElapsedMs = 0;
  state.lastResumeTimestamp = null;
  state.isPaused = true;

  loadPromptItem(0);

  const userLabel = state.currentStudent
    ? `${state.currentStudent.first} ${state.currentStudent.last.charAt(0)}`
    : 'Guest';
  document.getElementById('hud-user-badge').textContent = userLabel;
  document.getElementById('hud-level-badge').textContent = `Level ${state.levelIndex + 1}`;
  document.getElementById('level-instruction-banner').textContent = level.banner;

  document.querySelectorAll('.kb-row').forEach(rowEl => {
    const rowName = rowEl.dataset.row;
    rowEl.classList.toggle('row-faded', !level.visibleRows.includes(rowName));
  });

  showScreen('screen-game');
  renderPrompt();
  updateHUD();

  state.hudTimerId = setInterval(updateHUD, 250);

  if (level.popup) {
    showLessonModal(level.popup);
  } else {
    resumeGameClock();
    scheduleHintTimer();
  }
}

function loadPromptItem(idx) {
  const item = state.prompts[idx];
  if (typeof item === 'object' && item !== null) {
    state.charIdx = item.initialTypedCount;
    state.wrongTail = item.wrongTail;
  } else {
    state.charIdx = 0;
    state.wrongTail = '';
  }
}

function getCurrentTargetText() {
  const item = state.prompts[state.promptIdx];
  return typeof item === 'object' ? item.target : String(item);
}

function renderPrompt() {
  const container = document.getElementById('prompt-display');
  container.innerHTML = '';

  const target = getCurrentTargetText();

  for (let i = 0; i < state.charIdx; i++) {
    const span = document.createElement('span');
    span.className = 'p-char done' + (target[i] === ' ' ? ' space-char' : '');
    span.textContent = target[i] === ' ' ? '\u00A0' : target[i];
    container.appendChild(span);
  }

  if (state.wrongTail.length > 0) {
    for (let j = 0; j < state.wrongTail.length; j++) {
      const span = document.createElement('span');
      span.className = 'p-char wrong-red';
      span.textContent = state.wrongTail[j];
      container.appendChild(span);
    }
    return;
  }

  for (let i = state.charIdx; i < target.length; i++) {
    const span = document.createElement('span');
    const isCurrent = i === state.charIdx;
    const isSpace = target[i] === ' ';
    span.className = 'p-char' + (isCurrent ? ' current' : '') + (isSpace ? ' space-char' : '');
    span.textContent = isSpace ? '\u00A0' : target[i];
    container.appendChild(span);
  }
}

/* ==========================================================================
   PROGRESSIVE HINT DELAY -> GRADUAL ORANGE KEY FADE -> WHOLE-HAND REACH
   ========================================================================== */
function getLevelHintTimings() {
  // Starts at 3.0s delay & 3.2s orange fade on Level 1, growing slower each level
  const delayMs = 3000 + state.levelIndex * 450;
  const fadeMs = 3200 + state.levelIndex * 350;
  return { delayMs, fadeMs };
}

function clearKeyHighlights() {
  clearTimeout(state.hintTimerId);
  clearTimeout(state.fingerTimerId);
  document.querySelectorAll('.key.hint-orange').forEach(k => k.classList.remove('hint-orange'));
  resetAllHandsToHome();
}

function scheduleHintTimer() {
  clearKeyHighlights();
  if (state.isPaused) return;

  const { delayMs, fadeMs } = getLevelHintTimings();
  document.documentElement.style.setProperty('--hint-fade-duration', `${fadeMs}ms`);

  state.hintTimerId = setTimeout(() => {
    if (state.isPaused) return;
    const reachTargets = highlightExpectedKeys();

    // Once the key finishes glowing orange, glide the whole hand so the fingertip lands on the key
    state.fingerTimerId = setTimeout(() => {
      if (state.isPaused) return;
      positionHandsOnHomeKeys();
      reachTargets.forEach(({ finger, code }) => {
        reachHandToKey(finger, code);
      });
    }, fadeMs);
  }, delayMs);
}

function highlightExpectedKeys() {
  const reachTargets = [];

  if (state.wrongTail.length > 0) {
    const bsKey = document.querySelector('.key[data-code="Backspace"]');
    if (bsKey) bsKey.classList.add('hint-orange');
    reachTargets.push({ finger: 'R-pinky', code: 'Backspace' });
    return reachTargets;
  }

  const target = getCurrentTargetText();
  const expectedChar = target[state.charIdx];
  if (!expectedChar) return reachTargets;

  const mapping = getKeyMappingForChar(expectedChar);
  if (mapping.code) {
    const keyEl = document.querySelector(`.key[data-code="${mapping.code}"]`);
    if (keyEl) keyEl.classList.add('hint-orange');
    if (mapping.finger) {
      reachTargets.push({ finger: mapping.finger, code: mapping.code });
    }
  }

  if (mapping.needsShift) {
    const shiftCode = mapping.hand === 'left' ? 'ShiftRight' : 'ShiftLeft';
    const shiftFinger = mapping.hand === 'left' ? 'R-pinky' : 'L-pinky';
    const shiftEl = document.querySelector(`.key[data-code="${shiftCode}"]`);
    if (shiftEl) shiftEl.classList.add('hint-orange');
    reachTargets.push({ finger: shiftFinger, code: shiftCode });
  }

  return reachTargets;
}

/* ==========================================================================
   KEYBOARD INPUT HANDLING, AUDIO & TEXT-TO-SPEECH
   ========================================================================== */
function handleKeyDown(e) {
  if (!document.getElementById('screen-game').classList.contains('active')) return;
  if (state.isPaused) return;

  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'].includes(e.key)) {
    flashPhysicalKey(e.code, 'key-pressed');
    return;
  }

  if (e.key === ' ' || e.key === 'Backspace' || e.key === '/' || e.key === "'") {
    e.preventDefault();
  }

  if (state.wrongTail.length > 0) {
    if (e.key === 'Backspace') {
      playCorrectTone();
      flashPhysicalKey(e.code, 'key-pressed');
      state.wrongTail = state.wrongTail.slice(0, -1);
      state.correctStrokes++;
      renderPrompt();
      scheduleHintTimer();
    } else {
      handleWrongKey(e.key, e.code);
    }
    updateHUD();
    return;
  }

  const target = getCurrentTargetText();
  const expectedChar = target[state.charIdx];

  if (e.key === expectedChar) {
    playCorrectTone();
    flashPhysicalKey(e.code, 'key-pressed');
    state.charIdx++;
    state.correctStrokes++;

    if (state.charIdx >= target.length) {
      state.promptIdx++;
      if (state.promptIdx >= state.prompts.length) {
        finishLevel();
        return;
      }
      loadPromptItem(state.promptIdx);
    }

    renderPrompt();
    scheduleHintTimer();
  } else {
    handleWrongKey(e.key, e.code);
  }

  updateHUD();
}

function handleKeyUp(e) {
  const keyEl = document.querySelector(`.key[data-code="${e.code}"]`);
  if (keyEl) {
    keyEl.classList.remove('key-pressed', 'key-wrong');
  }
}

function handleWrongKey(pressedKey, code) {
  state.mistakes++;
  flashPhysicalKey(code, 'key-wrong');
  const spokenName = getSpokenKeyName(pressedKey);
  speakText(`Sorry, that key is ${spokenName}`);
}

function flashPhysicalKey(code, className) {
  const keyEl = document.querySelector(`.key[data-code="${code}"]`);
  if (!keyEl) return;
  keyEl.classList.add(className);
  setTimeout(() => keyEl.classList.remove(className), 220);
}

function getSpokenKeyName(key) {
  const names = {
    ' ': 'space',
    'Backspace': 'backspace',
    'Enter': 'enter',
    ';': 'semicolon',
    ':': 'colon',
    ',': 'comma',
    '<': 'less than',
    '.': 'period',
    '>': 'greater than',
    '/': 'slash',
    '?': 'question mark',
    '!': 'exclamation point',
    "'": 'apostrophe',
    '"': 'quotation mark',
    '-': 'dash',
    '_': 'underscore',
    '=': 'equals',
    '+': 'plus',
    '[': 'left bracket',
    ']': 'right bracket',
    '\\': 'backslash'
  };
  if (names[key]) return names[key];
  return key.length === 1 ? key.toLowerCase() : key;
}

function speakText(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.96;
  window.speechSynthesis.speak(utterance);
}

let audioCtx = null;
function playCorrectTone() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.09);

    gain.gain.setValueAtTime(0.14, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
  } catch (_) {}
}

/* ==========================================================================
   CLOCK, HUD, LEVEL COMPLETION & SINGLE-SUBMIT SHEET SYNC
   ========================================================================== */
function resumeGameClock() {
  if (!state.isPaused) return;
  state.isPaused = false;
  state.lastResumeTimestamp = performance.now();
}

function pauseGameClock() {
  if (state.isPaused) return;
  state.activeElapsedMs += performance.now() - state.lastResumeTimestamp;
  state.lastResumeTimestamp = null;
  state.isPaused = true;
}

function stopTimers() {
  pauseGameClock();
  clearKeyHighlights();
  clearInterval(state.hudTimerId);
  clearInterval(state.demoIntervalId);
}

function getElapsedSeconds() {
  let totalMs = state.activeElapsedMs;
  if (!state.isPaused && state.lastResumeTimestamp !== null) {
    totalMs += performance.now() - state.lastResumeTimestamp;
  }
  return Math.max(0.1, totalMs / 1000);
}

function calculateStats() {
  const level = LEVELS[state.levelIndex];
  const elapsedSec = getElapsedSeconds();
  const minutes = elapsedSec / 60;
  const wpm = Math.round(((state.correctStrokes / 5) / minutes) * 10) / 10;
  const avgSecPerStroke = state.correctStrokes > 0
    ? Math.round((elapsedSec / state.correctStrokes) * 100) / 100
    : 0;
  const passed = state.mistakes <= level.maxMistakes && avgSecPerStroke <= level.maxAvgSecPerStroke;

  return { wpm, avgSecPerStroke, passed, level };
}

function updateHUD() {
  const level = LEVELS[state.levelIndex];
  const { wpm, avgSecPerStroke } = calculateStats();
  document.getElementById('hud-progress').textContent = `${state.promptIdx} / ${state.prompts.length}`;
  document.getElementById('hud-wpm').textContent = `${Math.round(wpm)} WPM`;
  document.getElementById('hud-mistakes').textContent = `${state.mistakes} / ${level.maxMistakes}`;
  document.getElementById('hud-pace').textContent = `${avgSecPerStroke.toFixed(1)}s`;
}

async function finishLevel() {
  stopTimers();
  const { wpm, avgSecPerStroke, passed, level } = calculateStats();

  document.getElementById('result-emoji').textContent = passed ? '🏆' : '💪';
  document.getElementById('result-title').textContent = passed
    ? `Level ${state.levelIndex + 1} Passed!`
    : 'Almost There!';

  if (passed) {
    document.getElementById('result-subtitle').textContent =
      'Awesome typing! You beat both the accuracy and speed goals.';
  } else if (state.mistakes > level.maxMistakes) {
    document.getElementById('result-subtitle').textContent =
      `You had ${state.mistakes} mistakes (goal: ${level.maxMistakes} or fewer). Try again carefully!`;
  } else {
    document.getElementById('result-subtitle').textContent =
      `Your pace was ${avgSecPerStroke.toFixed(1)}s per key (goal: ${level.maxAvgSecPerStroke}s or faster). Try again!`;
  }

  document.getElementById('res-wpm').textContent = `${wpm.toFixed(1)} WPM`;
  document.getElementById('res-mistakes').textContent = `${state.mistakes} / ${level.maxMistakes}`;
  document.getElementById('res-pace').textContent = `${avgSecPerStroke.toFixed(2)}s`;

  const nextBtn = document.getElementById('btn-result-next');
  nextBtn.style.display = passed && state.levelIndex < LEVELS.length - 1 ? 'inline-flex' : 'none';

  const syncEl = document.getElementById('sync-status');
  syncEl.textContent = '';

  document.getElementById('modal-complete').classList.remove('hidden');

  if (passed && state.mode === 'account' && state.currentStudent) {
    await saveProgressToSheet(state.currentStudent, state.levelIndex, wpm, syncEl);
  }
}

async function saveProgressToSheet(student, completedLevel, wpm, statusEl) {
  if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL.includes('YOUR_GOOGLE_APPS_SCRIPT')) {
    return;
  }

  statusEl.textContent = 'Saving progress to class spreadsheet...';

  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        rowIndex: student.rowIndex,
        first: student.first,
        last: student.last,
        className: student.className,
        completedLevel: completedLevel,
        wpm: wpm
      })
    });

    const result = await response.json();
    if (result.status === 'ok') {
      student.level = result.level;
      student.wpm = result.wpm;
      localStorage.setItem(LS_ROSTER_CACHE, JSON.stringify(state.students));
      statusEl.textContent = `Saved! Unlocked Level ${result.level + 1} (Avg: ${result.wpm} WPM)`;
    } else {
      statusEl.textContent = 'Could not verify save with spreadsheet.';
    }
  } catch (err) {
    statusEl.textContent = 'Network issue saving to spreadsheet.';
  }
}

/* ==========================================================================
   INSTRUCTIONAL POPUP & KEY LABEL TOGGLE HELPERS
   ========================================================================== */
function showLessonModal(popup) {
  document.getElementById('lesson-title').textContent = popup.title;
  document.getElementById('lesson-body').textContent = popup.text;
  const demoEl = document.getElementById('lesson-demo');
  clearInterval(state.demoIntervalId);

  const demos = {
    space: () => {
      let toggle = false;
      const render = () => {
        toggle = !toggle;
        demoEl.innerHTML = toggle
          ? `<span>red</span><span class="demo-keycap">Space</span><span>fox</span>`
          : `<span>redfox &rarr; press</span><span class="demo-keycap">Space</span>`;
      };
      render();
      state.demoIntervalId = setInterval(render, 1400);
    },
    backspace: () => {
      let step = 0;
      const frames = [
        `<span>plan<strong style="color:#dc2626">xz</strong></span> + <span class="demo-keycap">Backspace</span>`,
        `<span>plan<strong style="color:#dc2626">x</strong></span> + <span class="demo-keycap">Backspace</span>`,
        `<span>plan<strong style="color:#10b981">et</strong></span> ✓`
      ];
      demoEl.innerHTML = frames[0];
      state.demoIntervalId = setInterval(() => {
        step = (step + 1) % frames.length;
        demoEl.innerHTML = frames[step];
      }, 1300);
    },
    shift: () => {
      demoEl.innerHTML = `<span class="demo-keycap">Shift</span> + <span class="demo-keycap">m</span> = <strong style="color:#2563eb;font-size:1.7rem">M</strong>aya`;
    },
    period: () => {
      demoEl.innerHTML = `<span>The dog runs fast</span><span class="demo-keycap">.</span>`;
    },
    comma: () => {
      demoEl.innerHTML = `<span>apples</span><span class="demo-keycap">,</span><span>pears</span><span class="demo-keycap">,</span><span>and plums</span>`;
    },
    question: () => {
      demoEl.innerHTML = `<span class="demo-keycap">Shift</span> + <span class="demo-keycap">?</span> = <strong style="color:#2563eb;font-size:1.7rem">?</strong>`;
    },
    exclamation: () => {
      demoEl.innerHTML = `<span class="demo-keycap">Shift</span> + <span class="demo-keycap">1</span> = <strong style="color:#2563eb;font-size:1.7rem">!</strong>`;
    },
    apostrophe: () => {
      let toggle = false;
      const render = () => {
        toggle = !toggle;
        demoEl.innerHTML = toggle
          ? `<span>don</span><span class="demo-keycap">'</span><span>t</span>`
          : `<span>Sam</span><span class="demo-keycap">'</span><span>s dog</span>`;
      };
      render();
      state.demoIntervalId = setInterval(render, 1500);
    },
    quotation: () => {
      demoEl.innerHTML = `<span class="demo-keycap">Shift</span> + <span class="demo-keycap">'</span> &rarr; <strong style="color:#2563eb;font-size:1.7rem">"</strong><span>Hi!</span><strong style="color:#2563eb;font-size:1.7rem">"</strong>`;
    }
  };

  if (demos[popup.demoType]) {
    demos[popup.demoType]();
  }

  document.getElementById('modal-lesson').classList.remove('hidden');
}

function updateKeyboardLabels() {
  const toggleBtn = document.getElementById('btn-toggle-case');
  toggleBtn.textContent = state.lowercaseKeys ? 'Keys: abc' : 'Keys: ABC';

  document.querySelectorAll('.key').forEach(keyEl => {
    if (keyEl.dataset.special || keyEl.classList.contains('key-dual')) return;
    keyEl.textContent = state.lowercaseKeys ? keyEl.dataset.lower : keyEl.dataset.upper;
  });
}

function getKeyMappingForChar(ch) {
  if (ch === ' ') {
    return { code: 'Space', needsShift: false, hand: 'right', finger: 'R-thumb' };
  }
  if (ch === '?') {
    return { code: 'Slash', needsShift: true, hand: 'right', finger: 'R-pinky' };
  }
  if (ch === '!') {
    return { code: 'Digit1', needsShift: true, hand: 'left', finger: 'L-pinky' };
  }
  if (ch === '.') {
    return { code: 'Period', needsShift: false, hand: 'right', finger: 'R-ring' };
  }
  if (ch === ',') {
    return { code: 'Comma', needsShift: false, hand: 'right', finger: 'R-middle' };
  }
  if (ch === "'") {
    return { code: 'Quote', needsShift: false, hand: 'right', finger: 'R-pinky' };
  }
  if (ch === '"') {
    return { code: 'Quote', needsShift: true, hand: 'right', finger: 'R-pinky' };
  }

  const fingerMap = {
    Digit1: ['left', 'L-pinky'], KeyQ: ['left', 'L-pinky'], KeyA: ['left', 'L-pinky'], KeyZ: ['left', 'L-pinky'],
    Digit2: ['left', 'L-ring'], KeyW: ['left', 'L-ring'], KeyS: ['left', 'L-ring'], KeyX: ['left', 'L-ring'],
    Digit3: ['left', 'L-middle'], KeyE: ['left', 'L-middle'], KeyD: ['left', 'L-middle'], KeyC: ['left', 'L-middle'],
    Digit4: ['left', 'L-index'], Digit5: ['left', 'L-index'],
    KeyR: ['left', 'L-index'], KeyT: ['left', 'L-index'],
    KeyF: ['left', 'L-index'], KeyG: ['left', 'L-index'],
    KeyV: ['left', 'L-index'], KeyB: ['left', 'L-index'],

    Digit6: ['right', 'R-index'], Digit7: ['right', 'R-index'],
    KeyY: ['right', 'R-index'], KeyU: ['right', 'R-index'],
    KeyH: ['right', 'R-index'], KeyJ: ['right', 'R-index'],
    KeyN: ['right', 'R-index'], KeyM: ['right', 'R-index'],
    Digit8: ['right', 'R-middle'], KeyI: ['right', 'R-middle'], KeyK: ['right', 'R-middle'], Comma: ['right', 'R-middle'],
    Digit9: ['right', 'R-ring'], KeyO: ['right', 'R-ring'], KeyL: ['right', 'R-ring'], Period: ['right', 'R-ring'],
    Digit0: ['right', 'R-pinky'], KeyP: ['right', 'R-pinky'], Slash: ['right', 'R-pinky'], Quote: ['right', 'R-pinky']
  };

  let matchedCode = null;
  let needsShift = false;

  document.querySelectorAll('.key').forEach(k => {
    if (k.dataset.special) return;
    if (k.dataset.lower === ch) {
      matchedCode = k.dataset.code;
      needsShift = false;
    } else if (k.dataset.upper === ch) {
      matchedCode = k.dataset.code;
      needsShift = true;
    }
  });

  const [hand, finger] = fingerMap[matchedCode] || ['right', null];
  return { code: matchedCode, needsShift, hand, finger };
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom(pool, count) {
  const out = [];
  while (out.length < count) {
    out.push(...shuffle(pool));
  }
  return out.slice(0, count);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
