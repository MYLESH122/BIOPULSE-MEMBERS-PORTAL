import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

function classicScriptForFileProtocol(): Plugin {
  return {
    name: 'classic-script-for-file-protocol',
    closeBundle() {
      const outFile = path.resolve(process.cwd(), 'dist-html/index.html');
      if (!fs.existsSync(outFile)) return;
      let html = fs.readFileSync(outFile, 'utf8');

      const startTag = '<script type="module" crossorigin>';
      const startIdx = html.indexOf(startTag);
      if (startIdx === -1) return;

      // Find the closing </script> of the inlined bundle (right before <style or </head>)
      const styleIdx = html.indexOf('<style', startIdx);
      const headEndIdx = html.indexOf('</head>', startIdx);
      const boundaryIdx = styleIdx !== -1 && styleIdx < headEndIdx ? styleIdx : headEndIdx;
      const endTagIdx = html.lastIndexOf('</script>', boundaryIdx);
      if (endTagIdx === -1) return;

      const code = html.slice(startIdx + startTag.length, endTagIdx);
      html = html.slice(0, startIdx) + html.slice(endTagIdx + '</script>'.length);

      const lastBodyIdx = html.lastIndexOf('</body>');
      if (lastBodyIdx !== -1) {
        html =
          html.slice(0, lastBodyIdx) +
          `<script>${code}</script>\n` +
          html.slice(lastBodyIdx);
      }

      fs.writeFileSync(outFile, html, 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile(), classicScriptForFileProtocol()],
  build: {
    outDir: 'dist-html',
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
      },
    },
  },
});
