// Preload for the live checks (node --require ./e2e/backend/offline.cjs …): the browser may reach this computer
// only. Thumbnails, players, favicons and fonts of other sites are never asked for, so a check sends nothing out.
const pw = require('playwright');
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = (options = {}) =>
  launch({
    ...options,
    args: [...(options.args ?? []), '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],
  });
