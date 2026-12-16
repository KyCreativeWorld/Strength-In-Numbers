// The game engine: spawns monsters, moves them toward the player, and checks answers.
// It knows nothing about menus. main.js creates it and tells it which level to play.

const CONTACT_DISTANCE = 44; // px from the center at which a monster reaches the player
const SPAWN_INSET = 34;      // px from the side/bottom edge where monsters appear
const SPAWN_INSET_TOP = 76;  // px from the top edge (more room for the labels)
const POINTS_MAX = 100;      // points for defeating a monster right as it appears
const POINTS_MIN = 10;       // points for defeating it just before it reaches the player
const LABEL_MARGIN = 6;      // px labels keep from the left/right edges
const SHOT_HEAD_OFFSET = 48; // px above the player's center where a typed number appears
const SHOT_HOLD = 0.12;      // seconds a number hovers over the player's head before it flies
const SHOT_MIN_FLIGHT = 0.22; // seconds; flight time grows with distance up to the max
const SHOT_MAX_FLIGHT = 0.52;
const END_DELAY = 0.9;       // seconds after the last monster is gone before the level ends (lets the final points show)
const ONE_AT_A_TIME_GAP = 1.2; // seconds between one monster leaving and the next appearing (EASY)

// Difficulty changes a level's speed and spawning. HARD plays the level exactly as it is set up.
//   travelScale - multiplies the level's travel time (bigger = slower monsters)
//   spawnScale  - multiplies the wait between monsters
//   oneAtATime  - the next monster waits until the one on screen is gone
const DIFFICULTIES = [
  { id: "easy", name: "EASY", desc: "Extra slow, one at a time", travelScale: 2.25, spawnScale: 1, oneAtATime: true },
  { id: "medium", name: "MEDIUM", desc: "Slower, longer waits", travelScale: 1.5, spawnScale: 1.75, oneAtATime: false },
  { id: "hard", name: "HARD", desc: "Full speed", travelScale: 1, spawnScale: 1, oneAtATime: false },
];

class Game {
  constructor({ area, monstersEl, shotsEl, heartsEl, remainingEl, scoreEl, input, onEnd }) {
    this.area = area;
    this.monstersEl = monstersEl;
    this.shotsEl = shotsEl;
    this.heartsEl = heartsEl;
    this.remainingEl = remainingEl;
    this.scoreEl = scoreEl;
    this.input = input;
    this.onEnd = onEnd;
    this.running = false;
    this.raf = 0;
    this.tick = this.tick.bind(this);
  }

  start(level, difficulty = DIFFICULTIES[DIFFICULTIES.length - 1]) {
    this.stop();
    this.level = level;
    this.difficulty = difficulty;
    this.travelTime = level.travelTime * difficulty.travelScale;
    this.spawnInterval = level.spawnInterval * difficulty.spawnScale;
    this.lives = level.lives;
    this.spawned = 0;
    this.resolved = 0; // monsters defeated or that reached the player
    this.score = 0;
    this.endDelay = END_DELAY;
    this.monsters = [];
    this.shots = []; // numbers in flight
    this.spawnTimer = 0.5;
    this.monstersEl.innerHTML = "";
    this.shotsEl.innerHTML = "";
    this.input.value = "";
    this.updateHud();
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    this.paused = false;
    cancelAnimationFrame(this.raf);
  }

  // Freeze a level in progress (monsters stop moving and spawning) until resume().
  pause() {
    if (!this.running) return;
    this.stop();
    this.paused = true;
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.running = true;
    this.last = performance.now(); // don't count the paused time
    this.raf = requestAnimationFrame(this.tick);
  }

  tick(now) {
    if (!this.running) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;

    if (this.spawned < this.level.monsterCount) {
      if (this.difficulty.oneAtATime && this.monsters.length) {
        // Wait while a monster is still on screen; the countdown starts once it is gone.
        this.spawnTimer = this.spawned ? ONE_AT_A_TIME_GAP : this.spawnTimer;
      } else {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawn();
          this.spawnTimer = this.spawnInterval;
        }
      }
    }

