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
  demoRunToken: 0,
  activePopupLevel: null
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
      text: 'Tap the long Spacebar at the bottom with your thumb to put a space between words.',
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
      text: 'Press Backspace in the top-right corner to erase red mistakes before typing the right letters.',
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
      text: 'Hold down Shift with your pinky while pressing the first letter to capitalize names and places.',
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
      text: 'Press the period key (.) on the bottom row to finish each sentence.',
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
      text: 'Press the comma key (,) next to M for a quick pause inside a sentence.',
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
      text: 'Hold Shift with your left pinky and press the ? key with your right pinky.',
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
      text: 'Hold Shift with your right pinky and reach up to 1 with your left pinky for an exclamation point (!).',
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
      text: 'Reach your right pinky one key right to press the apostrophe (\') next to Enter.',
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
      text: 'Hold Shift with your left pinky and press the apostrophe key next to Enter for quotation marks (").',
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
    phalanges: [1.36, 0.86, 0.76],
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
    phalanges: [1.66, 1.06, 0.86],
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
    phalanges: [1.80, 1.15, 0.90],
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
    phalanges: [1.66, 1.06, 0.86],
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
    phalanges: [1.34, 1.14],
    widths: [0.46, 0.39, 0.31],
    curveDir: -0.7
  }
};

const DIGIT_NAMES = ['pinky', 'ring', 'middle', 'index', 'thumb'];

