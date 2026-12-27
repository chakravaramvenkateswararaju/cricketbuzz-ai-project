const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'data.json');
let state = { users: [], matches: [] };
try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) {}
function persist() { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(state, null, 2)); fs.renameSync(tmp, file); }
module.exports = { state, persist };
