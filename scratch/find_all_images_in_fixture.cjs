const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const htmlContent = fs.readFileSync('19 question image tag search.txt', 'utf8');
const dom = new JSDOM(htmlContent);
const doc = dom.window.document;

const imgs = Array.from(doc.querySelectorAll('img'));
console.log(`Total <img> tags: ${imgs.length}`);

imgs.forEach((img, index) => {
  const src = img.getAttribute('src');
  const ngSrc = img.getAttribute('ng-src');
  const dataSrc = img.getAttribute('data-src');
  const parent = img.parentElement;
  
  console.log(`\n[Img #${index + 1}]`);
  console.log(`  src: ${src}`);
  console.log(`  ng-src: ${ngSrc}`);
  console.log(`  data-src: ${dataSrc}`);
  console.log(`  parent tag: ${parent ? parent.tagName : 'none'}`);
  console.log(`  parent classes: ${parent ? parent.className : ''}`);
  
  // Print parent's parent
  if (parent && parent.parentElement) {
    console.log(`  grandparent tag: ${parent.parentElement.tagName}`);
    console.log(`  grandparent classes: ${parent.parentElement.className}`);
  }
});
