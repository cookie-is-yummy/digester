// The person's own model keys (search-loop A-063; the founder, 17 Dec: a form in the app's developer settings for
// now). A key goes page -> preload -> here, is sealed with the system's keychain, and is handed to the backend
// on the pipe at its next start. Nothing here ever gives a key back: only whether one is set.
const fs = require('node:fs');

/** The names the form may set, and the name the backend reads each under. */
const NAMES = { openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY', youtube: 'YOUTUBE_API_KEY' };
const SHAPE = /^[\x21-\x7e]{8,400}$/; // one run of printable characters: no spaces, no line breaks

class Keys {
  /** @param {{file: string, safeStorage: import('electron').SafeStorage, platform?: string}} how */
  constructor(how, sealed) {
    this.how = how;
    this.sealed = sealed;
    this.values = {};
  }

  /** Reads what is kept. Call once the app is ready. */
  static async open(how) {
    // Linux without a keyring falls back to a fixed password ("basic_text"): that is not sealing, so nothing is written.
    const weak = (how.platform ?? process.platform) === 'linux' && how.safeStorage.getSelectedStorageBackend() === 'basic_text';
    const keys = new Keys(how, !weak && (await how.safeStorage.isAsyncEncryptionAvailable()));
    if (keys.sealed && fs.existsSync(how.file)) {
      try {
        const kept = JSON.parse((await how.safeStorage.decryptStringAsync(fs.readFileSync(how.file))).result);
        for (const name of Object.keys(NAMES)) if (typeof kept[name] === 'string' && SHAPE.test(kept[name])) keys.values[name] = kept[name];
        await keys.save(); // sealed again with the system's current key, if that has changed
      } catch {
        keys.unreadable = true; // left as it is: a person can set their keys again, which replaces it
      }
    }
    return keys;
  }

  /** What the page may know. */
  status() {
    return { set: Object.fromEntries(Object.keys(NAMES).map((name) => [name, name in this.values])), kept: this.sealed ? 'keychain' : 'run' };
  }

  /** For the backend's start line: {ENV_NAME: value}. Never logged, never sent to the page. */
  forBackend() {
    return Object.fromEntries(Object.entries(this.values).map(([name, value]) => [NAMES[name], value]));
  }

  async set(name, value) {
    if (!Object.hasOwn(NAMES, name)) throw new Error('That is not a key this app uses.');
    if (typeof value !== 'string' || !SHAPE.test(value.trim())) throw new Error('That does not look like a key.');
    this.values[name] = value.trim();
    await this.save();
  }

  async clear(name) {
    if (!Object.hasOwn(NAMES, name)) throw new Error('That is not a key this app uses.');
    delete this.values[name];
    await this.save();
  }

  async save() {
    if (!this.sealed) return; // kept for this run only
    if (!Object.keys(this.values).length) return fs.rmSync(this.how.file, { force: true });
    const tmp = `${this.how.file}.new`;
    fs.writeFileSync(tmp, await this.how.safeStorage.encryptStringAsync(JSON.stringify(this.values)), { mode: 0o600 });
    fs.renameSync(tmp, this.how.file);
  }
}

module.exports = { Keys, NAMES };
