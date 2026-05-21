const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\Kalluri Ganesh\\Documents\\testbook tracker\\libs\\docx.min.js', 'utf8');

console.log('File size:', content.length, 'bytes');

// Find all occurrences of "Function" and "eval"
const regexFunction = /[^a-zA-Z0-9_]Function[^a-zA-Z0-9_]/g;
let match;
while ((match = regexFunction.exec(content)) !== null) {
  const index = match.index;
  console.log('Found "Function" at index:', index);
  console.log('Surrounding code:', content.substring(Math.max(0, index - 50), Math.min(content.length, index + 150)));
}

const regexEval = /[^a-zA-Z0-9_]eval[^a-zA-Z0-9_]/g;
while ((match = regexEval.exec(content)) !== null) {
  const index = match.index;
  console.log('Found "eval" at index:', index);
  console.log('Surrounding code:', content.substring(Math.max(0, index - 50), Math.min(content.length, index + 150)));
}
