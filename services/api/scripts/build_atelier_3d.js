// Turns the app's 3D frame maths (apps/mobile/src/lib/frame3d.ts) into the file the Atelier's 3D page loads, so staff see a piece
// exactly as the phone draws it. Run from the repository root after changing frame3d.ts:  node services/api/scripts/build_atelier_3d.js
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../../..');
const ts = require(path.join(root, 'apps/mobile/node_modules/typescript'));
const source = fs.readFileSync(path.join(root, 'apps/mobile/src/lib/frame3d.ts'), 'utf8');
const out = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText;
const file = '// Made by services/api/scripts/build_atelier_3d.js from apps/mobile/src/lib/frame3d.ts. Do not edit here.\n'
  + 'window.Frame3D = (function () {\nconst exports = {};\n' + out + 'return exports;\n})();\n';
fs.writeFileSync(path.join(root, 'services/api/app/static/frame3d.js'), file);
console.log('wrote services/api/app/static/frame3d.js');
