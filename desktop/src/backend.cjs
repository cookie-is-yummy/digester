// The backend as this shell's child (search-loop A-063; the protocol is in experiments/mvp/desktop.py).
// One start: a new secret, written to the child's stdin with the person's keys; the port read from its first line.
// It ends when its stdin closes, so a shell that crashes leaves nothing running.
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

const PROTOCOL = 1;
const STOP_MS = 15000;

class Backend extends EventEmitter {
  /** @param {{python: string, entry: string, profile: string, origin: string}} how */
  constructor(how) {
    super();
    this.how = how;
    this.child = null;
    this.port = null;
    this.secret = null;
    this.ready = false;
  }

  /** Starts it and resolves once it says it is ready. Rejects with {code, message} when it refuses or ends. */
  start(keys = {}) {
    const secret = crypto.randomBytes(32).toString('hex');
    // nothing of this shell's environment that names a setting or a key is handed down (desktop.py drops them too)
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('MVP_') && !/_API_KEY$/.test(k)));
    const child = spawn(this.how.python, [this.how.entry, '--profile', this.how.profile, '--origin', this.how.origin, '--timezone', Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'], { env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;
    this.ready = false;
    child.stdin.on('error', () => {});
    child.stdin.write(`${JSON.stringify({ secret, keys })}\n`);
    child.stderr.on('data', (chunk) => this.emit('log', String(chunk)));
    return new Promise((resolve, reject) => {
      let kept = '';
      let settled = false;
      const fail = (code, message) => {
        if (settled) return;
        settled = true;
        reject(Object.assign(new Error(message), { code }));
      };
      child.stdout.on('data', (chunk) => {
        kept += chunk;
        let at;
        while ((at = kept.indexOf('\n')) >= 0) {
          const line = kept.slice(0, at);
          kept = kept.slice(at + 1);
          let said;
          try {
            said = JSON.parse(line);
          } catch {
            continue;
          }
          if (said.event === 'listening') {
            if (said.protocol !== PROTOCOL) {
              fail('protocol', 'The app and its server are of different versions.');
              child.stdin.end();
              return;
            }
            this.port = said.port;
            this.secret = secret;
          } else if (said.event === 'ready') {
            this.ready = true;
            settled = true;
            resolve();
          } else if (said.event === 'error') fail(String(said.code), String(said.message));
        }
      });
      child.on('error', () => fail('no_python', 'The app\'s server could not be started.'));
      child.on('exit', (code) => {
        const was = this.child === child;
        if (was) {
          this.child = null;
          this.ready = false;
          this.port = null;
          this.secret = null;
        }
        fail('ended', `The app's server ended (${code}).`);
        if (was) this.emit('ended', code);
      });
    });
  }

  /** Closes its pipe and waits for it to end; kills it only if it has not ended in time. */
  stop() {
    const child = this.child;
    if (!child) return Promise.resolve();
    this.child = null; // an end from here on is asked for, not a fault
    this.ready = false;
    return new Promise((resolve) => {
      const hard = setTimeout(() => child.kill('SIGKILL'), STOP_MS);
      child.on('exit', () => {
        clearTimeout(hard);
        this.port = null;
        this.secret = null;
        resolve();
      });
      child.stdin.end();
    });
  }
}

module.exports = { Backend };
