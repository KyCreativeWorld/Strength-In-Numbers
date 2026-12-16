// Wires the screens together: main menu, game, and level editor.

const syncStatusEl = document.getElementById("sync-status");
LevelStore.onStatus = (text, kind) => {
  syncStatusEl.textContent = text;
  syncStatusEl.dataset.kind = kind;
};
LevelStore.init();

const screens = {
  menu: document.getElementById("menu-screen"),
  game: document.getElementById("game-screen"),
  editor: document.getElementById("editor-screen"),
  edit: document.getElementById("edit-screen"),
};

// Time of the last number press or screen change; the tutorial starts when this is old enough.
let lastActivity = performance.now();
function noteActivity() {
  lastActivity = performance.now();
}

// Scale the visible menu/game screen so it takes up most of the window.
const FIT_FILL = 0.94;
const FIT_MAX_SCALE = 2.5;
const mainEl = document.querySelector("main");
function fitScreen() {
  const el = [screens.menu, screens.game].find((s) => !s.hidden);
  mainEl.classList.toggle("fit-mode", !!el);
  if (!el) return;
  const k = Math.min(
    (FIT_FILL * window.innerWidth) / el.offsetWidth,
    (FIT_FILL * window.innerHeight) / el.offsetHeight,
    FIT_MAX_SCALE,
  );
  el.style.transform = `scale(${k})`;
}
window.addEventListener("resize", fitScreen);
document.fonts.ready.then(fitScreen); // text sizes change once the pixel font has loaded

function show(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  window.scrollTo(0, 0);
  fitScreen();
  noteActivity();
}

// ---------- Main menu ----------

const levelsEl = document.getElementById("levels");

function renderMenu() {
  const levels = LevelStore.all();
  levelsEl.innerHTML = "";
  if (!levels.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "No levels. Use Edit levels to add some.";
    levelsEl.appendChild(p);
  }
  levels.forEach((level, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "level";
    const parts = [["num", i + 1], ["name", level.name], ["desc", levelSummary(level)]];
    for (const [cls, text] of parts) {
      const span = document.createElement("span");
      span.className = cls;
      span.textContent = text;
      btn.appendChild(span);
    }
    btn.addEventListener("click", () => enterLevel(level));
    levelsEl.appendChild(btn);
  });
  fitScreen(); // the number of levels changes how tall the menu is
}

// ---------- Game ----------

const gameArea = document.getElementById("game-area");
const overlay = document.getElementById("end-overlay");
const quitOverlay = document.getElementById("quit-overlay");
const levelNameEl = document.getElementById("game-level-name");
let currentLevel = null;
let overlayShownAt = 0;
const END_KEY_DELAY_MS = 800;
let quitShownAt = 0;
const QUIT_KEY_DELAY_MS = 400; // stops a double-tap of 0 from quitting before the prompt is read

const game = new Game({
  area: gameArea,
  monstersEl: document.getElementById("monsters"),
  shotsEl: document.getElementById("shots"),
  heartsEl: document.getElementById("hearts"),
  remainingEl: document.getElementById("remaining"),
  scoreEl: document.getElementById("score"),
  onEnd(won, score) {
    document.getElementById("end-message").textContent = won ? "You win!" : "Oh no!";
    document.getElementById("end-sub").textContent = won
      ? "All the monsters are gone."
      : "The monsters got you. Try again?";
    document.getElementById("end-score").textContent = score;
    overlayShownAt = performance.now();
    overlay.hidden = false;
    document.getElementById("retry-btn").focus();
  },
});

const playerEl = document.getElementById("player");
function setPlayerSprite(character) {
  playerEl.replaceChildren(makePlayerSprite(character));
}

// ---------- Character selection (inside the level) ----------

const charOverlay = document.getElementById("char-overlay");
const charactersEl = document.getElementById("characters");
let selectedCharacterId = CHARACTERS[0].id;
let characterShownAt = 0;
const CHARACTER_KEY_DELAY_MS = 300; // stops a double-tap of a level's number from also picking a character

function selectedCharacter() {
  return CHARACTERS.find((c) => c.id === selectedCharacterId) || CHARACTERS[0];
}

function renderCharacters() {
  charactersEl.innerHTML = "";
  CHARACTERS.forEach((character, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "level";
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(character.id === selectedCharacterId));
    btn.appendChild(makePlayerSprite(character));
    for (const [cls, text] of [["num", i + 1], ["name", character.name]]) {
      const span = document.createElement("span");
      span.className = cls;
      span.textContent = text;
      btn.appendChild(span);
    }
    btn.addEventListener("click", () => chooseCharacter(character)); // same as pressing its number
    charactersEl.appendChild(btn);
  });
}

