// Level format and the built-in starter levels.
//
// A level looks like:
// {
//   id: "lvl-abc123",
//   name: "Odds & Evens",
//   lives: 3,             // hearts the player has
//   monsterCount: 8,      // monsters to defeat to win
//   travelTime: 16,       // seconds for a monster to walk from the edge to the player
//   spawnInterval: 4,     // seconds between new monsters
//   labelsMin: 1,         // labels per monster (random between min and max)
//   labelsMax: 1,
//   rules: [{ type: "odd" }, { type: "moreThan", min: 1, max: 9 }]  // see rules.js
// }

const LEVEL_LIMITS = {
  lives: { min: 1, max: 10, step: 1 },
  monsterCount: { min: 1, max: 100, step: 1 },
  travelTime: { min: 3, max: 60, step: 1 },
  spawnInterval: { min: 0.5, max: 20, step: 0.5 },
  labels: { min: 1, max: 5, step: 1 },
};

const DEFAULT_LEVELS = [
  {
    name: "Odds & Evens",
    lives: 3, monsterCount: 8, travelTime: 16, spawnInterval: 4,
    labelsMin: 1, labelsMax: 1,
    rules: [{ type: "odd" }, { type: "even" }],
  },
  {
    name: "More or Less",
    lives: 3, monsterCount: 8, travelTime: 16, spawnInterval: 4,
    labelsMin: 1, labelsMax: 1,
    rules: [
      { type: "moreThan", min: 1, max: 8 },
      { type: "lessThan", min: 2, max: 10 },
    ],
  },
  {
    name: "Digit Places",
    lives: 3, monsterCount: 8, travelTime: 18, spawnInterval: 4,
    labelsMin: 1, labelsMax: 1,
    rules: [
      { type: "onesPlace", min: 10, max: 99 },
      { type: "tensPlace", min: 10, max: 999 },
      { type: "hundredsPlace", min: 100, max: 999 },
    ],
  },
  {
    name: "Mix It Up",
    lives: 3, monsterCount: 12, travelTime: 20, spawnInterval: 3.5,
    labelsMin: 1, labelsMax: 3,
    rules: [
      { type: "odd" }, { type: "even" },
      { type: "moreThan", min: 1, max: 8 },
      { type: "lessThan", min: 2, max: 10 },
      { type: "tensPlace", min: 10, max: 999 },
    ],
  },
];

function newLevelId() {
  return "lvl-" + Math.random().toString(36).slice(2, 9);
}

function clampNum(value, min, max, fallback) {
  let v = Number(value);
  if (!Number.isFinite(v)) v = fallback;
  return Math.min(max, Math.max(min, v));
}

// Clean up a level from any source (editor, imported JSON, later a Google Sheet).
// Fills in missing values, clamps to limits, and throws if the level is unusable.
function normalizeLevel(raw) {
  if (!raw || typeof raw !== "object") throw new Error("Each level must be an object.");
  const L = LEVEL_LIMITS;
  const name = String(raw.name ?? "").trim().slice(0, 24) || "Untitled";

  const seen = new Set();
  const rules = [];
  for (const r of Array.isArray(raw.rules) ? raw.rules : []) {
    const def = r && RULE_TYPES[r.type];
    if (!def || seen.has(r.type)) continue;
    seen.add(r.type);
    if (!def.param) {
      rules.push({ type: r.type });
      continue;
    }
    const { min: lo, max: hi, default: [d0, d1] } = def.param;
    let min = Math.round(clampNum(r.min, lo, hi, d0));
    let max = Math.round(clampNum(r.max, lo, hi, d1));
    // A range entirely outside what the label now allows (e.g. saved before the rule
    // changed) would collapse to one number, so start over from the default range.
    const given = [Number(r.min), Number(r.max)];
    if (given.every(Number.isFinite) && (Math.max(...given) < lo || Math.min(...given) > hi)) {
      [min, max] = [d0, d1];
    }
    if (min > max) [min, max] = [max, min];
    if (!hasUsableParam(def, min, max)) {
      throw new Error(`"${def.name}" has no usable numbers between ${min} and ${max}.`);
    }
    rules.push({ type: r.type, min, max });
  }
  if (!rules.length) throw new Error(`Level "${name}" needs at least one label type.`);

  let labelsMin = Math.round(clampNum(raw.labelsMin, L.labels.min, L.labels.max, 1));
  let labelsMax = Math.round(clampNum(raw.labelsMax, L.labels.min, L.labels.max, labelsMin));
  if (labelsMin > labelsMax) [labelsMin, labelsMax] = [labelsMax, labelsMin];

  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : newLevelId(),
    name,
    lives: Math.round(clampNum(raw.lives, L.lives.min, L.lives.max, 3)),
    monsterCount: Math.round(clampNum(raw.monsterCount, L.monsterCount.min, L.monsterCount.max, 8)),
    travelTime: clampNum(raw.travelTime, L.travelTime.min, L.travelTime.max, 16),
    spawnInterval: clampNum(raw.spawnInterval, L.spawnInterval.min, L.spawnInterval.max, 4),
    labelsMin,
    labelsMax,
    rules,
  };
}

function blankLevel() {
  return normalizeLevel({ name: "New Level", rules: [{ type: "odd" }, { type: "even" }] });
}

// Short text describing a level, used on menu cards and in the editor list.
function levelSummary(level) {
  return level.rules
    .map((r) => {
      const def = RULE_TYPES[r.type];
      return def.param ? `${def.name} ${r.min}-${r.max}` : def.name;
    })
    .join(", ");
}
