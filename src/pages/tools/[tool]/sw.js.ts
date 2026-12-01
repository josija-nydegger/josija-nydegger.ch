// Service Worker jedes Tools: /tools/<slug>/sw.js (Vorlage src/scripts/tool-sw.js).
// Liegt im Tool-Ordner, darum steuert er nur Seiten unter /tools/<slug>/.
import type { APIRoute, GetStaticPaths } from 'astro';
import { tools, toolBySlug } from '../../../data/tools';
import { serviceWorker } from '../../../lib/tool-app';

export const getStaticPaths = (() => tools.map(t => ({ params: { tool: t.slug } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  new Response(serviceWorker(toolBySlug(params.tool!)), {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8' }
  });