// Pick a character, then choose how hard the level plays.
function chooseCharacter(character) {
  selectedCharacterId = character.id;
  charOverlay.hidden = true;
  setPlayerSprite(character);
  openDifficulty();
}

function backToCharacters() {
  diffOverlay.hidden = true;
  renderCharacters();
  charOverlay.hidden = false;
  characterShownAt = performance.now();
}

// ---------- Difficulty (inside the level, after the character) ----------

const diffOverlay = document.getElementById("diff-overlay");
const difficultiesEl = document.getElementById("difficulties");
const difficultyEl = document.getElementById("game-difficulty");
let selectedDifficulty = DIFFICULTIES[DIFFICULTIES.length - 1]; // HARD: the level as it is set up
let difficultyShownAt = 0;

function renderDifficulties() {
  difficultiesEl.innerHTML = "";
  DIFFICULTIES.forEach((difficulty, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "level";
    for (const [cls, text] of [["num", i + 1], ["name", difficulty.name], ["desc", difficulty.desc]]) {
      const span = document.createElement("span");
      span.className = cls;
      span.textContent = text;
      btn.appendChild(span);
    }
    btn.addEventListener("click", () => chooseDifficulty(difficulty));
    difficultiesEl.appendChild(btn);
  });
}

function openDifficulty() {
  renderDifficulties();
  diffOverlay.hidden = false;
  difficultyShownAt = performance.now();
}

// Start the level fresh at the chosen difficulty, after its mini tutorial.
function chooseDifficulty(difficulty) {
  selectedDifficulty = difficulty;
  diffOverlay.hidden = true;
  difficultyEl.textContent = difficulty.name;
  game.start(currentLevel, difficulty);
  showLevelTip(currentLevel);
}

// ---------- Mini tutorial at the start of every level ----------
// One quick example of each kind of label in the level (its prompt, with the right numbers
// glowing). A level with monsters that have several labels shows only how those work
// instead (its label kinds have been seen in earlier levels). Any number
// skips it, and "Play again" doesn't show it, so it doesn't drag for players who know it.

const levelTip = document.getElementById("level-tip");
const levelTipCaption = document.getElementById("level-tip-caption");
const levelTipDemo = document.getElementById("level-tip-demo");
const levelTipArrow = document.getElementById("level-tip-arrow");
const levelTipLabels = document.getElementById("level-tip-labels");
const levelTipMonster = document.getElementById("level-tip-monster");
const levelTipKeys = document.getElementById("level-tip-keys");
const TIP_TYPE_MS = 3200;  // time on each kind of label
const TIP_MULTI_MS = 2800; // time on each half of the multi-label example
const TIP_GO_MS = 700;     // time on "Go!"
// Fixed examples for some label kinds, so every player sees the same easy-to-read ones.
const TIP_EXAMPLES = {
  moreThan: { type: "moreThan", min: 5, max: 5 }, // MORE THAN 5
  lessThan: { type: "lessThan", min: 6, max: 6 }, // LESS THAN 6
};
let levelTipTimer = 0;
let levelTipShownAt = 0;

for (let n = 1; n <= 9; n++) {
  const key = document.createElement("div");
  key.className = "tut-key";
  key.textContent = n;
  levelTipKeys.appendChild(key);
}

function answersFor(label) {
  const answers = [];
  for (let n = 1; n <= 9; n++) if (checkLabel(label, n)) answers.push(n);
  return answers;
}

