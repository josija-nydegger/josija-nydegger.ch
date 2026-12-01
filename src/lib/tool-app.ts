// App-Daten der Tools (PWA): Manifest und Service Worker pro Tool, erzeugt beim Build aus src/data/tools.ts.
// Verwendet von src/pages/tools/[tool]/manifest.webmanifest.ts und sw.js.ts.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Tool } from '../data/tools';
import swTemplate from '../scripts/tool-sw.js?raw';

/** Symbole, die jedes Tool in public/tools/<slug>/icons/ braucht (erzeugt mit node _skripte/icons.mjs) */
export const ICONS = ['icon-192.png', 'icon-512.png', 'icon-maskable-192.png', 'icon-maskable-512.png', 'apple-touch-icon.png'] as const;

function iconFile(tool: Tool, name: string): string {
  const file = path.join(process.cwd(), 'public', 'tools', tool.slug, 'icons', name);
  if (!fs.existsSync(file)) throw new Error(`Symbol fehlt: public/tools/${tool.slug}/icons/${name} (node _skripte/icons.mjs ${tool.slug})`);
  return file;
}

/** Web-App-Manifest: Bereich und Start nur dieses Tool, Farben wie die Website (hell) */
export function manifest(tool: Tool) {
  if (tool.short.length > 12) throw new Error(`Kurzname von ${tool.slug} länger als 12 Zeichen: ${tool.short}`);
  const base = tool.url;
  const icon = (name: string, sizes: string, purpose: string) => {
    iconFile(tool, name);
    return { src: base + 'icons/' + name, sizes, type: 'image/png', purpose };
  };
  return {
    id: base,
    name: tool.title.de,
    short_name: tool.short,
    description: tool.description.de,
    lang: 'de-CH',
    dir: 'ltr',
    start_url: base,
    scope: base,
    display: 'standalone',
    background_color: '#fcfcfb',
    theme_color: '#fcfcfb',
    categories: ['utilities', 'education'],
    icons: [
      icon('icon-192.png', '192x192', 'any'),
      icon('icon-512.png', '512x512', 'any'),
      icon('icon-maskable-192.png', '192x192', 'maskable'),
      icon('icon-maskable-512.png', '512x512', 'maskable')
    ]
  };
}

/** Service Worker des Tools: Vorlage mit Speichername "<slug>-<Prüfsumme>" */
export function serviceWorker(tool: Tool): string {
  const h = createHash('sha256');
  h.update(swTemplate);
  h.update(JSON.stringify(manifest(tool)));
  for (const name of ICONS) h.update(fs.readFileSync(iconFile(tool, name)));
  const cache = tool.slug + '-' + h.digest('hex').slice(0, 10);
  if (!swTemplate.includes("'__CACHE__'")) throw new Error('src/scripts/tool-sw.js: Platzhalter __CACHE__ fehlt');
  return swTemplate.replace("'__CACHE__'", JSON.stringify(cache).replace(/"/g, "'"));
}
