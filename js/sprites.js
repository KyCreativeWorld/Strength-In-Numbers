// Sprites: the picture files in assets/ (16x16 pixel art, shown enlarged and crisp), plus a
// few small hand-drawn pixel graphics (hearts and the tutorial's hand).

const SPRITE_PX = 64; // on-screen size of a character or monster picture (16 art pixels x 4)

// The playable characters shown when choosing a character, in order (keys 1, 2, ...).
// To add one, put its picture in assets/ and add a line here.
const CHARACTERS = [
  { id: "alex", name: "Alex", image: "assets/Alex.png" },
  { id: "basil", name: "Basil", image: "assets/Basil.png" },
  { id: "john", name: "John", image: "assets/John.png" },
];

// Monsters use "assets/Monster Level N.png", where N is how many labels they still have.
// Monsters with more labels than there are pictures use the highest-numbered picture.
const MONSTER_MAX_LEVEL = 5;

function monsterImageSrc(labelCount) {
  const level = Math.min(MONSTER_MAX_LEVEL, Math.max(1, labelCount));
  return `assets/Monster Level ${level}.png`;
}

// Load the monster pictures up front so changing a monster's picture never flickers.
for (let level = 1; level <= MONSTER_MAX_LEVEL; level++) new Image().src = monsterImageSrc(level);
for (const character of CHARACTERS) new Image().src = character.image;

const PIXEL_ART = {
  // Pointing hand, finger up. The tutorial flips it so the finger points down.
  hand: [
    "....OO......",
    "...OSSO.....",
    "...OSSO.....",
    "...OSSO.....",
    "...OSSO.....",
    "..OOSSOOOO..",
    ".OSSSSOSSSO.",
    ".OSSSSOSSSO.",
    ".OSSSSSSSSO.",
    "..OSSSSSSO..",
    "..OSSSSSSO..",
    "..OOOOOOOO..",
  ],
  heart: [
    ".XX.XX.",
    "XXXXXXX",
    "XXXXXXX",
    ".XXXXX.",
    "..XXX..",
    "...X...",
  ],
};

function pixelSVG(grid, palette, scale) {
  const h = grid.length;
  const w = grid[0].length;
  let rects = "";
  grid.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (palette[c]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${palette[c]}"/>`;
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

function imageSprite(src) {
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  img.className = "sprite";
  img.width = SPRITE_PX;
  img.height = SPRITE_PX;
  return img;
}

function makePlayerSprite(character = CHARACTERS[0]) {
  return imageSprite(character.image);
}

// A monster picture for a monster that has labelCount labels left.
function makeMonsterSprite(labelCount = 1) {
  return imageSprite(monsterImageSrc(labelCount));
}

// Swap a monster's picture when its label count changes.
function setMonsterSpriteLevel(spriteEl, labelCount) {
  const src = monsterImageSrc(labelCount);
  if (!spriteEl.src.endsWith(encodeURI(src))) spriteEl.src = src;
}

function heartSVG(full) {
  return pixelSVG(PIXEL_ART.heart, { X: full ? "#e94f6a" : "#3a3456" }, 4);
}

const HAND_SCALE = 5;
// Where the fingertip is inside the hand image (px from its top-left once flipped to point down).
const HAND_TIP = { x: 5 * HAND_SCALE, y: PIXEL_ART.hand.length * HAND_SCALE };

function makeHandSprite() {
  const el = document.createElement("div");
  el.className = "sprite";
  el.innerHTML = pixelSVG(PIXEL_ART.hand, { O: "#6b3f2a", S: "#f5c9a0" }, HAND_SCALE);
  return el;
}
