import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME_TYPES = {
  '.css': 'text/css',
  '.gif': 'image/gif',
  '.html': 'text/html',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.mjs': 'text/javascript',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token.startsWith('--')) args[token.slice(2)] = argv[index + 1];
  }
  if (!args.input || !args.root || !args.output) {
    throw new Error('Usage: node scripts/inline-standalone.mjs --input <index.html> --root <dist> --output <game.html>');
  }
  return args;
}

function walkFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walkFiles(path));
    else files.push(path);
  }
  return files;
}

function dataUri(path) {
  const mime = MIME_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
  return `data:${mime};base64,${readFileSync(path).toString('base64')}`;
}

function createAssetMap(root) {
  const replacements = [];
  for (const path of walkFiles(root)) {
    const relativePath = relative(root, path).replaceAll('\\', '/');
    const uri = dataUri(path);
    const urls = new Set([`/${relativePath}`, `./${relativePath}`, relativePath]);
    // Public assets are copied below dist/assets, while test fixtures and hand-built
    // entry files sometimes keep the same URL one directory higher.
    if (relativePath.startsWith('assets/')) urls.add(`/${relativePath.slice('assets/'.length)}`);
    for (const url of urls) replacements.push([url, uri]);
  }
  return replacements.sort((left, right) => right[0].length - left[0].length);
}

function resolveLocal(root, inputPath) {
  const clean = decodeURIComponent(inputPath.split(/[?#]/, 1)[0]).replace(/^\/+/, '');
  const candidates = [join(root, clean)];
  if (clean.startsWith('assets/')) candidates.push(join(root, clean.slice('assets/'.length)));
  const path = candidates.find(candidate => statSync(candidate, { throwIfNoEntry: false })?.isFile());
  if (!path) throw new Error(`Cannot inline missing local asset: ${inputPath}`);
  return path;
}

function inlineUrls(source, replacements) {
  let result = source;
  for (const [url, uri] of replacements) result = result.split(url).join(uri);
  return result;
}

function inlineStylesheets(html, root, replacements) {
  return html.replace(/<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*>/gi, tag => {
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (!href || /^(?:[a-z]+:)?\/\//i.test(href) || href.startsWith('data:')) return tag;
    const css = inlineUrls(readFileSync(resolveLocal(root, href), 'utf8'), replacements);
    return `<style>${css}</style>`;
  });
}

function inlineScripts(html, root, replacements) {
  return html.replace(/<script\b([^>]*?)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi, (_tag, before, src, after) => {
    if (/^(?:[a-z]+:)?\/\//i.test(src) || src.startsWith('data:')) return _tag;
    const script = inlineUrls(readFileSync(resolveLocal(root, src), 'utf8'), replacements);
    const attributes = `${before}${after}`.replace(/\s+/g, ' ').trim();
    return `<script${attributes ? ` ${attributes}` : ''}>${script}</script>`;
  });
}

export function buildStandaloneHtml({ input, root, output }) {
  const source = readFileSync(input, 'utf8');
  const replacements = createAssetMap(root);
  const styled = inlineStylesheets(source, root, replacements);
  const scripted = inlineScripts(styled, root, replacements);
  const html = inlineUrls(scripted, replacements);
  writeFileSync(output, html);
  return { output, bytes: Buffer.byteLength(html), replacements: replacements.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const result = buildStandaloneHtml({
    input: resolve(args.input),
    root: resolve(args.root),
    output: resolve(args.output),
  });
  console.log(`Standalone HTML written to ${result.output} (${result.bytes} bytes)`);
}
