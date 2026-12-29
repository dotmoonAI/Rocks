// What does the name reader make of a name?   node tools/names.js "Moon Painter, H4ck3r, No Hat Bob"
const fs = require('fs'), path = require('path');
const NAMES = new Function(fs.readFileSync(path.join(__dirname, '..', 'names.js'), 'utf8') + ';return NAMES')();
const list = process.argv.slice(2).join(' ') || 'Tux,Moon Painter,H4ck3r,Gatinho,Cofee,Tiny Chef,Grumpy Cat,No Hat Bob,Ruby,Maria,Bouba,Zyx,Nobody';
console.log(NAMES.size, 'words');
for (const n of list.split(',').map(s => s.trim())) {
  const r = NAMES.read(n), g = r.gear, on = ['glasses', 'hat', 'laptop', 'brush'].filter(k => g[k]).map(k => k === 'glasses' ? g.shape + ' glasses' + (g.shades ? ' (shades)' : '') : k === 'laptop' ? 'laptop/' + g.logo : k);
  console.log(n.padEnd(18), (r.why.join('+') || 'by sound').padEnd(24), (on.join(', ') || 'nothing').padEnd(36), r.colour || 'white', r.act, r.size);
}
