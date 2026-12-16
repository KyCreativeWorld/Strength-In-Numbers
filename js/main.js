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

function show(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  window.scrollTo(0, 0);
  noteActivity();
}

// ---------- Main menu ----------

const levelsEl = document.getElementById("levels");
const startBtn = document.getElementById("start-btn");
let selectedId = null;

function renderMenu() {
  const levels = LevelStore.all();
  if (!levels.some((l) => l.id === selectedId)) selectedId = null; // nothing is highlighted until the player picks a level
  startBtn.disabled = !selectedId;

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
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", String(level.id === selectedId));
    const parts = [["num", i + 1], ["name", level.name], ["desc", levelSummary(level)]];
    for (const [cls, text] of parts) {
      const span = document.createElement("span");
      span.className = cls;
      span.textContent = text;
      btn.appendChild(span);
    }
    btn.addEventListener("click", () => {
      selectedId = level.id;
      renderMenu();
      levelsEl.children[i].focus();
    });
    levelsEl.appendChild(btn);
  });
}

// ---------- Game ----------

const gameArea = document.getElementById("game-area");
const answerInput = document.getElementById("answer");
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
  input: answerInput,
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
const charStartBtn = document.getElementById("char-start-btn");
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
    btn.addEventListener("click", () => {
      selectedCharacterId = character.id;
      setPlayerSprite(character); // the player in the level changes to match
      renderCharacters();
      charactersEl.children[i].focus();
    });
    charactersEl.appendChild(btn);
  });
}

// Pick a character and let the level begin.
function chooseCharacter(character) {
  selectedCharacterId = character.id;
  charOverlay.hidden = true;
  setPlayerSprite(character);
  game.resume();
  answerInput.focus();
}

charStartBtn.addEventListener("click", () => chooseCharacter(selectedCharacter()));

// Set up the level screen and start the level's game state.
function openLevel(level) {
  currentLevel = level;
  levelNameEl.textContent = level.name;
  overlay.hidden = true;
  quitOverlay.hidden = true;
  charOverlay.hidden = true;
  setPlayerSprite(selectedCharacter());
  show("game");
  game.start(level);
}

// Straight into a level with the character already chosen (used by "Play again").
function playLevel(level) {
  openLevel(level);
  answerInput.focus();
}

// From the menu: the level opens at once, but the monsters wait (frozen) until the
// player picks a character.
function enterLevel(level) {
  openLevel(level);
  game.pause();
  renderCharacters();
  charOverlay.hidden = false;
  characterShownAt = performance.now();
}

startBtn.addEventListener("click", () => {
  const level = LevelStore.get(selectedId);
  if (level) enterLevel(level);
});

function goToMenu() {
  game.stop();
  quitOverlay.hidden = true;
  charOverlay.hidden = true;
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
  answerInput.focus();
}

// Keyboard: in the game every digit key is an answer (0 = ask to quit the level, then
// 0 = quit / 1 = keep playing; on the score screen 1 = play again, 0 = menu);
// on the menu, 1-9 enter levels 1-9 and 0 enters level 10, where 1, 2 choose a character and
// start (0 goes back). Enter confirms the highlighted level or character.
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
    e.preventDefault(); // keep the digit out of the answer box; handled here instead
    if (!e.repeat) handleDigit(Number(e.key));
  } else if (e.key === "Enter" && !(e.target.closest && e.target.closest("button"))) {
    if (!screens.menu.hidden) startBtn.click();
    else if (!screens.game.hidden && !charOverlay.hidden) charStartBtn.click();
  }
});

// On-screen keyboards often don't report digit keys through keydown, so also read the
// answer box: the last character typed is the answer.
answerInput.addEventListener("input", () => {
  const digit = answerInput.value.slice(-1);
  answerInput.value = "";
  if (/^[0-9]$/.test(digit)) handleDigit(Number(digit));
});

// Clicking anywhere in the play area puts the cursor back in the answer box.
gameArea.addEventListener("click", () => {
  if (overlay.hidden) answerInput.focus();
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
  startBtn.disabled = true; // don't start a level that is about to be replaced
  await LevelStore.loadFromSheet();
  renderMenu();
  renderEditorList();
}
const reloadBtn = document.getElementById("reload-sheet");
reloadBtn.hidden = !Sheet.canRead();
reloadBtn.addEventListener("click", syncFromSheet);
if (Sheet.canRead()) syncFromSheet();
