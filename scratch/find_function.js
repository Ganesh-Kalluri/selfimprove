const fs = require('fs');
const content = fs.readFileSync('c:/Users/Kalluri Ganesh/Documents/testbook tracker/src/content/extractor.ts', 'utf8');
const lines = content.split('\n');
lines.forEach((line, idx) => {
  if (line.includes('extractQuestionImageUrls') || line.includes('buildImageNote')) {
    console.log(`${idx + 1}: ${line}`);
  }
});
