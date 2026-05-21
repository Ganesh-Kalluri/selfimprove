const fs = require('fs');
const path = require('path');

const kiwiPath = path.join(__dirname, '..', 'snipcss_modified', 'contentscript_kiwi.js');
const kiwiCode = fs.readFileSync(kiwiPath, 'utf8');

console.log('Size of kiwi:', kiwiCode.length);

const lines = kiwiCode.split('\n');
const matches = [];
lines.forEach((line, index) => {
  if (line.includes('function ') || line.includes('getComputedStyle') || line.includes('Style') || line.includes('DOM') || line.includes('pseudo') || line.includes('inherit')) {
    matches.push({ lineNum: index + 1, text: line.trim().slice(0, 120) });
  }
});

console.log('Total matches:', matches.length);
matches.slice(0, 80).forEach(m => console.log(`Line ${m.lineNum}: ${m.text}`));
