// The tutorial: a looping, hands-free demo of how to play. A monster walks in and stops,
// a pixel hand points at its label, then at a number pad whose matching numbers glow,
// then slowly presses one of them. It runs through EVEN, ODD, TENS, MORE and LESS, then a
// monster with several labels (cleared one at a time, leftmost first), then starts over
// until the player presses a key.
//
// This file only draws the demo. main.js decides when to start it (after a period with
// no number presses) and what happens when it ends (see the onExit callback).

// Label(s) demonstrated in each step, in order. Ranges are chosen so the label reads clearly.
// A step with `rules` shows one monster with several labels, cleared left to right.
const TUTORIAL_STEPS = [
  { rule: { type: "even" } },
  { rule: { type: "odd" } },
  { rule: { type: "tensPlace", min: 100, max: 999 } },
  { rule: { type: "moreThan", min: 3, max: 6 } },
  { rule: { type: "lessThan", min: 4, max: 7 } },
  { rules: [{ type: "odd" }, { type: "moreThan", min: 3, max: 6 }, { type: "even" }] },
];

// Timings in milliseconds. Everything is deliberately slow.
const TUT_WALK_MS = 2600;      // monster walks in
const TUT_AFTER_WALK_MS = 700; // pause once it has stopped
const TUT_TO_LABEL_MS = 1100;  // hand moves to the label
const TUT_AT_LABEL_MS = 1800;  // hand holds on the label
const TUT_HL_FADE_MS = 700;    // ONES/TENS/HUNDREDS: the answer digit's highlight fades in (matches the CSS)
const TUT_HL_HOLD_MS = 1000;   // ...and is shown before the hand moves on
const TUT_TO_PAD_MS = 1200;    // hand moves to the number pad
const TUT_AT_PAD_MS = 1500;    // hand holds over the pad
const TUT_TO_KEY_MS = 1000;    // hand moves over the key it will press
const TUT_PRESS_MS = 800;      // the press itself (finger comes down)
const TUT_FLY_MS = 450;        // the pressed number flies at the monster
const TUT_AFTER_PRESS_MS = 700;
const TUT_NEXT_LABEL_MS = 1200; // pause after one of several labels is knocked off

const TUT_FILL = 0.92; // the tutorial is scaled to fill this much of the screen
const TUT_MAX_SCALE = 2.5;

const TUT_CANCELLED = Symbol("tutorial cancelled");

class Tutorial {
  // root: the #tutorial element. onExit(wasNumber): called when the player ends the
  // tutorial; wasNumber is true if they ended it by pressing a number key.
  constructor({ root, onExit }) {
    this.root = root;
    this.onExit = onExit;
    this.active = false;
    this.content = root.querySelector("#tut-content");
    this.stage = root.querySelector("#tut-stage");
    this.arena = root.querySelector("#tut-arena");
    this.pad = root.querySelector("#tut-pad");
    this.hand = root.querySelector("#tut-hand");
    this.caption = root.querySelector("#tut-caption");
    this._cancel = null;
    this._onResize = () => this._fit();

    root.querySelector("#tut-player").appendChild(makePlayerSprite());
    this.hand.appendChild(makeHandSprite());

    // Number pad: 1 2 3 / 4 5 6 / 7 8 9 / 0 (centered under 8)
    this.keys = {};
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
      const key = document.createElement("div");
      key.className = "tut-key";
      key.dataset.key = n;
      key.textContent = n;
      this.pad.appendChild(key);
      this.keys[n] = key;
    }