function randomOf(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Show one frame of the tip: the caption, the monster with its labels (leftmost active),
// the arrow (over the leftmost label, or over its answer digit with digit: true) or not,
// and which keys glow.
function showTipFrame({ caption, labels, arrow = false, digit = false, glow = [] }) {
  renderLabelContent(levelTipCaption, typeof caption === "string" ? { text: caption, parts: null } : caption);
  levelTipLabels.replaceChildren(...labels.map((label, i) => {
    const span = document.createElement("span");
    span.className = i === 0 ? "label active" : "label";
    if (i === 0 && digit) renderLabelContent(span, label); // marks the answer digit
    else span.textContent = label.text;
    return span;
  }));
  levelTipArrow.hidden = !arrow;
  if (arrow) {
    const first = levelTipLabels.children[0];
    const target = (digit && first.querySelector(".hl")) || first;
    // Measured on screen, then undone by the screen's scale, as the arrow's left is unscaled.
    const demo = levelTipDemo.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const k = demo.width / levelTipDemo.offsetWidth;
    levelTipArrow.style.left = `${(r.left + r.width / 2 - demo.left) / k}px`;
  }
  [...levelTipKeys.children].forEach((key, i) => key.classList.toggle("glow", glow.includes(i + 1)));
}

function showLevelTip(level) {
  game.pause(); // the monsters wait until the tip is over
  const sprite = makeMonsterSprite(1);
  levelTipMonster.replaceChildren(sprite);
  const frames = [];

  // One example per kind of label (the first rule of each type), unless multi-label.
  const seen = new Set();
  for (const rule of level.labelsMax > 1 ? [] : level.rules) {
    if (seen.has(rule.type)) continue;
    seen.add(rule.type);
    const label = makeLabel(TIP_EXAMPLES[rule.type] || rule);
    const place = !!label.parts; // ONES / TENS / HUNDREDS: point at and mark the answer digit
    frames.push({ ms: TIP_TYPE_MS, level: 1, caption: { text: label.prompt, parts: label.promptParts }, labels: [label], arrow: place, digit: place, glow: answersFor(label) });
  }

  // Monsters with several labels: the leftmost first, then the next.
  if (level.labelsMax > 1) {
    const first = randomOf(level.rules);
    const others = level.rules.filter((r) => r.type !== first.type);
    const a = makeLabel(first);
    const b = makeLabel(others.length ? randomOf(others) : first);
    frames.push({ ms: TIP_MULTI_MS, level: 2, caption: "Start with the LEFT label!", labels: [a, b], arrow: true, glow: answersFor(a) });
    frames.push({ ms: TIP_MULTI_MS, level: 1, zap: true, caption: "Then the next one!", labels: [b], arrow: true, glow: answersFor(b) });
  }
  frames.push({ ms: TIP_GO_MS, caption: "Go!", labels: [], glow: [] });

  levelTip.hidden = false;
  levelTipShownAt = performance.now();
  const play = (i) => {
    if (i >= frames.length) return endLevelTip();
    const f = frames[i];
    levelTipMonster.hidden = !f.labels.length;
    if (f.level) setMonsterSpriteLevel(sprite, f.level);
    showTipFrame(f);
    if (f.zap) game.flash(levelTipDemo, "zap"); // the left label was just knocked off
    levelTipTimer = setTimeout(() => play(i + 1), f.ms);
  };
  play(0);
}

// Close the tip; the level carries on unless it's being left (resume = false).
function endLevelTip(resume = true) {
  clearTimeout(levelTipTimer);
  if (levelTip.hidden) return;
  levelTip.hidden = true;
  if (resume) game.resume();
}

// Set up the level screen and start the level's game state.
function openLevel(level) {
  currentLevel = level;
  levelNameEl.textContent = level.name;
  overlay.hidden = true;
  quitOverlay.hidden = true;
  charOverlay.hidden = true;
  diffOverlay.hidden = true;
  endLevelTip(false);
  difficultyEl.textContent = selectedDifficulty.name;
  setPlayerSprite(selectedCharacter());
  show("game");
  game.start(level, selectedDifficulty);
}

// Straight into a level with the character and difficulty already chosen (used by "Play again").
function playLevel(level) {
  openLevel(level);
}

// From the menu: the level opens at once, but the monsters wait (frozen) until the
// player picks a character and then a difficulty.
function enterLevel(level) {
  openLevel(level);
  difficultyEl.textContent = ""; // shown once one is chosen
  game.pause();
  renderCharacters();
  charOverlay.hidden = false;
  characterShownAt = performance.now();
}

function goToMenu() {
  game.stop();
  quitOverlay.hidden = true;
  charOverlay.hidden = true;
  diffOverlay.hidden = true;
  endLevelTip(false);
  show("menu");
}

// The 0 key asks before leaving a level, and freezes the level while it asks.
function openQuitPrompt() {
  game.pause();
  quitOverlay.hidden = false;
  quitShownAt = performance.now();
  document.getElementById("keep-btn").focus();
}

function closeQuitPrompt() {
  quitOverlay.hidden = true;
  game.resume();
}

// Keyboard: in the game every digit key is an answer (0 = ask to quit the level, then
// 0 = quit / 1 = keep playing; on the score screen 1 = play again, 0 = menu);
// on the menu, 1-9 enter levels 1-9 and 0 enters level 10 (clicking a level does the same), where 1, 2 choose a
// character, then 1, 2, 3 choose EASY / MEDIUM / HARD and start (0 goes back a step).
function handleDigit(digit) {
  noteActivity();
  if (tutorial.active) { // the tutorial normally catches keys first; this covers on-screen keyboards
    tutorial.dismiss(true);
    return;
  }
  if (!screens.game.hidden) {
    if (!charOverlay.hidden) {
      // Character choice: 1, 2, ... pick a character and start; 0 goes back to the menu.
      if (performance.now() - characterShownAt < CHARACTER_KEY_DELAY_MS) return;
      if (digit === 0) goToMenu();
      else if (CHARACTERS[digit - 1]) chooseCharacter(CHARACTERS[digit - 1]);
    } else if (!diffOverlay.hidden) {
      // Difficulty: 1 = EASY, 2 = MEDIUM, 3 = HARD; 0 goes back to the characters.
      if (performance.now() - difficultyShownAt < CHARACTER_KEY_DELAY_MS) return;
      if (digit === 0) backToCharacters();
      else if (DIFFICULTIES[digit - 1]) chooseDifficulty(DIFFICULTIES[digit - 1]);
    } else if (!levelTip.hidden) {
      // Mini tutorial: any number skips it (and isn't counted as an answer).
      if (performance.now() - levelTipShownAt < CHARACTER_KEY_DELAY_MS) return; // not the difficulty key again
      endLevelTip();
    } else if (!quitOverlay.hidden) {
      // Quit prompt: 0 = quit, 1 = keep playing. Other numbers are ignored.
      if (digit === 1) closeQuitPrompt();
      else if (digit === 0 && performance.now() - quitShownAt > QUIT_KEY_DELAY_MS) goToMenu();
    } else if (overlay.hidden) {
      if (digit === 0) openQuitPrompt();
      else game.answer(digit);
    } else if (performance.now() - overlayShownAt > END_KEY_DELAY_MS) {
      // Score screen: 1 = play again, 0 = menu. The short delay stops a last answer
      // that's still being pressed from skipping past the score.
      if (digit === 1) playLevel(currentLevel);
      else if (digit === 0) goToMenu();
    }
  } else if (!screens.menu.hidden) {
    const level = LevelStore.all()[digit === 0 ? 9 : digit - 1];
    if (level) enterLevel(level);
  }
}

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (screens.game.hidden && screens.menu.hidden) return; // editor screens need normal typing
  if (/^[0-9]$/.test(e.key)) {
    e.preventDefault(); // handled here, not by whatever has focus
    if (!e.repeat) handleDigit(Number(e.key));
  }
});

