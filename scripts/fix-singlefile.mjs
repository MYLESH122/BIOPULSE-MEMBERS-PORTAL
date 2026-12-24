import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve(process.cwd(), 'dist-html/index.html');
let html = fs.readFileSync(file, 'utf8');

const startTag = '<script type="module" crossorigin>';
const startIdx = html.indexOf(startTag);
const rootMarker = '<div id="root"></div>';
const rootIdx = html.lastIndexOf(rootMarker);

if (startIdx === -1 || rootIdx === -1) {
  console.error('Could not locate module script or #root in dist-html/index.html');
  process.exit(1);
}

const headSection = html.slice(0, rootIdx);
const styleIdx = headSection.lastIndexOf('<style');
const boundaryIdx = styleIdx > startIdx ? styleIdx : headSection.lastIndexOf('</head>');
const endTagIdx = headSection.lastIndexOf('</script>', boundaryIdx);

if (endTagIdx === -1 || endTagIdx <= startIdx) {
  console.error('Could not locate closing </script> tag');
  process.exit(1);
}

const jsCode = html.slice(startIdx + startTag.length, endTagIdx);
const withoutModuleScript = html.slice(0, startIdx) + html.slice(endTagIdx + '</script>'.length);

const bodyCloseIdx = withoutModuleScript.lastIndexOf('</body>');
const finalHtml =
  withoutModuleScript.slice(0, bodyCloseIdx) +
  `<script>\n${jsCode}\n</script>\n` +
  withoutModuleScript.slice(bodyCloseIdx);

fs.writeFileSync(file, finalHtml, 'utf8');
console.log('Successfully converted dist-html/index.html to classic inline <script> at end of <body>.');
