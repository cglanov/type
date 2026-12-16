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
  demoIntervalId: null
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
   BIOMECHANICAL ARTICULATED HAND RIG & SOFT-ANCHORED HOME-ROW IK SOLVER
   ========================================================================== */
const DIGIT_PROFILES = {
  pinky: {
    homeCode: { left: 'KeyA', right: 'Semicolon' },
    knuckleU: -1.82,
    knuckleV: 0.44,
    baseSplay: -0.09,
    maxSplay: 0.42,
    anchorSplay: 0.30,
    phalanges: [1.36, 0.86, 0.76], // Total extended ~2.98V
    widths: [0.34, 0.30, 0.26, 0.21],
    curveDir: 1
  },
  ring: {
    homeCode: { left: 'KeyS', right: 'KeyL' },
    knuckleU: -0.92,
    knuckleV: 0.14,
    baseSplay: -0.03,
    maxSplay: 0.34,
    anchorSplay: 0.25,
    phalanges: [1.66, 1.06, 0.86], // Total extended ~3.58V
    widths: [0.37, 0.32, 0.28, 0.23],
    curveDir: 1
  },
  middle: {
    homeCode: { left: 'KeyD', right: 'KeyK' },
    knuckleU: 0.0,
    knuckleV: 0.0,
    baseSplay: 0.01,
    maxSplay: 0.32,
    anchorSplay: 0.24,
    phalanges: [1.80, 1.15, 0.90], // Total extended ~3.85V
    widths: [0.39, 0.34, 0.29, 0.24],
    curveDir: -0.35
  },
  index: {
    homeCode: { left: 'KeyF', right: 'KeyJ' },
    knuckleU: 0.96,
    knuckleV: 0.12,
    baseSplay: 0.05,
    maxSplay: 0.44,
    anchorSplay: 0.28,
    phalanges: [1.66, 1.06, 0.86], // Total extended ~3.58V
    widths: [0.39, 0.34, 0.29, 0.24],
    curveDir: -1
  },
  thumb: {
    homeCode: { left: 'Space', right: 'Space' },
    knuckleU: 1.24,
    knuckleV: 1.48,
    baseSplay: 0.62,
    maxSplay: 0.95,
    anchorSplay: 0.95,
    phalanges: [1.34, 1.14], // 2 phalanges (~2.48U)
    widths: [0.46, 0.39, 0.31],
    curveDir: -0.7
  }
};

const DIGIT_NAMES = ['pinky', 'ring', 'middle', 'index', 'thumb'];

const handRigState = {
  metrics: null,
  current: { left: null, right: null },
  from: { left: null, right: null },
  target: { left: null, right: null },
  activeDigits: new Set(),
  animStart: 0,
  animDuration: 0,
  animFrameId: null
};