    const w = this.area.clientWidth;
    const h = this.area.clientHeight;
    for (const m of this.monsters) {
      // A monster that was just defeated keeps walking (for show only) until the number reaches it.
      if (m.dead && !m.dying) continue;
      m.t = Math.min(1, m.t + dt / this.travelTime);
      const x = (m.sx + (0.5 - m.sx) * m.t) * w;
      const y = (m.sy + (0.5 - m.sy) * m.t) * h;
      m.x = x;
      m.y = y;
      m.el.style.left = `${x}px`;
      m.el.style.top = `${y}px`;

      // Slide the label strip sideways if it would stick out of the play area.
      const half = m.labelsWidth / 2;
      const shift = Math.min(Math.max(x - half, LABEL_MARGIN), w - LABEL_MARGIN - m.labelsWidth) - (x - half);
      m.labelsEl.style.transform = `translateX(calc(-50% + ${shift}px))`;
      if (!m.dead && (m.t >= 1 || Math.hypot(x - w / 2, y - h / 2) < CONTACT_DISTANCE)) {
        this.hitPlayer(m);
        if (!this.running) return;
      }
    }

    this.moveShots(dt);

    // Win once every monster is resolved and the last numbers have landed (after a short
    // pause so the last points popup can be seen).
    if (this.resolved >= this.level.monsterCount && !this.shots.length) {
      this.endDelay -= dt;
      if (this.endDelay <= 0) {
        this.end(true);
        return;
      }
    }
    this.raf = requestAnimationFrame(this.tick);
  }

  // Fly each number toward its monster (following it if it is still moving).
  moveShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.elapsed += dt;
      const p = Math.min(1, Math.max(0, (s.elapsed - SHOT_HOLD) / s.flight));
      s.el.style.left = `${s.sx + (s.m.x - s.sx) * p}px`;
      s.el.style.top = `${s.sy + (s.m.y - s.sy) * p}px`;
      if (p >= 1) {
        this.shots.splice(i, 1);
        this.landShot(s);
      }
    }
  }

  // The hit shows when the number arrives: a flash, or the monster popping if it was defeated.
  landShot(s) {
    s.el.remove();
    s.m.dying = false; // stops walking
    if (s.defeated) {
      this.removeLater(s.m, "pop");
      this.showPoints(s.m);
    } else {
      setMonsterSpriteLevel(s.m.sprite, s.m.labels.length); // one label fewer: a weaker-looking monster
      this.flash(s.m.el, "zap");
    }
  }

  // "+50" fades in where the monster was, then floats up as it slowly fades away.
  showPoints(m) {
    const el = document.createElement("div");
    el.className = "points";
    el.textContent = `+${m.points}`;
    el.style.left = `${m.x}px`;
    el.style.top = `${m.y}px`;
    this.shotsEl.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }

  makeShotEl(n, cls = "") {
    const el = document.createElement("div");
    el.className = `shot ${cls}`.trim();
    el.textContent = n;
    el.style.left = `${this.area.clientWidth / 2}px`;
    el.style.top = `${this.area.clientHeight / 2 - SHOT_HEAD_OFFSET}px`;
    this.shotsEl.appendChild(el);
    return el;
  }

  // A number that hits a monster: appears over the player's head, then flies at it.
  fireShot(n, m, defeated) {
    const el = this.makeShotEl(n);
    const sx = this.area.clientWidth / 2;
    const sy = this.area.clientHeight / 2 - SHOT_HEAD_OFFSET;
    const dist = Math.hypot(m.x - sx, m.y - sy);
    const flight = Math.min(SHOT_MAX_FLIGHT, Math.max(SHOT_MIN_FLIGHT, dist / 1000));
    this.shots.push({ el, m, defeated, sx, sy, flight, elapsed: 0 });
  }

  // A number that hits nothing: appears over the head, rises, and fades out in red.
  missShot(n) {
    const el = this.makeShotEl(n, "miss");
    setTimeout(() => el.remove(), 800);
  }

  spawn() {
    this.spawned++;
    const count = randInt(this.level.labelsMin, this.level.labelsMax);
    const labels = [];
    for (let i = 0; i < count; i++) {
      const rule = this.level.rules[Math.floor(Math.random() * this.level.rules.length)];
      labels.push(makeLabel(rule));
    }

    // Start just inside a random side of the play area (leaving room for the labels),
    // stored as fractions of the area size so resizing the window still works.
    const w = this.area.clientWidth;
    const h = this.area.clientHeight;
    const side = Math.floor(Math.random() * 4);
    const r = 0.1 + Math.random() * 0.8;
    const top = SPAWN_INSET_TOP / h;
    const edgeX = SPAWN_INSET / w;
    const edgeY = SPAWN_INSET / h;
    const [sx, sy] = [[r, top], [1 - edgeX, r], [r, 1 - edgeY], [edgeX, r]][side];

    const el = document.createElement("div");
    el.className = "monster";
    const labelsEl = document.createElement("div");
    labelsEl.className = "labels";
    const sprite = makeMonsterSprite(labels.length); // the picture depends on how many labels it has
    el.append(labelsEl, sprite);
    this.monstersEl.appendChild(el);

    const m = { el, labelsEl, sprite, labels, sx, sy, x: sx * w, y: sy * h, t: 0, dead: false };
    this.renderLabels(m);
    this.monsters.push(m);
  }

  renderLabels(m) {
    m.labelsEl.innerHTML = "";
    m.labels.forEach((label, i) => {
      const span = document.createElement("span");
      span.className = i === 0 ? "label active" : "label";
      renderLabelContent(span, label);
      m.labelsEl.appendChild(span);
    });
    m.labelsWidth = m.labelsEl.offsetWidth;
  }

  // Check an answer (one digit, 1-9) against the leftmost label of every monster on screen.
  // Every monster it satisfies loses that label, so one answer can hit several monsters.
  answer(n) {
    if (!this.running) return;
    let hits = 0;
    for (const m of this.monsters) {
      if (m.dead || !checkLabel(m.labels[0], n)) continue;
      hits++;
      m.labels.shift();
      const defeated = !m.labels.length;
      if (defeated) {
        this.defeat(m); // scored now, at the monster's current position along its walk
        m.dying = true; // but it keeps walking, harmlessly, until the number lands
      } else {
        this.renderLabels(m);
      }
      this.fireShot(n, m, defeated); // a defeated monster keeps its last label until this lands
    }
    if (!hits) this.missShot(n);
    this.input.value = hits ? "" : String(n); // a hit flies off to the monster; a miss stays in the box
    this.flash(this.input, hits ? "hit" : "miss");
  }

  // The earlier a monster is defeated (the less of its walk it has covered), the more points.
  // It counts right away; the monster itself pops when the number reaches it.
  defeat(m) {
    m.dead = true;
    this.resolved++;
    m.points = Math.round(POINTS_MIN + (POINTS_MAX - POINTS_MIN) * (1 - m.t));
    this.score += m.points;
    this.updateHud();
  }

  hitPlayer(m) {
    m.dead = true;
    this.resolved++;
    this.lives--;
    this.removeLater(m, "pop");
    this.flash(this.area, "shake");
    this.updateHud();
    if (this.lives <= 0) this.end(false);
  }

  removeLater(m, cls) {
    m.el.classList.add(cls);
    setTimeout(() => {
      m.el.remove();
      this.monsters = this.monsters.filter((x) => x !== m);
    }, 300);
  }

  flash(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth; // restart the animation
    el.classList.add(cls);
  }

  updateHud() {
    this.heartsEl.innerHTML = "";
    for (let i = 0; i < this.level.lives; i++) {
      const span = document.createElement("span");
      span.innerHTML = heartSVG(i < this.lives);
      this.heartsEl.appendChild(span);
    }
    this.heartsEl.setAttribute("aria-label", `${this.lives} hearts left`);
    this.scoreEl.textContent = `Score: ${this.score}`;
    this.remainingEl.textContent = `Monsters: ${this.level.monsterCount - this.resolved}`;
  }

  end(won) {
    if (!this.running) return;
    this.stop();
    this.onEnd(won, this.score);
  }
}
