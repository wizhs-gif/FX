import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('standalone HTML packager', () => {
  it('inlines the entry HTML, stylesheet, script, and local assets', () => {
    const root = mkdtempSync(join(tmpdir(), 'fx-standalone-'));
    const input = join(root, 'index.html');
    const output = join(root, 'game.html');
    mkdirSync(join(root, 'assets'));
    writeFileSync(input, '<!doctype html><link rel="stylesheet" href="/assets/app.css"><script type="module" src="/assets/app.js"></script>');
    writeFileSync(join(root, 'assets', 'app.css'), 'body{background:url("/assets/pixel.svg")}');
    writeFileSync(join(root, 'assets', 'app.js'), 'document.body.dataset.ready = "yes";');
    writeFileSync(join(root, 'assets', 'pixel.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');

    execFileSync(process.execPath, ['scripts/inline-standalone.mjs', '--input', input, '--root', root, '--output', output], { cwd: process.cwd() });

    const html = readFileSync(output, 'utf8');
    expect(html).toContain('<style>body{background:url("data:image/svg+xml;base64,');
    expect(html).toContain('<script type="module">document.body.dataset.ready = "yes";</script>');
    expect(html).not.toContain('href="/assets/app.css"');
    expect(html).not.toContain('src="/assets/app.js"');
  });
});
