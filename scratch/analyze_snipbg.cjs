const fs = require('fs');
const path = require('path');

const bgPath = path.join(__dirname, '..', 'snipcss_modified', 'snipbackground.js');
const bgCode = fs.readFileSync(bgPath, 'utf8');

console.log('Size of snipbackground:', bgCode.length);

const lines = bgCode.split('\n');
const matches = [];
lines.forEach((line, index) => {
  if (line.includes('function ') || line.includes('getComputedStyle') || line.includes('pseudo') || line.includes('StyleCollector') || line.includes('DOMSnapshot')) {
    matches.push({ lineNum: index + 1, text: line.trim().slice(0, 120) });
  }
});

console.log('Total matches:', matches.length);
matches.slice(0, 80).forEach(m => console.log(`Line ${m.lineNum}: ${m.text}`));
