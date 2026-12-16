// Sprites. Placeholder pixel art is drawn from the grids below until real art is added.
//
// To use your own pixel art, put the image files in an img/ folder and list them here:
//   SPRITE_IMAGES.monsters = ["img/slime.png", "img/ghost.png"];   (each monster picks one at random)
//   CHARACTERS[0].image = "img/hero1.png";                         (one image per playable character)
const SPRITE_IMAGES = {
  monsters: [],
};

// The playable characters shown on the character selection screen, in order (keys 1, 2, ...).
// Until there is art, each is the placeholder hero in different colors (palette) with `image` unset.
const CHARACTERS = [
  { id: "sky", name: "Sky", image: null, palette: { H: "#ffd166", S: "#f5c9a0", K: "#14121f", B: "#4fa3ff", L: "#5b52a0" } },
  { id: "ember", name: "Ember", image: null, palette: { H: "#7a4a2b", S: "#d9a074", K: "#14121f", B: "#ff6b6b", L: "#5b52a0" } },
];

const SPRITE_SCALE = 5; // screen pixels per art pixel for the placeholders

const PIXEL_ART = {
  monster: [
    "...XXXX...",
    ".XXXXXXXX.",
    "XXXXXXXXXX",
    "XXKWXXKWXX",
    "XXKKXXKKXX",
    "XPXXXXXXPX",
    "XXXXMMXXXX",
    "XXXXXXXXXX",
    ".XX.XX.XX.",
  ],
  player: [
    "...HHHH...",
    "..HHHHHH..",
    "..SSSSSS..",
    "..SKSSKS..",
    "..SSSSSS..",
    "...SSSS...",
    "..BBBBBB..",
    ".SBBBBBBS.",
    ".SBBBBBBS.",
    "..BBBBBB..",
    "..LL..LL..",
    "..LL..LL..",
  ],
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

const MONSTER_COLORS = ["#7bd88f", "#6cc4ff", "#ff9ff3", "#ffb86b", "#c3a6ff"];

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
  return img;
}

function makePlayerSprite(character = CHARACTERS[0]) {
  if (character.image) return imageSprite(character.image);
  const el = document.createElement("div");
  el.className = "sprite";
  el.innerHTML = pixelSVG(PIXEL_ART.player, character.palette, SPRITE_SCALE);
  return el;
}

function makeMonsterSprite() {
  const imgs = SPRITE_IMAGES.monsters;
  if (imgs.length) return imageSprite(imgs[Math.floor(Math.random() * imgs.length)]);
  const el = document.createElement("div");
  el.className = "sprite";
  const body = MONSTER_COLORS[Math.floor(Math.random() * MONSTER_COLORS.length)];
  el.innerHTML = pixelSVG(PIXEL_ART.monster, {
    X: body, K: "#14121f", W: "#ffffff", P: "#ff8fab", M: "#8f2440",
  }, SPRITE_SCALE);
  return el;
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
