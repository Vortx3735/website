import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightObsidian, { obsidianSidebarEntries } from 'starlight-obsidian';
import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Where the site lives. The deploy workflow passes these from GitHub Pages:
// while there is no custom domain the site is at vortx3735.github.io/website/,
// and once vortx3735.org is set in Settings > Pages it moves to the root.
// Locally (npm run dev/preview) the site is always at the root.
const SITE = process.env.SITE_ORIGIN || 'https://vortx3735.org';
const BASE = (process.env.BASE_PATH || '').replace(/\/$/, '');

// Pages and Markdown link to /about/, /docs/ and so on. When the site sits under
// a sub-path, add that prefix to every root-relative link after the build.
function prefixLinks(base) {
  const fix = (html) => html.replace(/(\s(?:href|src|poster|action)=["'])\/(?!\/)/g, (m, a, off, str) =>
      str.startsWith(base + '/', off + a.length) ? m : `${a}${base}/`)
    .replace(/(content=["']\d+;\s*url=)\/(?!\/)/gi, `$1${base}/`)
    .replace(/(\ssrcset=["'])([^"']*)/g, (m, a, v) => a + v.split(',').map((p) => p.trim().startsWith('/') && !p.trim().startsWith(base + '/') && !p.trim().startsWith('//') ? ' ' + base + p.trim() : p).join(','));
  return {
    name: 'prefix-links',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        if (!base) return;
        const walk = async (d) => {
          for (const e of await readdir(d, { withFileTypes: true })) {
            const p = join(d, e.name);
            if (e.isDirectory()) await walk(p);
            else if (p.endsWith('.html')) await writeFile(p, fix(await readFile(p, 'utf8')));
          }
        };
        await walk(fileURLToPath(dir));
      },
    },
  };
}

// Writes precache.json after the build: every image on the site, smallest first. The page hands the list to public/sw.js,
// which saves them all in the visitor's browser right after their first visit.
function imageList(base) {
  return {
    name: 'image-list',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = fileURLToPath(dir);
        const found = [];
        const walk = async (d) => {
          for (const e of await readdir(d, { withFileTypes: true })) {
            const p = join(d, e.name);
            if (e.isDirectory()) await walk(p);
            else if (/\.(webp|jpe?g|png|avif|gif|svg|ico)$/i.test(e.name)) found.push({ url: base + '/' + encodeURI(p.slice(root.length).replace(/\\/g, '/').replace(/^\//, '')), size: (await stat(p)).size });
          }
        };
        await walk(root);
        found.sort((a, b) => a.size - b.size);
        await writeFile(join(root, 'precache.json'), JSON.stringify({ urls: found.map((f) => f.url) }));
      },
    },
  };
}

export default defineConfig({
  site: SITE,
  base: BASE || '/',
  trailingSlash: 'always',
  // Old WordPress pages that were empty. They redirect so old links keep working.
  redirects: {
    '/media/': '/',
    '/newsletters/': '/',
    '/social-media/': '/',
    // These pages now live together on /about/.
    '/our-mission/': '/about/#our-mission',
    '/our-history/': '/about/#our-history',
    '/leadership/': '/about/#leadership',
    '/coaches-mentors/': '/about/#coaches-mentors',
  },
  integrations: [
    starlight({
      title: 'VorTX Programming',
      logo: { src: './public/images/logotype-white.png', replacesTitle: true },
      customCss: ['./src/styles/docs.css'],
      disable404Route: true,
      plugins: [
        // /content is one Obsidian vault. Its docs/ folder becomes the pages at /docs/.
        starlightObsidian({ vault: './content', root: 'docs', output: 'docs' }),
      ],
      sidebar: [
        { label: 'vortx3735.org home', link: '/' },
        { label: 'All resources', link: '/resources/' },
        { label: 'Robots', link: '/robots/' },
        { label: 'Programming notes', items: [obsidianSidebarEntries] },
      ],
    }),
    prefixLinks(BASE),
    imageList(BASE),
  ],
});