function clampVal(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerpVal(a, b, t) {
  return a + (b - a) * t;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Returns the center of `code` in unscaled local coordinates of `kbEl`
 * (works identically for both the full-size keyboard and the CSS-scaled popup demo).
 */
function getKeyCenterRelToKeyboard(kbEl, code) {
  if (!kbEl) return null;
  const keyEl = kbEl.querySelector(`.key[data-code="${code}"]`);
  if (!keyEl) return null;

  const kbRect = kbEl.getBoundingClientRect();
  const keyRect = keyEl.getBoundingClientRect();
  if (kbRect.width === 0 || kbEl.offsetWidth === 0) return null;

  const scaleX = kbRect.width / kbEl.offsetWidth;
  const scaleY = kbRect.height / kbEl.offsetHeight;
  return {
    x: ((keyRect.left - kbRect.left) + keyRect.width / 2) / scaleX,
    y: ((keyRect.top - kbRect.top) + keyRect.height / 2) / scaleY
  };
}

class HandRigController {
  constructor(keyboardEl, svgEl) {
    this.kbEl = keyboardEl;
    this.svgEl = svgEl;
    this.metrics = null;
    this.current = { left: null, right: null };
    this.from = { left: null, right: null };
    this.target = { left: null, right: null };
    this.activeDigits = new Set();
    this.animStart = 0;
    this.animDuration = 0;
    this.animFrameId = null;
  }

  destroy() {
    cancelAnimationFrame(this.animFrameId);
  }

  measureMetrics() {
    if (!this.kbEl) return null;
    const posA = getKeyCenterRelToKeyboard(this.kbEl, 'KeyA');
    const posS = getKeyCenterRelToKeyboard(this.kbEl, 'KeyS');
    const posD = getKeyCenterRelToKeyboard(this.kbEl, 'KeyD');
    const posF = getKeyCenterRelToKeyboard(this.kbEl, 'KeyF');
    const posQ = getKeyCenterRelToKeyboard(this.kbEl, 'KeyQ');

    const posJ = getKeyCenterRelToKeyboard(this.kbEl, 'KeyJ');
    const posK = getKeyCenterRelToKeyboard(this.kbEl, 'KeyK');
    const posL = getKeyCenterRelToKeyboard(this.kbEl, 'KeyL');
    const posSemi = getKeyCenterRelToKeyboard(this.kbEl, 'Semicolon');
    const posSpace = getKeyCenterRelToKeyboard(this.kbEl, 'Space');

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
          theta: s * -0.055
        }
      };
    };

    this.metrics = {
      left: buildSideRest('left'),
      right: buildSideRest('right')
    };
    return this.metrics;
  }

  getKnucklePosition(sideMetrics, palm, digitName) {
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

  getDigitMaxReach(sideMetrics, digitName) {
    const scale = (sideMetrics.U + sideMetrics.V) * 0.5;
    const sum = DIGIT_PROFILES[digitName].phalanges.reduce((acc, p) => acc + p, 0);
    return sum * scale;
  }

  getDefaultThumbTip(sideMetrics, palm) {
    const { s, U, V } = sideMetrics;
    const mcp = this.getKnucklePosition(sideMetrics, palm, 'thumb');
    const angle = palm.theta + s * 0.58;
    const len = 1.62 * ((U + V) * 0.5);
    return {
      x: mcp.x + Math.sin(angle) * len,
      y: mcp.y - Math.cos(angle) * len
    };
  }

  buildRestPose(side) {
    const m = this.metrics[side];
    const tips = {};
    DIGIT_NAMES.forEach(d => {
      tips[d] = { x: m.homeKeys[d].x, y: m.homeKeys[d].y };
    });
    return {
      palm: { ...m.restPalm },
      tips
    };
  }

  solveBiomechanicalPose(side, activeDigit, targetPos) {
    const m = this.metrics[side];
    if (!m) return null;
    if (!activeDigit || !targetPos) return this.buildRestPose(side);

    const homePt = m.homeKeys[activeDigit];
    if (Math.hypot(targetPos.x - homePt.x, targetPos.y - homePt.y) < 3) {
      return this.buildRestPose(side);
    }

    const { s, U, V, restPalm, homeKeys } = m;
    const maxActiveLen = this.getDigitMaxReach(m, activeDigit);
    const profActive = DIGIT_PROFILES[activeDigit];

    const evaluateCandidate = (dpx, dpy, dtheta) => {
      const palm = {
        px: restPalm.px + dpx,
        py: restPalm.py + dpy,
        theta: restPalm.theta + dtheta
      };

      const mcpActive = this.getKnucklePosition(m, palm, activeDigit);
      const vx = targetPos.x - mcpActive.x;
      const vy = targetPos.y - mcpActive.y;
      const distActive = Math.hypot(vx, vy);

      const worldAngle = Math.atan2(vx, -vy);
      const localSplay = (worldAngle - palm.theta) * s - profActive.baseSplay;

      let cost = 0;

      const minActive = maxActiveLen * 0.40;
      const maxActive = maxActiveLen * 0.96;
      if (distActive > maxActive) {
        cost += 9000 + Math.pow((distActive - maxActive) / V, 2) * 5000;
      } else if (distActive < minActive) {
        cost += 6000 + Math.pow((minActive - distActive) / V, 2) * 4000;
      }

      if (Math.abs(localSplay) > profActive.maxSplay) {
        cost += 7000 + Math.pow(Math.abs(localSplay) - profActive.maxSplay, 2) * 4000;
      }

      const idealActive = maxActiveLen * 0.72;
      cost += Math.pow((distActive - idealActive) / V, 2) * 3.5;
      cost += Math.pow(localSplay, 2) * 6.0;

      ['pinky', 'ring', 'middle', 'index'].forEach(anchor => {
        if (anchor === activeDigit) return;
        const anchorTarget = homeKeys[anchor];
        const mcpA = this.getKnucklePosition(m, palm, anchor);
        const ax = anchorTarget.x - mcpA.x;
        const ay = anchorTarget.y - mcpA.y;
        const distA = Math.hypot(ax, ay);
        const maxA = this.getDigitMaxReach(m, anchor);
        const profA = DIGIT_PROFILES[anchor];
        const splayA = (Math.atan2(ax, -ay) - palm.theta) * s - profA.baseSplay;

        const anchorImportance = (anchor === 'index' || anchor === 'pinky') ? 1.35 : 1.0;

        if (distA > maxA * 0.94) {
          cost += anchorImportance * Math.pow((distA - maxA * 0.94) / V, 2) * 140;
        } else if (distA < maxA * 0.38) {
          cost += anchorImportance * Math.pow((maxA * 0.38 - distA) / V, 2) * 110;
        } else {
          const idealA = maxA * 0.56;
          cost += Math.pow((distA - idealA) / V, 2) * 0.45;
        }

        if (Math.abs(splayA) > profA.anchorSplay) {
          cost += anchorImportance * Math.pow(Math.abs(splayA) - profA.anchorSplay, 2) * 120;
        } else {
          cost += Math.pow(splayA, 2) * 0.6;
        }
      });

      cost += Math.pow(dpx / U, 2) * 1.1;
      cost += Math.pow(dpy / V, 2) * 1.1;
      cost += Math.pow(dtheta / 0.25, 2) * 1.4;

      return cost;
    };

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

    const tips = {};
    DIGIT_NAMES.forEach(digit => {
      if (digit === activeDigit) {
        tips[digit] = { x: targetPos.x, y: targetPos.y };
        return;
      }

      if (digit === 'thumb') {
        tips.thumb = this.getDefaultThumbTip(m, finalPalm);
        return;
      }

      const homePtDigit = homeKeys[digit];
      const mcp = this.getKnucklePosition(m, finalPalm, digit);
      const maxLen = this.getDigitMaxReach(m, digit) * 0.94;
      const vx = homePtDigit.x - mcp.x;
      const vy = homePtDigit.y - mcp.y;
      const dist = Math.hypot(vx, vy);

      if (dist <= maxLen) {
        tips[digit] = { x: homePtDigit.x, y: homePtDigit.y };
      } else {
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

  computeForeshortenedChain(sideMetrics, palm, digitName, tipPos) {
    const { s, U, V } = sideMetrics;
    const prof = DIGIT_PROFILES[digitName];
    const scale = (U + V) * 0.5;
    const mcp = this.getKnucklePosition(sideMetrics, palm, digitName);

    const dx = tipPos.x - mcp.x;
    const dy = tipPos.y - mcp.y;
    const dist = Math.max(8, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;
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

  renderSideHandSVG(side, pose) {
    if (!this.svgEl || !this.metrics) return;
    const m = this.metrics[side];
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

    const palmPathEl = this.svgEl.querySelector(`.${side}-palm-path`);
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
    const palmCreaseEl = this.svgEl.querySelector(`.${side}-palm-crease`);
    if (palmCreaseEl) {
      palmCreaseEl.setAttribute(
        'd',
        `M ${crease1A.x.toFixed(1)},${crease1A.y.toFixed(1)} ` +
        `Q ${crease1B.x.toFixed(1)},${crease1B.y.toFixed(1)} ${crease1C.x.toFixed(1)},${crease1C.y.toFixed(1)} ` +
        `M ${crease2A.x.toFixed(1)},${crease2A.y.toFixed(1)} ` +
        `Q ${palm.px.toFixed(1)},${(palm.py + V * 1.18).toFixed(1)} ${crease2B.x.toFixed(1)},${crease2B.y.toFixed(1)}`
      );
    }

    DIGIT_NAMES.forEach(digit => {
      const fingerId = `${side === 'left' ? 'L' : 'R'}-${digit}`;
      const group = this.svgEl.querySelector(`.finger-rig[data-finger="${fingerId}"]`);
      if (!group) return;

      group.classList.toggle('finger-active', this.activeDigits.has(fingerId));

      const pts = this.computeForeshortenedChain(m, palm, digit, tips[digit]);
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

  renderBothHands(poses) {
    this.renderSideHandSVG('left', poses.left);
    this.renderSideHandSVG('right', poses.right);
  }

  clonePose(pose) {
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

  startPoseAnimation(targetPoses, durationMs, activeFingerIds = []) {
    cancelAnimationFrame(this.animFrameId);
    this.activeDigits = new Set(activeFingerIds);

    if (!this.current.left || !this.current.right) {
      this.current = {
        left: this.clonePose(targetPoses.left),
        right: this.clonePose(targetPoses.right)
      };
      this.renderBothHands(this.current);
      return;
    }

    this.from = {
      left: this.clonePose(this.current.left),
      right: this.clonePose(this.current.right)
    };
    this.target = {
      left: this.clonePose(targetPoses.left),
      right: this.clonePose(targetPoses.right)
    };
    this.animStart = performance.now();
    this.animDuration = Math.max(1, durationMs);

    const step = (now) => {
      const rawT = clampVal((now - this.animStart) / this.animDuration, 0, 1);
      const t = easeInOutCubic(rawT);
      const liftArc = Math.sin(rawT * Math.PI);

      ['left', 'right'].forEach(side => {
        const f = this.from[side];
        const g = this.target[side];
        const cur = this.current[side];
        const m = this.metrics[side];
        if (!f || !g || !cur || !m) return;

        cur.palm.px = lerpVal(f.palm.px, g.palm.px, t);
        cur.palm.py = lerpVal(f.palm.py, g.palm.py, t);
        cur.palm.theta = lerpVal(f.palm.theta, g.palm.theta, t);

        DIGIT_NAMES.forEach(d => {
          const travelDist = Math.hypot(g.tips[d].x - f.tips[d].x, g.tips[d].y - f.tips[d].y);
          const arcOffset = travelDist > 4 ? liftArc * Math.min(m.V * 0.22, travelDist * 0.14) : 0;

          cur.tips[d].x = lerpVal(f.tips[d].x, g.tips[d].x, t);
          cur.tips[d].y = lerpVal(f.tips[d].y, g.tips[d].y, t) - arcOffset;
        });
      });

      this.renderBothHands(this.current);

      if (rawT < 1) {
        this.animFrameId = requestAnimationFrame(step);
      }
    };

    this.animFrameId = requestAnimationFrame(step);
  }

  positionOnHomeKeys(instant = true) {
    const metrics = this.measureMetrics();
    if (!metrics) return;

    const restPoses = {
      left: this.buildRestPose('left'),
      right: this.buildRestPose('right')
    };

    if (instant || !this.current.left) {
      cancelAnimationFrame(this.animFrameId);
      this.activeDigits.clear();
      this.current = {
        left: this.clonePose(restPoses.left),
        right: this.clonePose(restPoses.right)
      };
      this.renderBothHands(this.current);
    } else {
      this.startPoseAnimation(restPoses, 320, []);
    }
  }

  reachToTargets(reachTargets, durationMs = 860) {
    if (!this.metrics) this.measureMetrics();
    if (!this.metrics) return;

    const sideRequests = { left: null, right: null };
    const activeIds = [];

    reachTargets.forEach(({ finger, code }) => {
      if (!finger || !code) return;
      const [prefix, digit] = finger.split('-');
      const side = prefix === 'L' ? 'left' : 'right';
      const targetPos = getKeyCenterRelToKeyboard(this.kbEl, code);
      if (targetPos) {
        sideRequests[side] = { digit, targetPos };
        activeIds.push(finger);
      }
    });

    const solvedPoses = {
      left: sideRequests.left
        ? this.solveBiomechanicalPose('left', sideRequests.left.digit, sideRequests.left.targetPos)
        : this.buildRestPose('left'),
      right: sideRequests.right
        ? this.solveBiomechanicalPose('right', sideRequests.right.digit, sideRequests.right.targetPos)
        : this.buildRestPose('right')
    };

    this.startPoseAnimation(solvedPoses, durationMs, activeIds);
  }
}

let mainHandRig = null;
let demoHandRig = null;

function positionHandsOnHomeKeys(instant = true) {
  if (!mainHandRig) {
    mainHandRig = new HandRigController(
      document.getElementById('keyboard'),
      document.getElementById('hands-svg')
    );
  }
  mainHandRig.positionOnHomeKeys(instant);
}

function reachHandsToTargets(reachTargets) {
  if (!mainHandRig) {
    mainHandRig = new HandRigController(
      document.getElementById('keyboard'),
      document.getElementById('hands-svg')
    );
  }
  mainHandRig.reachToTargets(reachTargets, 860);
}

/* ==========================================================================
   INITIALIZATION & ROSTER LOADING
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  mainHandRig = new HandRigController(
    document.getElementById('keyboard'),
    document.getElementById('hands-svg')
  );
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

  document.getElementById('btn-replay-demo').addEventListener('click', () => {
    if (state.activePopupLevel) {
      startLessonDemonstration(state.activePopupLevel);
    }
  });

  document.getElementById('btn-start-lesson').addEventListener('click', () => {
    window.speechSynthesis.cancel();
    stopLessonDemonstration();
    document.getElementById('modal-lesson').classList.add('hidden');
    positionHandsOnHomeKeys(true);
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
    if (!document.getElementById('modal-lesson').classList.contains('hidden')) {
      layoutLessonDemoViewport();
      if (demoHandRig) demoHandRig.positionOnHomeKeys(true);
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

  document.querySelectorAll('#keyboard .kb-row').forEach(rowEl => {
    const rowName = rowEl.dataset.row;
    rowEl.classList.toggle('row-faded', !level.visibleRows.includes(rowName));
  });

  showScreen('screen-game');
  renderPrompt();
  updateHUD();

  state.hudTimerId = setInterval(updateHUD, 250);

  if (level.popup) {
    showLessonModal(level);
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

function renderPromptInto(container, target, charIdx, wrongTail = '') {
  container.innerHTML = '';

  for (let i = 0; i < charIdx; i++) {
    const span = document.createElement('span');
    span.className = 'p-char done' + (target[i] === ' ' ? ' space-char' : '');
    span.textContent = target[i] === ' ' ? '\u00A0' : target[i];
    container.appendChild(span);
  }

  if (wrongTail.length > 0) {
    for (let j = 0; j < wrongTail.length; j++) {
      const span = document.createElement('span');
      span.className = 'p-char wrong-red';
      span.textContent = wrongTail[j];
      container.appendChild(span);
    }
    return;
  }

  for (let i = charIdx; i < target.length; i++) {
    const span = document.createElement('span');
    const isCurrent = i === charIdx;
    const isSpace = target[i] === ' ';
    span.className = 'p-char' + (isCurrent ? ' current' : '') + (isSpace ? ' space-char' : '');
    span.textContent = isSpace ? '\u00A0' : target[i];
    container.appendChild(span);
  }
}

function renderPrompt() {
  renderPromptInto(
    document.getElementById('prompt-display'),
    getCurrentTargetText(),
    state.charIdx,
    state.wrongTail
  );
}

/* ==========================================================================
   PROGRESSIVE HINT DELAY -> GRADUAL ORANGE KEY FADE -> BIOMECHANICAL REACH
   ========================================================================== */
function getLevelHintTimings() {
  const delayMs = 3000 + state.levelIndex * 450;
  const fadeMs = 3200 + state.levelIndex * 350;
  return { delayMs, fadeMs };
}

function clearKeyHighlights() {
  clearTimeout(state.hintTimerId);
  clearTimeout(state.fingerTimerId);
  document.querySelectorAll('#keyboard .key.hint-orange').forEach(k => k.classList.remove('hint-orange'));
  positionHandsOnHomeKeys(false);
}

function scheduleHintTimer() {
  clearKeyHighlights();
  if (state.isPaused) return;

  const { delayMs, fadeMs } = getLevelHintTimings();
  document.documentElement.style.setProperty('--hint-fade-duration', `${fadeMs}ms`);

  state.hintTimerId = setTimeout(() => {
    if (state.isPaused) return;
    const reachTargets = highlightExpectedKeys(document.getElementById('keyboard'));

    state.fingerTimerId = setTimeout(() => {
      if (state.isPaused) return;
      reachHandsToTargets(reachTargets);
    }, fadeMs);
  }, delayMs);
}

function highlightExpectedKeys(kbEl, overrideChar = null, isBackspace = false) {
  const reachTargets = [];
  if (!kbEl) return reachTargets;

  if (isBackspace || (overrideChar === null && state.wrongTail.length > 0)) {
    const bsKey = kbEl.querySelector('.key[data-code="Backspace"]');
    if (bsKey) bsKey.classList.add('hint-orange');
    reachTargets.push({ finger: 'R-pinky', code: 'Backspace' });
    return reachTargets;
  }

  const expectedChar = overrideChar !== null
    ? overrideChar
    : getCurrentTargetText()[state.charIdx];
  if (!expectedChar) return reachTargets;

  const mapping = getKeyMappingForChar(expectedChar);
  if (mapping.code) {
    const keyEl = kbEl.querySelector(`.key[data-code="${mapping.code}"]`);
    if (keyEl) keyEl.classList.add('hint-orange');
    if (mapping.finger) {
      reachTargets.push({ finger: mapping.finger, code: mapping.code });
    }
  }

  if (mapping.needsShift) {
    const shiftCode = mapping.hand === 'left' ? 'ShiftRight' : 'ShiftLeft';
    const shiftFinger = mapping.hand === 'left' ? 'R-pinky' : 'L-pinky';
    const shiftEl = kbEl.querySelector(`.key[data-code="${shiftCode}"]`);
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
  const keyEl = document.querySelector(`#keyboard .key[data-code="${e.code}"]`);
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
  const keyEl = document.querySelector(`#keyboard .key[data-code="${code}"]`);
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
  stopLessonDemonstration();
  clearInterval(state.hudTimerId);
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
   LIVE SHRUNKEN-SCREEN INTERACTIVE DEMONSTRATION POPUPS (LEVELS 8–16)
   ========================================================================== */
const DEMO_SCENARIOS = {
  space: {
    target: 'red fox',
    initialTyped: 3,
    steps: [
      { type: 'type', text: ' ', featured: true, callout: 'Tap the Spacebar with your thumb' },
      { type: 'type', text: 'fox', featured: false, callout: 'Then continue typing the next word' }
    ]
  },
  backspace: {
    target: 'planet',
    initialTyped: 4,
    initialWrongTail: 'xz',
    steps: [
      { type: 'backspace', count: 2, featured: true, callout: 'Press Backspace to erase the red letters' },
      { type: 'type', text: 'et', featured: false, callout: 'Now type the right ending!' }
    ]
  },
  shift: {
    target: 'Maya',
    initialTyped: 0,
    steps: [
      { type: 'type', text: 'M', featured: true, callout: 'Hold Left Shift + press M for a capital letter' },
      { type: 'type', text: 'aya', featured: false, callout: 'Release Shift and finish the name' }
    ]
  },
  period: {
    target: 'Dogs run.',
    initialTyped: 8,
    steps: [
      { type: 'type', text: '.', featured: true, callout: 'Press the period key (.) at the end of the sentence' }
    ]
  },
  comma: {
    target: 'Yes, we can.',
    initialTyped: 3,
    steps: [
      { type: 'type', text: ',', featured: true, callout: 'Press the comma key (,) for a short pause' },
      { type: 'type', text: ' we', featured: false, callout: 'Then press Space and keep typing' }
    ]
  },
  question: {
    target: 'Who is it?',
    initialTyped: 9,
    steps: [
      { type: 'type', text: '?', featured: true, callout: 'Hold Left Shift + press ? for a question mark' }
    ]
  },
  exclamation: {
    target: 'We won!',
    initialTyped: 6,
    steps: [
      { type: 'type', text: '!', featured: true, callout: 'Hold Right Shift + press 1 for an exclamation point (!)' }
    ]
  },
  apostrophe: {
    target: "It's fun!",
    initialTyped: 2,
    steps: [
      { type: 'type', text: "'", featured: true, callout: "Press the apostrophe key (') next to Enter" },
      { type: 'type', text: 's', featured: false, callout: 'Then finish the contraction!' }
    ]
  },
  quotation: {
    target: '"Hi!"',
    initialTyped: 0,
    steps: [
      { type: 'type', text: '"', featured: true, callout: 'Hold Left Shift + press \' for opening quotation marks (")' },
      { type: 'type', text: 'Hi!', featured: false, callout: 'Type the spoken words inside' },
      { type: 'type', text: '"', featured: true, callout: 'Hold Left Shift + press \' again to close quotation marks (")' }
    ]
  }
};

function demoSleep(ms, runToken) {
  return new Promise(resolve => {
    setTimeout(() => resolve(state.demoRunToken === runToken), ms);
  });
}

function layoutLessonDemoViewport() {
  const viewport = document.getElementById('lesson-demo-viewport');
  const stage = document.getElementById('lesson-demo-stage');
  if (!viewport || !stage) return;

  const naturalWidth = 960;
  const maxWidth = Math.min(840, window.innerWidth - 88);
  const maxHeight = Math.max(240, window.innerHeight - 255);

  // Measure natural height after stage contents exist
  stage.style.transform = 'scale(1)';
  const naturalHeight = Math.max(520, stage.scrollHeight || 545);

  const scale = Math.min(maxWidth / naturalWidth, maxHeight / naturalHeight, 0.84);
  viewport.style.width = `${Math.round(naturalWidth * scale)}px`;
  viewport.style.height = `${Math.round(naturalHeight * scale)}px`;
  stage.style.transform = `scale(${scale.toFixed(4)})`;
}

function stopLessonDemonstration() {
  state.demoRunToken++;
  if (demoHandRig) {
    demoHandRig.destroy();
    demoHandRig = null;
  }
}

function showLessonModal(level) {
  state.activePopupLevel = level;
  document.getElementById('lesson-title').textContent = level.popup.title;
  document.getElementById('lesson-body').textContent = level.popup.text;

  // Build cloned shrunken screen inside #lesson-demo-stage
  const stage = document.getElementById('lesson-demo-stage');
  stage.innerHTML = '';

  const promptClone = document.querySelector('#screen-game .prompt-stage').cloneNode(true);
  const kbWrapClone = document.querySelector('#screen-game .keyboard-wrapper').cloneNode(true);

  // Strip all IDs from cloned nodes so DOM IDs stay unique
  [promptClone, kbWrapClone].forEach(root => {
    if (root.id) root.removeAttribute('id');
    root.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  });

  // Always show hands and all keyboard rows clearly inside the demonstration
  const clonedOverlay = kbWrapClone.querySelector('.hands-overlay');
  if (clonedOverlay) clonedOverlay.classList.remove('hidden-hands');
  kbWrapClone.querySelectorAll('.kb-row').forEach(r => r.classList.remove('row-faded'));
  kbWrapClone.querySelectorAll('.key').forEach(k => k.classList.remove('hint-orange', 'key-pressed', 'key-wrong'));

  const clonedBanner = promptClone.querySelector('.instruction-banner');
  if (clonedBanner) clonedBanner.textContent = level.banner;

  stage.appendChild(promptClone);
  stage.appendChild(kbWrapClone);

  document.getElementById('modal-lesson').classList.remove('hidden');

  requestAnimationFrame(() => {
    layoutLessonDemoViewport();
    startLessonDemonstration(level);
  });
}

async function startLessonDemonstration(level) {
  stopLessonDemonstration();
  const runToken = state.demoRunToken;

  const stage = document.getElementById('lesson-demo-stage');
  const demoPromptEl = stage?.querySelector('.prompt-display');
  const demoKbEl = stage?.querySelector('.keyboard');
  const demoSvgEl = stage?.querySelector('.hands-svg');
  const calloutEl = document.getElementById('demo-step-callout');

  if (!demoPromptEl || !demoKbEl || !demoSvgEl) return;

  demoHandRig = new HandRigController(demoKbEl, demoSvgEl);
  demoHandRig.positionOnHomeKeys(true);

  const scenario = DEMO_SCENARIOS[level.popup.demoType];
  if (!scenario) return;

  const setCallout = (text, mode = 'normal') => {
    if (!calloutEl) return;
    calloutEl.textContent = text;
    calloutEl.classList.toggle('callout-active', mode === 'active');
    calloutEl.classList.toggle('callout-done', mode === 'done');
  };

  const clearDemoKeyStates = () => {
    demoKbEl.querySelectorAll('.key').forEach(k => {
      k.classList.remove('hint-orange', 'key-pressed');
    });
  };

  while (state.demoRunToken === runToken) {
    let typedCount = scenario.initialTyped || 0;
    let wrongTail = scenario.initialWrongTail || '';

    clearDemoKeyStates();
    demoHandRig.positionOnHomeKeys(true);
    renderPromptInto(demoPromptEl, scenario.target, typedCount, wrongTail);
    setCallout('Hands start on the home row (A S D F  /  J K L ;)', 'normal');

    if (!(await demoSleep(850, runToken))) return;

    for (const step of scenario.steps) {
      if (state.demoRunToken !== runToken) return;

      if (step.type === 'backspace') {
        for (let b = 0; b < step.count; b++) {
          clearDemoKeyStates();
          setCallout(step.callout, 'active');
          const reachTargets = highlightExpectedKeys(demoKbEl, null, true);
          demoHandRig.reachToTargets(reachTargets, 540);

          if (!(await demoSleep(600, runToken))) return;

          clearDemoKeyStates();
          const bsEl = demoKbEl.querySelector('.key[data-code="Backspace"]');
          if (bsEl) bsEl.classList.add('key-pressed');
          wrongTail = wrongTail.slice(0, -1);
          renderPromptInto(demoPromptEl, scenario.target, typedCount, wrongTail);

          if (!(await demoSleep(380, runToken))) return;
          if (bsEl) bsEl.classList.remove('key-pressed');
        }
      } else if (step.type === 'type') {
        for (const ch of step.text) {
          clearDemoKeyStates();
          setCallout(step.callout, step.featured ? 'active' : 'normal');

          const reachTargets = highlightExpectedKeys(demoKbEl, ch, false);
          demoHandRig.reachToTargets(reachTargets, step.featured ? 620 : 280);

          if (!(await demoSleep(step.featured ? 680 : 310, runToken))) return;

          // Depress the highlighted key(s) with green feedback
          const pressedCodes = reachTargets.map(t => t.code);
          clearDemoKeyStates();
          pressedCodes.forEach(code => {
            const kEl = demoKbEl.querySelector(`.key[data-code="${code}"]`);
            if (kEl) kEl.classList.add('key-pressed');
          });

          typedCount++;
          renderPromptInto(demoPromptEl, scenario.target, typedCount, '');

          if (!(await demoSleep(step.featured ? 520 : 190, runToken))) return;
          pressedCodes.forEach(code => {
            const kEl = demoKbEl.querySelector(`.key[data-code="${code}"]`);
            if (kEl) kEl.classList.remove('key-pressed');
          });
        }
      }
    }

    // Return hands gracefully to home row and celebrate completion
    demoHandRig.positionOnHomeKeys(false);
    setCallout('Great! Click "Start Level!" whenever you are ready.', 'done');

    if (!(await demoSleep(1500, runToken))) return;
  }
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

  document.querySelectorAll('#keyboard .key').forEach(k => {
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
