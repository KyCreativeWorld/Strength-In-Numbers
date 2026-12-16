// Label rules: what can appear above a monster and how a typed number is checked.
// To add a new kind of label, add an entry here. The editor and the game pick it up
// automatically.
//
// Answers are single keypresses, 1 to 9 (0 goes back to the menu), so every label
// must be satisfiable by at least one digit from 1 to 9.
//
//   name   - shown in the level editor
//   param  - optional. If present, the label uses a number picked from a range
//            (e.g. MORE THAN 5, or 123 TENS). min/max are the allowed limits;
//            default is the starting range in the editor.
//   valid  - optional. Rejects param values that can't be answered (e.g. 105 TENS,
//            because the answer would be 0).
//   label  - text shown above the monster
//   parts  - optional. Splits the label into pieces so one can be highlighted, as
//            [{ text, hl }]. Used by the place-value labels to mark the answer digit.
//   prompt - instruction shown in the tutorial, e.g. "Press an ODD number!"
//   promptParts - optional, like parts, for the prompt (marks the answer digit in the tutorial's caption)
//   check  - returns true if the typed digit n satisfies the label
const RULE_TYPES = {
  odd: {
    name: "Odd",
    label: () => "ODD",
    prompt: () => "Press an ODD number!",
    check: (n) => n % 2 === 1,
  },
  even: {
    name: "Even",
    label: () => "EVEN",
    prompt: () => "Press an EVEN number!",
    check: (n) => n % 2 === 0,
  },
  moreThan: {
    name: "More than",
    param: { min: 1, max: 8, default: [1, 8] },
    label: (p) => `MORE THAN ${p}`,
    prompt: (p) => `Press a number LARGER THAN ${p}!`,
    check: (n, p) => n > p,
  },
  lessThan: {
    name: "Less than",
    param: { min: 2, max: 10, default: [2, 10] },
    label: (p) => `LESS THAN ${p}`,
    prompt: (p) => `Press a number SMALLER THAN ${p}!`,
    check: (n, p) => n < p,
  },
  multipleOf: {
    name: "Multiple of",
    param: { min: 2, max: 9, default: [2, 5] },
    label: (p) => `MULTIPLE OF ${p}`,
    prompt: (p) => `Press a MULTIPLE OF ${p}!`,
    check: (n, p) => n % p === 0,
  },
  // Place value: the label shows a number, and the answer is its digit in that place
  // (123 TENS -> 2, 123 HUNDREDS -> 3, 123 ONES -> 3).
  onesPlace: {
    name: "Ones digit",
    param: { min: 10, max: 9999, default: [10, 999] },
    valid: (p) => placeDigit(p, 1) !== 0,
    label: (p) => `${p} ONES`,
    parts: (p) => placeParts(p, 1, "ONES"),
    prompt: (p) => `Press the ONES digit of ${p}!`,
    promptParts: (p) => placePromptParts(p, 1, "ONES"),
    check: (n, p) => n === placeDigit(p, 1),
  },
  tensPlace: {
    name: "Tens digit",
    param: { min: 10, max: 9999, default: [10, 999] },
    valid: (p) => placeDigit(p, 10) !== 0,
    label: (p) => `${p} TENS`,
    parts: (p) => placeParts(p, 10, "TENS"),
    prompt: (p) => `Press the TENS digit of ${p}!`,
    promptParts: (p) => placePromptParts(p, 10, "TENS"),
    check: (n, p) => n === placeDigit(p, 10),
  },
  hundredsPlace: {
    name: "Hundreds digit",
    param: { min: 100, max: 9999, default: [100, 999] },
    valid: (p) => placeDigit(p, 100) !== 0,
    label: (p) => `${p} HUNDREDS`,
    parts: (p) => placeParts(p, 100, "HUNDREDS"),
    prompt: (p) => `Press the HUNDREDS digit of ${p}!`,
    promptParts: (p) => placePromptParts(p, 100, "HUNDREDS"),
    check: (n, p) => n === placeDigit(p, 100),
  },
};

// Label pieces for a place-value label: each digit of the number, with the digit in the
// given place marked (hl), then the word (TENS, ...).
function placeParts(num, place, word) {
  const digits = String(num);
  const marked = digits.length - 1 - Math.round(Math.log10(place));
  const parts = [...digits].map((text, i) => ({ text, hl: i === marked }));
  parts.push({ text: ` ${word}` });
  return parts;
}

// Same idea for the tutorial's instruction ("Press the TENS digit of 392!"): the answer digit is marked.
function placePromptParts(num, place, word) {
  const digits = String(num);
  const marked = digits.length - 1 - Math.round(Math.log10(place));
  return [
    { text: `Press the ${word} digit of ` },
    ...[...digits].map((text, i) => ({ text, hl: i === marked })),
    { text: "!" },
  ];
}

// Digit of num in a place: place 1 = ones, 10 = tens, 100 = hundreds.
function placeDigit(num, place) {
  return Math.floor(num / place) % 10;
}

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function isUsableParam(def, p) {
  return !def.valid || def.valid(p);
}

// True if at least one number in min..max can be used for this rule.
function hasUsableParam(def, min, max) {
  for (let p = min; p <= max; p++) if (isUsableParam(def, p)) return true;
  return false;
}

// Pick a random usable number in min..max (callers check hasUsableParam first).
function pickParam(def, min, max) {
  for (let i = 0; i < 40; i++) {
    const p = randInt(min, max);
    if (isUsableParam(def, p)) return p;
  }
  for (let p = min; p <= max; p++) if (isUsableParam(def, p)) return p; // rare: sparse range
  return min;
}

// Turn a level's rule config ({type, min, max}) into a concrete label ({type, p, text}).
function makeLabel(rule) {
  const def = RULE_TYPES[rule.type];
  const p = def.param ? pickParam(def, rule.min, rule.max) : null;
  return { type: rule.type, p, text: def.label(p), parts: def.parts ? def.parts(p) : null, prompt: def.prompt(p), promptParts: def.promptParts ? def.promptParts(p) : null };
}

function checkLabel(label, n) {
  return RULE_TYPES[label.type].check(n, label.p);
}

// Fill a label element with a label's text, marking the highlighted piece if it has one.
function renderLabelContent(el, label) {
  if (!label.parts) {
    el.textContent = label.text;
    return;
  }
  el.textContent = "";
  for (const part of label.parts) {
    if (part.hl) {
      const mark = document.createElement("span");
      mark.className = "hl";
      mark.textContent = part.text;
      el.appendChild(mark);
    } else {
      el.append(part.text);
    }
  }
}
