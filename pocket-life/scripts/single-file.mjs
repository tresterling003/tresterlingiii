// Folds the build into one HTML file in play/, for hosting anywhere static files are served.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
let html = readFileSync('dist/index.html', 'utf8');
const assets = readdirSync('dist/assets');
const js = assets.filter((f) => f.endsWith('.js'));
if (js.length !== 1) throw new Error(`Expected one script, found ${js.join(', ')}`);
let css = readFileSync(`dist/assets/${assets.find((f) => f.endsWith('.css'))}`, 'utf8');
if (/url\((?!["']?data:)/.test(css)) throw new Error('A font or image was not folded in');
html = html.replace(/<script type="module"[^>]*><\/script>/, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace('</body>', () => `<script type="module">${readFileSync(`dist/assets/${js[0]}`, 'utf8').replaceAll('</script', '<\\/script')}</script>\n</body>`);
mkdirSync('play', { recursive: true });
writeFileSync('play/index.html', html);
console.log('play/index.html', (html.length / 1024).toFixed(0), 'KB');
