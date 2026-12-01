// Web-App-Manifest jedes Tools: /tools/<slug>/manifest.webmanifest (Daten aus src/data/tools.ts).
import type { APIRoute, GetStaticPaths } from 'astro';
import { tools, toolBySlug } from '../../../data/tools';
import { manifest } from '../../../lib/tool-app';

export const getStaticPaths = (() => tools.map(t => ({ params: { tool: t.slug } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(manifest(toolBySlug(params.tool!)), null, 2) + '\n', {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8' }
  });