function clampVal(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerpVal(a, b, t) {
  return a + (b - a) * t;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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
 * Measures live key centers and establishes anatomical U (horizontal key pitch)
 * and V (vertical row pitch) scales for both hands.
 */
function measureKeyboardHandMetrics() {
  const posA = getKeyCenterRelToKeyboard('KeyA');
  const posS = getKeyCenterRelToKeyboard('KeyS');
  const posD = getKeyCenterRelToKeyboard('KeyD');
  const posF = getKeyCenterRelToKeyboard('KeyF');
  const posQ = getKeyCenterRelToKeyboard('KeyQ');

  const posJ = getKeyCenterRelToKeyboard('KeyJ');
  const posK = getKeyCenterRelToKeyboard('KeyK');
  const posL = getKeyCenterRelToKeyboard('KeyL');
  const posSemi = getKeyCenterRelToKeyboard('Semicolon');
  const posSpace = getKeyCenterRelToKeyboard('Space');

  if (!posA || !posF || !posJ || !posSemi || !posSpace) return null;

  const U_left = (posF.x - posA.x) / 3;
  const U_right = (posSemi.x - posJ.x) / 3;
  const V = posQ ? Math.max(42, posA.y - posQ.y) : Math.max(42, U_left * 1.06);

  const buildSideRest = (side) => {
    const s = side === 'left' ? 1 : -1;
    const U = side === 'left' ? U_left : U_right;
    const homeKeys = side === 'left'
      ? { pinky: posA, ring: posS, middle: posD, index: posF }
      : { pinky: posSemi, ring: posL, middle: posK, index: posJ };

    // Thumb rests naturally hovered right over its side of the Spacebar
    homeKeys.thumb = {
      x: posSpace.x - s * U * 0.72,
      y: posSpace.y - V * 0.08
    };

    const midHomeX = (homeKeys.ring.x + homeKeys.middle.x) * 0.5;
    const midHomeY = (homeKeys.ring.y + homeKeys.middle.y) * 0.5;

    return {
      side,
      s,
      U,
      V,
      homeKeys,
      restPalm: {
        px: midHomeX - s * U * 0.42,
        py: midHomeY + V * 1.50,
        theta: s * -0.055 // Natural slight inward forearm angle
      }
    };
  };

  handRigState.metrics = {
    left: buildSideRest('left'),
    right: buildSideRest('right')
  };
  return handRigState.metrics;
}

function getKnucklePosition(sideMetrics, palm, digitName) {
  const { s, U, V } = sideMetrics;
  const prof = DIGIT_PROFILES[digitName];
  const lx = s * prof.knuckleU * U;
  const ly = prof.knuckleV * V;
  const cos = Math.cos(palm.theta);
  const sin = Math.sin(palm.theta);
  return {
    x: palm.px + lx * cos - ly * sin,
    y: palm.py + lx * sin + ly * cos
  };
}

function getDigitMaxReach(sideMetrics, digitName) {
  const scale = (sideMetrics.U + sideMetrics.V) * 0.5;
  const sum = DIGIT_PROFILES[digitName].phalanges.reduce((acc, p) => acc + p, 0);
  return sum * scale;
}

function getDefaultThumbTip(sideMetrics, palm) {
  const { s, U, V } = sideMetrics;
  const mcp = getKnucklePosition(sideMetrics, palm, 'thumb');
  const angle = palm.theta + s * 0.58;
  const len = 1.62 * ((U + V) * 0.5);
  return {
    x: mcp.x + Math.sin(angle) * len,
    y: mcp.y - Math.cos(angle) * len
  };
}

function buildRestPose(side) {
  const m = handRigState.metrics[side];
  const tips = {};
  DIGIT_NAMES.forEach(d => {
    tips[d] = { x: m.homeKeys[d].x, y: m.homeKeys[d].y };
  });
  return {
    palm: { ...m.restPalm },
    tips
  };
}

/**
 * Solves a natural hand pose for `side` where `activeDigit` reaches `targetPos`,
 * while all non-active home-row fingers remain planted on their home keys as far
 * as biomechanically comfortable.
 */
function solveBiomechanicalPose(side, activeDigit, targetPos) {
  const m = handRigState.metrics[side];
  if (!m) return null;
  if (!activeDigit || !targetPos) return buildRestPose(side);

  // If the target is already the active finger's own home key, stay at rest
  const homePt = m.homeKeys[activeDigit];
  if (Math.hypot(targetPos.x - homePt.x, targetPos.y - homePt.y) < 3) {
    return buildRestPose(side);
  }

  const { s, U, V, restPalm, homeKeys } = m;
  const maxActiveLen = getDigitMaxReach(m, activeDigit);
  const profActive = DIGIT_PROFILES[activeDigit];

  const evaluateCandidate = (dpx, dpy, dtheta) => {
    const palm = {
      px: restPalm.px + dpx,
      py: restPalm.py + dpy,
      theta: restPalm.theta + dtheta
    };

    const mcpActive = getKnucklePosition(m, palm, activeDigit);
    const vx = targetPos.x - mcpActive.x;
    const vy = targetPos.y - mcpActive.y;
    const distActive = Math.hypot(vx, vy);

    // Angle of finger relative to palm's forward axis (-y in palm space)
    const worldAngle = Math.atan2(vx, -vy);
    const localSplay = (worldAngle - palm.theta) * s - profActive.baseSplay;

    let cost = 0;

    // 1. Active finger reachability (must not hyper-extend or jam into palm)
    const minActive = maxActiveLen * 0.40;
    const maxActive = maxActiveLen * 0.96;
    if (distActive > maxActive) {
      cost += 9000 + Math.pow((distActive - maxActive) / V, 2) * 5000;
    } else if (distActive < minActive) {
      cost += 6000 + Math.pow((minActive - distActive) / V, 2) * 4000;
    }

    // 2. Active finger lateral splay limits
    if (Math.abs(localSplay) > profActive.maxSplay) {
      cost += 7000 + Math.pow(Math.abs(localSplay) - profActive.maxSplay, 2) * 4000;
    }

    // Comfort sweet-spot for the reaching finger (~72% extension, minimal lateral strain)
    const idealActive = maxActiveLen * 0.72;
    cost += Math.pow((distActive - idealActive) / V, 2) * 3.5;
    cost += Math.pow(localSplay, 2) * 6.0;

    // 3. Home-row anchor constraints for all non-active fingers (pinky, ring, middle, index)
    ['pinky', 'ring', 'middle', 'index'].forEach(anchor => {
      if (anchor === activeDigit) return;
      const anchorTarget = homeKeys[anchor];
      const mcpA = getKnucklePosition(m, palm, anchor);
      const ax = anchorTarget.x - mcpA.x;
      const ay = anchorTarget.y - mcpA.y;
      const distA = Math.hypot(ax, ay);
      const maxA = getDigitMaxReach(m, anchor);
      const profA = DIGIT_PROFILES[anchor];
      const splayA = (Math.atan2(ax, -ay) - palm.theta) * s - profA.baseSplay;

      // Index (F/J) and pinky (A/;) are primary tactile anchors
      const anchorImportance = (anchor === 'index' || anchor === 'pinky') ? 1.35 : 1.0;

      if (distA > maxA * 0.94) {
        cost += anchorImportance * Math.pow((distA - maxA * 0.94) / V, 2) * 140;
      } else if (distA < maxA * 0.38) {
        cost += anchorImportance * Math.pow((maxA * 0.38 - distA) / V, 2) * 110;
      } else {
        // Inside comfortable curl/extension envelope -> finger stays locked on home key!
        const idealA = maxA * 0.56;
        cost += Math.pow((distA - idealA) / V, 2) * 0.45;
      }

      if (Math.abs(splayA) > profA.anchorSplay) {
        cost += anchorImportance * Math.pow(Math.abs(splayA) - profA.anchorSplay, 2) * 120;
      } else {
        cost += Math.pow(splayA, 2) * 0.6;
      }
    });

    // 4. Gentle wrist/forearm posture economy
    cost += Math.pow(dpx / U, 2) * 1.1;
    cost += Math.pow(dpy / V, 2) * 1.1;
    cost += Math.pow(dtheta / 0.25, 2) * 1.4;

    return cost;
  };

  // Multi-resolution coordinate search for optimal wrist translation + rotation
  let best = { dpx: 0, dpy: 0, dtheta: 0, cost: evaluateCandidate(0, 0, 0) };
  const steps = [
    { dx: U * 0.42, dy: V * 0.42, dt: 0.11 },
    { dx: U * 0.16, dy: V * 0.16, dt: 0.045 },
    { dx: U * 0.05, dy: V * 0.05, dt: 0.015 }
  ];

  steps.forEach(st => {
    let improved = true;
    let guard = 0;
    while (improved && guard < 18) {
      improved = false;
      guard++;
      const moves = [
        [st.dx, 0, 0], [-st.dx, 0, 0],
        [0, st.dy, 0], [0, -st.dy, 0],
        [0, 0, st.dt], [0, 0, -st.dt],
        [st.dx * 0.7, -st.dy * 0.7, s * st.dt * 0.7],
        [-st.dx * 0.7, -st.dy * 0.7, -s * st.dt * 0.7],
        [st.dx * 0.7, st.dy * 0.7, -s * st.dt * 0.7],
        [-st.dx * 0.7, st.dy * 0.7, s * st.dt * 0.7]
      ];
      for (const [mx, my, mt] of moves) {
        const candX = clampVal(best.dpx + mx, -U * 1.65, U * 1.65);
        const candY = clampVal(best.dpy + my, -V * 1.55, V * 1.15);
        const candT = clampVal(best.dtheta + mt, -0.38, 0.38);
        const c = evaluateCandidate(candX, candY, candT);
        if (c < best.cost - 1e-4) {
          best = { dpx: candX, dpy: candY, dtheta: candT, cost: c };
          improved = true;
        }
      }
    }
  });

  const finalPalm = {
    px: restPalm.px + best.dpx,
    py: restPalm.py + best.dpy,
    theta: restPalm.theta + best.dtheta
  };

  // Compute each fingertip position: active digit hits targetPos, non-active digits stay
  // pinned to their home key unless pulled past their natural biomechanical reach envelope.
  const tips = {};
  DIGIT_NAMES.forEach(digit => {
    if (digit === activeDigit) {
      tips[digit] = { x: targetPos.x, y: targetPos.y };
      return;
    }

    if (digit === 'thumb') {
      tips.thumb = getDefaultThumbTip(m, finalPalm);
      return;
    }

    const homePtDigit = homeKeys[digit];
    const mcp = getKnucklePosition(m, finalPalm, digit);
    const maxLen = getDigitMaxReach(m, digit) * 0.94;
    const vx = homePtDigit.x - mcp.x;
    const vy = homePtDigit.y - mcp.y;
    const dist = Math.hypot(vx, vy);

    if (dist <= maxLen) {
      // Stays 100% planted on its home key!
      tips[digit] = { x: homePtDigit.x, y: homePtDigit.y };
    } else {
      // Graceful tendon-coupled lift when extreme reach pulls the finger off its home key
      const scale = maxLen / dist;
      const pullVecX = targetPos.x - homePtDigit.x;
      const pullVecY = targetPos.y - homePtDigit.y;
      tips[digit] = {
        x: mcp.x + vx * scale + pullVecX * 0.08,
        y: mcp.y + vy * scale + pullVecY * 0.08
      };
    }
  });

  return { palm: finalPalm, tips };
}

/**
 * Computes foreshortened 2D joint positions (MCP -> PIP -> DIP -> Tip)
 * so that bending a finger toward the keys naturally shortens its top-down
 * projection without ever stretching or distorting finger width.
 */
function computeForeshortenedChain(sideMetrics, palm, digitName, tipPos) {
  const { s, U, V } = sideMetrics;
  const prof = DIGIT_PROFILES[digitName];
  const scale = (U + V) * 0.5;
  const mcp = getKnucklePosition(sideMetrics, palm, digitName);

  const dx = tipPos.x - mcp.x;
  const dy = tipPos.y - mcp.y;
  const dist = Math.max(8, Math.hypot(dx, dy));
  const ux = dx / dist;
  const uy = dy / dist;
  // Normal pointing toward the hand's anatomical midline
  const nx = -uy * s * prof.curveDir;
  const ny = ux * s * prof.curveDir;

  if (digitName === 'thumb') {
    const [p1, p2] = prof.phalanges.map(p => p * scale);
    const maxL = p1 + p2;
    const ratio = clampVal(dist / maxL, 0.45, 0.99);
    const l1 = dist * (p1 / maxL);
    const bow = (1 - ratio) * scale * 0.14;
    const pip = {
      x: mcp.x + ux * l1 + nx * bow,
      y: mcp.y + uy * l1 + ny * bow
    };
    return [mcp, pip, tipPos];
  }

  const [P1, P2, P3] = prof.phalanges.map(p => p * scale);
  const maxL = P1 + P2 + P3;
  const targetD = clampVal(dist, maxL * 0.36, maxL * 0.995);

  // Solve 3D downward flexion angle `phi` via bisection so projected sum equals targetD
  let lo = 0;
  let hi = 1.42;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    const proj =
      P1 * Math.cos(mid * 0.42) +
      P2 * Math.cos(mid * 1.02) +
      P3 * Math.cos(mid * 1.52);
    if (proj > targetD) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const phi = (lo + hi) * 0.5;
  const l1 = P1 * Math.cos(phi * 0.42);
  const l2 = P2 * Math.cos(phi * 1.02);
  const l3 = P3 * Math.cos(phi * 1.52);
  const normScale = dist / Math.max(1, l1 + l2 + l3);

  const curlFactor = clampVal(1 - targetD / maxL, 0, 0.65);
  const bow1 = curlFactor * scale * 0.10;
  const bow2 = curlFactor * scale * 0.14;

  const pip = {
    x: mcp.x + ux * (l1 * normScale) + nx * bow1,
    y: mcp.y + uy * (l1 * normScale) + ny * bow1
  };
  const dip = {
    x: pip.x + ux * (l2 * normScale) + nx * (bow2 - bow1),
    y: pip.y + uy * (l2 * normScale) + ny * (bow2 - bow1)
  };

  return [mcp, pip, dip, tipPos];
}

/**
 * Renders one articulated hand (palm + 5 tapered fingers + joint creases + fingertip pads).
 */
function renderSideHandSVG(side, pose) {
  const m = handRigState.metrics[side];
  if (!m || !pose) return;

  const { s, U, V } = m;
  const scale = (U + V) * 0.5;
  const { palm, tips } = pose;
  const cos = Math.cos(palm.theta);
  const sin = Math.sin(palm.theta);

  const toWorld = (lu, lv) => ({
    x: palm.px + s * lu * U * cos - lv * V * sin,
    y: palm.py + s * lu * U * sin + lv * V * cos
  });

  // 1. Sculpted Palm & Wrist Path
  const wOuter = toWorld(-1.12, 2.55);
  const wInner = toWorld(0.95, 2.55);
  const cuffOuter = toWorld(-1.26, 1.92);
  const cuffInner = toWorld(1.12, 1.92);
  const hypoMid = toWorld(-2.08, 1.18);
  const pinkyWeb = toWorld(-2.02, 0.36);
  const ringWeb = toWorld(-1.05, 0.04);
  const midWeb = toWorld(0.0, -0.10);
  const idxWeb = toWorld(1.14, 0.04);
  const thumbWeb = toWorld(1.48, 0.72);
  const thumbBaseOuter = toWorld(1.52, 1.48);

  const palmPathEl = document.getElementById(`${side}-palm-path`);
  if (palmPathEl) {
    palmPathEl.setAttribute(
      'd',
      `M ${wOuter.x.toFixed(1)},${wOuter.y.toFixed(1)} ` +
      `L ${cuffOuter.x.toFixed(1)},${cuffOuter.y.toFixed(1)} ` +
      `C ${hypoMid.x.toFixed(1)},${hypoMid.y.toFixed(1)} ${pinkyWeb.x.toFixed(1)},${pinkyWeb.y.toFixed(1)} ${pinkyWeb.x.toFixed(1)},${pinkyWeb.y.toFixed(1)} ` +
      `Q ${ringWeb.x.toFixed(1)},${ringWeb.y.toFixed(1)} ${midWeb.x.toFixed(1)},${midWeb.y.toFixed(1)} ` +
      `Q ${idxWeb.x.toFixed(1)},${idxWeb.y.toFixed(1)} ${thumbWeb.x.toFixed(1)},${thumbWeb.y.toFixed(1)} ` +
      `Q ${thumbBaseOuter.x.toFixed(1)},${thumbBaseOuter.y.toFixed(1)} ${cuffInner.x.toFixed(1)},${cuffInner.y.toFixed(1)} ` +
      `L ${wInner.x.toFixed(1)},${wInner.y.toFixed(1)} Z`
    );
  }

  const crease1A = toWorld(-1.55, 0.62);
  const crease1B = toWorld(0.0, 0.42);
  const crease1C = toWorld(0.95, 0.66);
  const crease2A = toWorld(-1.05, 1.24);
  const crease2B = toWorld(0.55, 1.38);
  const palmCreaseEl = document.getElementById(`${side}-palm-crease`);
  if (palmCreaseEl) {
    palmCreaseEl.setAttribute(
      'd',
      `M ${crease1A.x.toFixed(1)},${crease1A.y.toFixed(1)} ` +
      `Q ${crease1B.x.toFixed(1)},${crease1B.y.toFixed(1)} ${crease1C.x.toFixed(1)},${crease1C.y.toFixed(1)} ` +
      `M ${crease2A.x.toFixed(1)},${crease2A.y.toFixed(1)} ` +
      `Q ${palm.px.toFixed(1)},${(palm.py + V * 1.18).toFixed(1)} ${crease2B.x.toFixed(1)},${crease2B.y.toFixed(1)}`
    );
  }

  // 2. Render each articulated 3-joint finger & 2-joint thumb
  DIGIT_NAMES.forEach(digit => {
    const fingerId = `${side === 'left' ? 'L' : 'R'}-${digit}`;
    const group = document.querySelector(`.finger-rig[data-finger="${fingerId}"]`);
    if (!group) return;

    group.classList.toggle('finger-active', handRigState.activeDigits.has(fingerId));

    const pts = computeForeshortenedChain(m, palm, digit, tips[digit]);
    const prof = DIGIT_PROFILES[digit];
    const halfW = prof.widths.map(w => w * scale * 0.5);

    const leftSide = [];
    const rightSide = [];

    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const tLen = Math.max(1e-3, Math.hypot(tx, ty));
      const perpX = -ty / tLen;
      const perpY = tx / tLen;

      leftSide.push({
        x: pts[i].x + perpX * halfW[i],
        y: pts[i].y + perpY * halfW[i]
      });
      rightSide.push({
        x: pts[i].x - perpX * halfW[i],
        y: pts[i].y - perpY * halfW[i]
      });
    }

    const tipPt = pts[pts.length - 1];
    const preTipPt = pts[pts.length - 2];
    const dirX = tipPt.x - preTipPt.x;
    const dirY = tipPt.y - preTipPt.y;
    const dLen = Math.max(1e-3, Math.hypot(dirX, dirY));
    const fux = dirX / dLen;
    const fuy = dirY / dLen;
    const tipR = halfW[halfW.length - 1];

    // Smooth rounded fingertip cap extending slightly past the center of the pad
    const tipApex = {
      x: tipPt.x + fux * (tipR * 1.15),
      y: tipPt.y + fuy * (tipR * 1.15)
    };
    const lTip = leftSide[leftSide.length - 1];
    const rTip = rightSide[rightSide.length - 1];

    let dStr = `M ${leftSide[0].x.toFixed(1)},${leftSide[0].y.toFixed(1)} `;
    for (let i = 1; i < leftSide.length; i++) {
      dStr += `L ${leftSide[i].x.toFixed(1)},${leftSide[i].y.toFixed(1)} `;
    }
    dStr += `Q ${(lTip.x + fux * tipR * 1.05).toFixed(1)},${(lTip.y + fuy * tipR * 1.05).toFixed(1)} ${tipApex.x.toFixed(1)},${tipApex.y.toFixed(1)} `;
    dStr += `Q ${(rTip.x + fux * tipR * 1.05).toFixed(1)},${(rTip.y + fuy * tipR * 1.05).toFixed(1)} ${rTip.x.toFixed(1)},${rTip.y.toFixed(1)} `;
    for (let i = rightSide.length - 2; i >= 0; i--) {
      dStr += `L ${rightSide[i].x.toFixed(1)},${rightSide[i].y.toFixed(1)} `;
    }
    dStr += 'Z';

    const bodyEl = group.querySelector('.finger-body');
    if (bodyEl) bodyEl.setAttribute('d', dStr);

    // Subtle joint creases at PIP (and DIP for fingers)
    const creaseEl = group.querySelector('.joint-crease');
    if (creaseEl) {
      let cStr = '';
      for (let j = 1; j < pts.length - 1; j++) {
        const lx = lerpVal(leftSide[j].x, rightSide[j].x, 0.24);
        const ly = lerpVal(leftSide[j].y, rightSide[j].y, 0.24);
        const rx = lerpVal(leftSide[j].x, rightSide[j].x, 0.76);
        const ry = lerpVal(leftSide[j].y, rightSide[j].y, 0.76);
        cStr += `M ${lx.toFixed(1)},${ly.toFixed(1)} L ${rx.toFixed(1)},${ry.toFixed(1)} `;
      }
      creaseEl.setAttribute('d', cStr.trim());
    }

    // Fingertip pad centered directly over the target key coordinate
    const padEl = group.querySelector('.fingertip-pad');
    if (padEl) {
      const angleDeg = (Math.atan2(fux, -fuy) * 180) / Math.PI;
      padEl.setAttribute('cx', tipPt.x.toFixed(1));
      padEl.setAttribute('cy', tipPt.y.toFixed(1));
      padEl.setAttribute('rx', (tipR * 0.74).toFixed(1));
      padEl.setAttribute('ry', (tipR * 0.88).toFixed(1));
      padEl.setAttribute('transform', `rotate(${angleDeg.toFixed(1)} ${tipPt.x.toFixed(1)} ${tipPt.y.toFixed(1)})`);
    }
  });
}

function renderBothHands(poses) {
  renderSideHandSVG('left', poses.left);
  renderSideHandSVG('right', poses.right);
}

function clonePose(pose) {
  if (!pose) return null;
  const tips = {};
  DIGIT_NAMES.forEach(d => {
    tips[d] = { x: pose.tips[d].x, y: pose.tips[d].y };
  });
  return {
    palm: { ...pose.palm },
    tips
  };
}

function startHandPoseAnimation(targetPoses, durationMs, activeFingerIds = []) {
  cancelAnimationFrame(handRigState.animFrameId);
  handRigState.activeDigits = new Set(activeFingerIds);

  if (!handRigState.current.left || !handRigState.current.right) {
    handRigState.current = {
      left: clonePose(targetPoses.left),
      right: clonePose(targetPoses.right)
    };
    renderBothHands(handRigState.current);
    return;
  }

  handRigState.from = {
    left: clonePose(handRigState.current.left),
    right: clonePose(handRigState.current.right)
  };
  handRigState.target = {
    left: clonePose(targetPoses.left),
    right: clonePose(targetPoses.right)
  };
  handRigState.animStart = performance.now();
  handRigState.animDuration = Math.max(1, durationMs);

  const step = (now) => {
    const rawT = clampVal((now - handRigState.animStart) / handRigState.animDuration, 0, 1);
    const t = easeInOutCubic(rawT);
    const liftArc = Math.sin(rawT * Math.PI); // Subtle natural finger lift arc during travel

    ['left', 'right'].forEach(side => {
      const f = handRigState.from[side];
      const g = handRigState.target[side];
      const cur = handRigState.current[side];
      const m = handRigState.metrics[side];
      if (!f || !g || !cur || !m) return;

      cur.palm.px = lerpVal(f.palm.px, g.palm.px, t);
      cur.palm.py = lerpVal(f.palm.py, g.palm.py, t);
      cur.palm.theta = lerpVal(f.palm.theta, g.palm.theta, t);

      DIGIT_NAMES.forEach(d => {
        const fingerId = `${side === 'left' ? 'L' : 'R'}-${d}`;
        const travelDist = Math.hypot(g.tips[d].x - f.tips[d].x, g.tips[d].y - f.tips[d].y);
        const arcOffset = travelDist > 4 ? liftArc * Math.min(m.V * 0.22, travelDist * 0.14) : 0;

        cur.tips[d].x = lerpVal(f.tips[d].x, g.tips[d].x, t);
        cur.tips[d].y = lerpVal(f.tips[d].y, g.tips[d].y, t) - arcOffset;
      });
    });

    renderBothHands(handRigState.current);

    if (rawT < 1) {
      handRigState.animFrameId = requestAnimationFrame(step);
    }
  };

  handRigState.animFrameId = requestAnimationFrame(step);
}

function positionHandsOnHomeKeys(instant = true) {
  const metrics = measureKeyboardHandMetrics();
  if (!metrics) return;

  const restPoses = {
    left: buildRestPose('left'),
    right: buildRestPose('right')
  };

  if (instant || !handRigState.current.left) {
    cancelAnimationFrame(handRigState.animFrameId);
    handRigState.activeDigits.clear();
    handRigState.current = {
      left: clonePose(restPoses.left),
      right: clonePose(restPoses.right)
    };
    renderBothHands(handRigState.current);
  } else {
    startHandPoseAnimation(restPoses, 320, []);
  }
}

function reachHandsToTargets(reachTargets) {
  if (!handRigState.metrics) measureKeyboardHandMetrics();
  if (!handRigState.metrics) return;

  const sideRequests = { left: null, right: null };
  const activeIds = [];

  reachTargets.forEach(({ finger, code }) => {
    if (!finger || !code) return;
    const [prefix, digit] = finger.split('-');
    const side = prefix === 'L' ? 'left' : 'right';
    const targetPos = getKeyCenterRelToKeyboard(code);
    if (targetPos) {
      sideRequests[side] = { digit, targetPos };
      activeIds.push(finger);
    }
  });

  const solvedPoses = {
    left: sideRequests.left
      ? solveBiomechanicalPose('left', sideRequests.left.digit, sideRequests.left.targetPos)
      : buildRestPose('left'),
    right: sideRequests.right
      ? solveBiomechanicalPose('right', sideRequests.right.digit, sideRequests.right.targetPos)
      : buildRestPose('right')
  };

  startHandPoseAnimation(solvedPoses, 860, activeIds);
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

function formatTeacherButtonLabel(teacher) {
  return String(teacher || '').split(' - ')[0].trim();
}

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
  if (screenId === 'screen-game') {
    requestAnimationFrame(() => positionHandsOnHomeKeys(true));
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
      positionHandsOnHomeKeys(true);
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
  document.getElementById('selected-teacher-title').textContent = formatTeacherButtonLabel(teacher);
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
   PROGRESSIVE HINT DELAY -> GRADUAL ORANGE KEY FADE -> BIOMECHANICAL REACH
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
  positionHandsOnHomeKeys(false);
}

function scheduleHintTimer() {
  clearKeyHighlights();
  if (state.isPaused) return;

  const { delayMs, fadeMs } = getLevelHintTimings();
  document.documentElement.style.setProperty('--hint-fade-duration', `${fadeMs}ms`);

  state.hintTimerId = setTimeout(() => {
    if (state.isPaused) return;
    const reachTargets = highlightExpectedKeys();

    // Once the key finishes glowing orange, articulate the hand to press the target key
    state.fingerTimerId = setTimeout(() => {
      if (state.isPaused) return;
      reachHandsToTargets(reachTargets);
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
