const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

// Setup mock global environment for the extractor
const htmlPath = path.resolve('19 question image tag search.txt');
const htmlContent = fs.readFileSync(htmlPath, 'utf8');

const dom = new JSDOM(htmlContent, {
  url: 'https://testbook.com/practice/question/12345',
});
global.window = dom.window;
global.document = dom.window.document;
global.navigator = dom.window.navigator;
global.Node = dom.window.Node;
global.Element = dom.window.Element;
global.HTMLElement = dom.window.HTMLElement;
global.HTMLImageElement = dom.window.HTMLImageElement;

// Mock window.getComputedStyle
global.window.getComputedStyle = (el) => {
  return {
    display: el.style.display || 'block',
    visibility: el.style.visibility || 'visible',
    opacity: el.style.opacity || '1',
    backgroundColor: el.style.backgroundColor || 'transparent',
  };
};

// Mock getBoundingClientRect
global.HTMLElement.prototype.getBoundingClientRect = function() {
  const hidden = this.hasAttribute('hidden') || this.getAttribute('aria-hidden') === 'true';
  let width = hidden ? 0 : 640;
  let height = hidden ? 0 : 32;

  if (this.classList.contains('qpip-inner')) {
    width = 700;
    height = 500;
  } else if (this.classList.contains('aei-comprehension')) {
    width = 680;
    height = 300;
  } else if (this.tagName === 'IMG') {
    width = 250;
    height = 150;
  }

  return {
    x: 10,
    y: 10,
    top: 10,
    left: 10,
    right: 10 + width,
    bottom: 10 + height,
    width,
    height,
    toJSON: () => ({}),
  };
};

// Import extractor dynamic module (using ts-node / esm imports or compiling it first)
// Wait, we can compile the source or run via ts-node / vitest, or we can just import the dist build or compiled js.
// Since we have tsconfig and vite, let's see if we can use tsx or compile and run, or run the test which compiles dynamic imports.
// Actually, let's run the test since we already have a vitest file doing exactly this. Let's see if the test passes.
// We can also see the output details of the test.
console.log('Script loaded successfully.');
