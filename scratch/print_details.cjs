const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\Kalluri Ganesh\\Documents\\testbook tracker\\libs\\docx.min.js', 'utf8');

function printContext(index, length = 150) {
  console.log('--- Context around index', index, '---');
  console.log(content.substring(index - 30, index + length));
}

printContext(35927, 400);
printContext(36441, 150);
printContext(48542, 100);
printContext(330312, 100);
