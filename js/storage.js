// Holds the list of levels and keeps them in sync with the Google Sheet (see sheet.js).
//
// - Every change is saved in this browser (localStorage), so levels survive a reload even
//   with no sheet. The first time, the built-in levels are used.
// - If a sheet is configured and reachable, its levels replace the local ones on load.
// - After every edit, if a sheet script URL is configured, the whole list is saved back
//   (batched, so rapid edits cause one save).
// - Import/Export (JSON file) works with or without a sheet.
//
// Status text for the UI is reported through LevelStore.onStatus(text, kind),
// where kind is "ok", "busy" or "error".
const LOCAL_KEY = "your-days-are-numbered.levels"; // the app's old name; kept so levels saved before the rename still load

const LevelStore = {
  _levels: [],
  _saveTimer: 0,
  _saving: false,
  _dirty: false,
  // False after a failed load: saving then would overwrite the sheet with built-in levels.
  _writeOk: true,
  onStatus: () => {},

  // Start from the copy saved in this browser, or the built-in levels the first time.
  init() {
    this._levels = this._readLocal() || DEFAULT_LEVELS.map(normalizeLevel);
    if (!Sheet.canRead()) this.onStatus("Levels are saved in this browser (no Google Sheet connected).", "ok");
  },

  _readLocal() {
    try {
      const data = JSON.parse(localStorage.getItem(LOCAL_KEY));
      const levels = (data && data.levels || []).map(normalizeLevel);
      return levels.length ? levels : null;
    } catch {
      return null; // nothing saved, corrupt, or storage unavailable
    }
  },

  _writeLocal() {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify({ version: 1, levels: this._levels }));
    } catch {
      this.onStatus("Could not save levels in this browser (storage is blocked or full).", "error");
    }
  },

  // Load levels from the sheet. Resolves true if levels were replaced.
  async loadFromSheet() {
    if (!Sheet.canRead()) return false;
    clearTimeout(this._saveTimer);
    this.onStatus("Loading levels from the sheet...", "busy");
    try {
      const levels = await Sheet.load();
      this._writeOk = true;
      if (!levels.length) {
        // Empty tab: fill it with the current (built-in) levels.
        this._changed();
        if (!Sheet.canWrite()) this.onStatus("The sheet tab is empty. Using the levels saved in this browser.", "ok");
        return false;
      }
      this._levels = levels;
      this._writeLocal();
      this.onStatus(Sheet.canWrite() ? "" : "Loaded from Google Sheet (read-only).", "ok");
      return true;
    } catch (err) {
      this._writeOk = false;
      this.onStatus(`Could not load the sheet: ${err.message} Using levels saved in this browser; changes will not be saved to the sheet.`, "error");
      return false;
    }
  },

  all() {
    return this._levels.slice();
  },

  get(id) {
    return this._levels.find((l) => l.id === id) || null;
  },

  // Add a new level or replace the one with the same id.
  upsert(raw) {
    const level = normalizeLevel(raw);
    const i = this._levels.findIndex((l) => l.id === level.id);
    if (i === -1) this._levels.push(level);
    else this._levels[i] = level;
    this._changed();
    return level;
  },

  remove(id) {
    this._levels = this._levels.filter((l) => l.id !== id);
    this._changed();
  },

  // Move a level up (delta -1) or down (delta +1) in the list.
  move(id, delta) {
    const i = this._levels.findIndex((l) => l.id === id);
    const j = i + delta;
    if (i === -1 || j < 0 || j >= this._levels.length) return;
    [this._levels[i], this._levels[j]] = [this._levels[j], this._levels[i]];
    this._changed();
  },

  exportJSON() {
    return JSON.stringify({ version: 1, levels: this._levels }, null, 2);
  },

  // Replace all levels with the ones in a JSON string. Throws on bad input
  // without changing the current levels.
  importJSON(text) {
    const data = JSON.parse(text);
    const list = Array.isArray(data) ? data : data && data.levels;
    if (!Array.isArray(list) || !list.length) throw new Error("No levels found in the file.");
    const levels = list.map(normalizeLevel);
    const ids = new Set();
    for (const l of levels) {
      if (ids.has(l.id)) l.id = newLevelId();
      ids.add(l.id);
    }
    this._levels = levels;
    this._changed();
  },

  // Save to the sheet shortly after the last change.
  _changed() {
    this._writeLocal();
    if (!Sheet.canWrite() || !this._writeOk) return;
    this._dirty = true;
    this.onStatus("Unsaved changes...", "busy");
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this._flush(), 800);
  },

  async _flush() {
    if (this._saving) { // a save is in flight; run again when it finishes
      this._saveTimer = setTimeout(() => this._flush(), 500);
      return;
    }
    this._saving = true;
    this._dirty = false;
    this.onStatus("Saving to Google Sheet...", "busy");
    try {
      await Sheet.save(this._levels);
      if (!this._dirty) this.onStatus("Saved to Google Sheet.", "ok");
    } catch (err) {
      this.onStatus(`Could not save to the sheet: ${err.message}`, "error");
    } finally {
      this._saving = false;
    }
  },
};
