const fs = require('fs');

const path = 'c:\\Users\\Kalluri Ganesh\\Documents\\testbook tracker\\libs\\docx.min.js';
let content = fs.readFileSync(path, 'utf8');

console.log('Original content length:', content.length);

// 1. Replace binder shim
const target1 = `s=Function("binder","return function ("+function(e,t){for(var r="",n=0;n<e.length;n+=1)r+=e[n],n+1<e.length&&(r+=t);return r}(c,",")+"){ return binder.apply(this,arguments); }")((function(){if(this instanceof s){var e=o.apply(this,r(i,arguments));return Object(e)===e?e:this}return o.apply(n,r(i,arguments))}))`;
const replacement1 = `s=(function(binder){return function(){if(this instanceof s){var e=o.apply(this,r(i,arguments));return Object(e)===e?e:this}return binder.apply(this,arguments)}})((function(){if(this instanceof s){var e=o.apply(this,r(i,arguments));return Object(e)===e?e:this}return o.apply(n,r(i,arguments))}))`;

if (content.includes(target1)) {
  content = content.replace(target1, replacement1);
  console.log('Successfully replaced Target 1 (binder shim)');
} else {
  console.error('Target 1 NOT FOUND!');
}

// 2. Replace get-intrinsic o function
const target2 = `o=function(e){try{return r('"use strict"; return (\'+e+").constructor;")()}catch(e){}}`;
const replacement2 = `o=function(e){try{var c=e.replace(/%/g,"");if(c==="AsyncFunction")return(async function(){}).constructor;if(c==="GeneratorFunction")return(function*(){}).constructor;if(c==="AsyncGeneratorFunction")return(async function*(){}).constructor;return (globalThis[c]||window[c]||self[c]).constructor;}catch(_){}}`;

if (content.includes(target2)) {
  content = content.replace(target2, replacement2);
  console.log('Successfully replaced Target 2 (get-intrinsic)');
} else {
  console.error('Target 2 NOT FOUND!');
}

// 3. Replace generator function support check
const target3 = `try{return Function("return function*() {}")()}catch(e){}`;
const replacement3 = `try{return (function*() {})}catch(e){}`;

if (content.includes(target3)) {
  content = content.replace(target3, replacement3);
  console.log('Successfully replaced Target 3 (generator check)');
} else {
  console.error('Target 3 NOT FOUND!');
}

// 4. Replace setImmediate string fallback
const target4 = `"function"!=typeof e&&(e=new Function(""+e))`;
const replacement4 = `"function"!=typeof e&&(e=function(){})`;

if (content.includes(target4)) {
  content = content.replace(target4, replacement4);
  console.log('Successfully replaced Target 4 (setImmediate string fallback)');
} else {
  console.error('Target 4 NOT FOUND!');
}

fs.writeFileSync(path, content, 'utf8');
console.log('Successfully wrote patched file back to libs/docx.min.js. Patched size:', content.length);

// Also copy to dist/libs/docx.min.js if it exists
const distPath = 'c:\\Users\\Kalluri Ganesh\\Documents\\testbook tracker\\dist\\libs\\docx.min.js';
if (fs.existsSync(distPath)) {
  fs.writeFileSync(distPath, content, 'utf8');
  console.log('Successfully wrote patched file to dist/libs/docx.min.js as well');
}
