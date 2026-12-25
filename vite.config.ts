import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Сборка в один самодостаточный index.html: открывается двойным кликом (file://)
// и работает на GitHub Pages без отдельных JS/CSS/шрифтов.
function singleFile(): Plugin {
  return {
    name: 'dlstats-single-file',
    apply: 'build',
    closeBundle() {
      const dist = resolve(__dirname, 'dist');
      const htmlPath = join(dist, 'index.html');
      let html = readFileSync(htmlPath, 'utf8');

      html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/g, (_match, file: string) => {
        const content = readFileSync(join(dist, file), 'utf8');
        return `<style>${content.replace(/<\/style/gi, '<\\/style')}</style>`;
      });

      // Inline-модуль не требует загрузки по сети (работает с file://), но ставим его после #root.
      const scriptFile = /<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/.exec(html)?.[1];
      html = html.replace(/<script type="module" crossorigin src="\.\/[^"]+"><\/script>\s*/, '');
      html = html.replace(/<link rel="modulepreload"[^>]*>\s*/g, '');
      if (scriptFile) {
        const content = readFileSync(join(dist, scriptFile), 'utf8').replace(/<\/script/gi, '<\\/script');
        // Функция-замена: в минифицированном JS встречаются `$'` и `$&`, которые replace() иначе раскрыл бы.
        html = html.replace('</body>', () => `<script type="module">${content}</script>\n  </body>`);
      }

      const faviconPath = join(dist, 'favicon.svg');
      try {
        const favicon = readFileSync(faviconPath, 'utf8');
        html = html.replace(
          /<link rel="icon"[^>]*>/,
          () => `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(favicon)}" />`,
        );
      } catch {
        // favicon не обязателен
      }

      writeFileSync(htmlPath, html, 'utf8');
      for (const entry of readdirSync(dist)) {
        if (entry !== 'index.html') rmSync(join(dist, entry), { recursive: true, force: true });
      }
    },
  };
}

// Относительный base позволяет выложить dist/ в любую папку GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react(), singleFile()],
  build: {
    assetsInlineLimit: 100_000_000,
  },
});