    // Any key ends it. Captured before the rest of the page sees the key, so the key
    // doesn't also select a level, start the game, type into a box, etc.
    this._onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.dismiss(/^[0-9]$/.test(e.key));
    };
    // Clicking or tapping also ends it, so mouse and touch users aren't stuck.
    root.addEventListener("pointerdown", () => this.dismiss(false));
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.root.hidden = false;
    document.addEventListener("keydown", this._onKey, true);
    window.addEventListener("resize", this._onResize);
    this._fit();
    this._run();
  }

  // End the tutorial because the player pressed something.
  dismiss(wasNumber) {
    if (!this.active) return;
    this._stop();
    this.onExit(wasNumber);
  }

  _stop() {
    this.active = false;
    document.removeEventListener("keydown", this._onKey, true);
    window.removeEventListener("resize", this._onResize);
    if (this._cancel) this._cancel();
    this.root.hidden = true;
    this.arena.querySelectorAll(".monster, .shot").forEach((m) => m.remove());
    this._glow([]);
    for (const key of Object.values(this.keys)) key.classList.remove("pressed");
    this.hand.style.opacity = "0";
  }

  async _run() {
    try {
      for (let i = 0; this.active; i = (i + 1) % TUTORIAL_STEPS.length) {
        await this._playStep(TUTORIAL_STEPS[i], i);
      }
    } catch (err) {
      if (err !== TUT_CANCELLED) throw err;
    }
  }

  // Wait, but stop waiting (and unwind the whole demo) if the tutorial is dismissed.
  _wait(ms) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      this._cancel = () => {
        clearTimeout(timer);
        reject(TUT_CANCELLED);
      };
    });
  }

  // text is a string, or { text, parts } when part of it (an answer digit) is highlighted.
  _setCaption(text) {
    renderLabelContent(this.caption, typeof text === "string" ? { text, parts: null } : text);
  }

  // Light up the given number keys (and nothing else).
  _glow(digits) {
    for (const [n, key] of Object.entries(this.keys)) key.classList.toggle("glow", digits.includes(Number(n)));
  }

  // Scale the whole tutorial so it takes up most of the screen.
  _fit() {
    const c = this.content;
    const k = Math.min(
      (TUT_FILL * window.innerWidth) / c.offsetWidth,
      (TUT_FILL * window.innerHeight) / c.offsetHeight,
      TUT_MAX_SCALE,
    );
    c.style.transform = `scale(${k})`;
  }

  // Position of an element's top-center (plus dy), in the stage's own (unscaled) coordinates.
  _pointOf(el, dy = 0) {
    const r = el.getBoundingClientRect();
    const s = this.stage.getBoundingClientRect();
    const k = s.width / this.stage.offsetWidth; // how much the tutorial is scaled on screen
    return { x: (r.left + r.width / 2 - s.left) / k, y: (r.top - s.top) / k + dy };
  }

  // Put the hand's fingertip at (x, y) at once, fading the hand in.
  _handAppear(x, y) {
    const h = this.hand;
    h.style.transitionDuration = "0ms, 0ms, 300ms";
    h.style.opacity = "0";
    h.style.left = `${x - HAND_TIP.x}px`;
    h.style.top = `${y - HAND_TIP.y}px`;
    void h.offsetWidth; // apply before animating
    h.style.opacity = "1";
  }

  // Slide the hand so its fingertip ends at (x, y) after ms.
  _handTo(x, y, ms) {
    const h = this.hand;
    h.style.transitionDuration = `${ms}ms, ${ms}ms, 300ms`;
    h.style.left = `${x - HAND_TIP.x}px`;
    h.style.top = `${y - HAND_TIP.y}px`;
  }

  // The pressed number appears over the player's head and flies to the monster at (x, y).
  async _flyNumber(digit, x, y) {
    const shot = document.createElement("div");
    shot.className = "shot";
    shot.textContent = digit;
    shot.style.left = `${this.arena.clientWidth / 2}px`;
    shot.style.top = `${this.arena.clientHeight / 2 - SHOT_HEAD_OFFSET}px`;
    this.arena.appendChild(shot);
    await this._wait(SHOT_HOLD * 1000);
    shot.style.transition = `left ${TUT_FLY_MS}ms ease-in, top ${TUT_FLY_MS}ms ease-in`;
    shot.style.left = `${x}px`;
    shot.style.top = `${y}px`;
    await this._wait(TUT_FLY_MS);
    shot.remove();
  }

  // Show the labels on the tutorial monster, with only the leftmost one active. A place-value
  // label's answer digit is wrapped but not highlighted yet (step 2b fades it in).
  _renderLabels(el, labels) {
    el.replaceChildren(...labels.map((label, i) => {
      const span = document.createElement("span");
      span.className = i === 0 ? "label active" : "label";
      renderLabelContent(span, label);
      return span;
    }));
  }

  async _playStep(step, index) {
    const labels = (step.rules || [step.rule]).map(makeLabel);
    const multi = labels.length > 1;

    // 1. A monster walks in from alternating sides and stops beside the player.
    const fromLeft = index % 2 === 0;
    const w = this.arena.clientWidth;
    const y = this.arena.clientHeight * 0.58;
    const reach = Math.min(150, Math.max(90, w * 0.28));

    const monster = document.createElement("div");
    monster.className = "monster";
    const labelsEl = document.createElement("div");
    labelsEl.className = "labels";
    this._renderLabels(labelsEl, labels);
    const sprite = makeMonsterSprite(labels.length);
    monster.append(labelsEl, sprite);
    monster.style.transition = "none";
    monster.style.left = `${fromLeft ? -60 : w + 60}px`;
    monster.style.top = `${y}px`;
    this.arena.appendChild(monster);

    this._setCaption(multi ? `This monster has ${labels.length} labels!` : "A monster is coming!");
    void monster.offsetWidth;
    monster.style.transition = `left ${TUT_WALK_MS}ms linear`;
    const stopX = w / 2 + (fromLeft ? -reach : reach);
    monster.style.left = `${stopX}px`;
    await this._wait(TUT_WALK_MS + TUT_AFTER_WALK_MS);

    // Then each label in turn, always the leftmost one left.
    for (let i = 0; labels.length; i++) {
      const label = labels[0];
      const answers = [];
      for (let n = 1; n <= 9; n++) if (checkLabel(label, n)) answers.push(n);
      const digit = answers[Math.floor(Math.random() * answers.length)];
      const keyEl = this.keys[digit];

      // 2. The hand points at the (leftmost) label. The matching numbers start to glow.
      const atLabel = this._pointOf(labelsEl.children[0], -4);
      if (i === 0) {
        this._handAppear(atLabel.x, atLabel.y - 100);
        void this.hand.offsetWidth;
      }
      this._handTo(atLabel.x, atLabel.y, TUT_TO_LABEL_MS);
      await this._wait(TUT_TO_LABEL_MS);
      this._setCaption(!multi ? "Look at the label!" : i === 0 ? "Start with the LEFT label!" : "Now the next label!");
      this._glow(answers);
      await this._wait(TUT_AT_LABEL_MS);

      // 2b. ONES / TENS / HUNDREDS: the right digit on the label lights up.
      const digitEl = labelsEl.children[0].querySelector(".hl");
      if (digitEl) {
        digitEl.classList.add("on");
        await this._wait(TUT_HL_FADE_MS + TUT_HL_HOLD_MS);
      }

      // 3. The hand points at the number pad.
      const atPad = this._pointOf(this.pad, -8);
      this._handTo(atPad.x, atPad.y, TUT_TO_PAD_MS);
      this._setCaption({ text: label.prompt, parts: label.promptParts });
      await this._wait(TUT_TO_PAD_MS + TUT_AT_PAD_MS);

      // 4. It moves over one glowing key and slowly presses it. The glow stops and the
      // number flies at the monster: it knocks off the label, or the monster is gone.
      const overKey = this._pointOf(keyEl, -4);
      this._handTo(overKey.x, overKey.y, TUT_TO_KEY_MS);
      await this._wait(TUT_TO_KEY_MS + 400);
      const onKey = this._pointOf(keyEl, keyEl.offsetHeight / 2);
      this._handTo(onKey.x, onKey.y, TUT_PRESS_MS);
      await this._wait(TUT_PRESS_MS);
      keyEl.classList.add("pressed");
      this._glow([]);
      await this._flyNumber(digit, stopX, y);
      labels.shift();
      if (labels.length) {
        this._renderLabels(labelsEl, labels);
        setMonsterSpriteLevel(sprite, labels.length); // a weaker-looking monster, as in the game
        monster.classList.remove("zap");
        void monster.offsetWidth; // restart the flash
        monster.classList.add("zap");
        this._setCaption("One label down!");
      } else {
        monster.classList.add("pop");
        this._setCaption("Nice!");
      }
      await this._wait(labels.length ? TUT_NEXT_LABEL_MS : TUT_AFTER_PRESS_MS);

      // 5. The hand lifts off the key (and fades out once the monster is gone).
      this._handTo(overKey.x, overKey.y - 20, 500);
      if (!labels.length) this.hand.style.opacity = "0";
      await this._wait(labels.length ? 500 : 900);
      keyEl.classList.remove("pressed");
    }
    monster.remove();
  }
}