document.getElementById("quit-btn").addEventListener("click", goToMenu);
document.getElementById("retry-btn").addEventListener("click", () => playLevel(currentLevel));
document.getElementById("keep-btn").addEventListener("click", closeQuitPrompt);
document.getElementById("quit-confirm-btn").addEventListener("click", goToMenu);
document.getElementById("menu-btn").addEventListener("click", () => show("menu"));

// ---------- Tutorial ----------

const TUTORIAL_IDLE_MS = 30000; // no number presses for this long starts the tutorial
let gamePausedByTutorial = false;

const tutorial = new Tutorial({
  root: document.getElementById("tutorial"),
  onExit(wasNumber) {
    noteActivity();
    if (wasNumber) {
      // A number press always lands on the main menu.
      if (!screens.menu.hidden) return;
      goToMenu();
    } else if (gamePausedByTutorial) {
      game.resume(); // any other key: carry on with the level
    }
    gamePausedByTutorial = false;
  },
});

// Check once a second. It can start on the main menu, or during a level (which it pauses),
// but not on the score screen or in the level editor.
setInterval(() => {
  if (tutorial.active || performance.now() - lastActivity < TUTORIAL_IDLE_MS) return;
  const onMenu = !screens.menu.hidden;
  const inLevel = !screens.game.hidden && overlay.hidden && game.running;
  if (!onMenu && !inLevel) return;
  if (inLevel) {
    game.pause();
    gamePausedByTutorial = true;
  }
  tutorial.start();
}, 1000);

// ---------- Editor ----------

document.getElementById("edit-levels-btn").addEventListener("click", () => show("editor"));
document.getElementById("editor-back").addEventListener("click", () => show("menu"));
const { renderList: renderEditorList } = initEditor({ show, onLevelsChanged: renderMenu });

renderMenu();

// Pull levels from the Google Sheet (if configured) and refresh the screens.
async function syncFromSheet() {
  await LevelStore.loadFromSheet();
  renderMenu();
  renderEditorList();
}
const reloadBtn = document.getElementById("reload-sheet");
reloadBtn.hidden = !Sheet.canRead();
reloadBtn.addEventListener("click", syncFromSheet);
if (Sheet.canRead()) syncFromSheet();
