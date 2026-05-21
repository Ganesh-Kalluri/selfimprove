const fs = require('fs');
const path = require('path');

const kiwiPath = path.join(__dirname, '..', 'snipcss_modified', 'contentscript_kiwi.js');
const kiwiCode = fs.readFileSync(kiwiPath, 'utf8');

console.log('Size of kiwi:', kiwiCode.length);

// Let's find functions or classes in contentscript_kiwi.js
const lines = kiwiCode.split('\n');
const functionMatches = [];
lines.forEach((line, index) => {
  if (line.includes('function ') || line.includes('getComputedStyle') || line.includes('StyleCollector') || line.includes('DOMSnapshot')) {
    functionMatches.push({ lineNum: index + 1, text: line.trim().slice(0, 100) });
  }
});

console.log('Matches:', functionMatches.slice(0, 50));
