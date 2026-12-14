import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('PWA icon assets, Digital Asset Links, and static Privacy Policy exist in public/', () => {
  const requiredFiles = [
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-192x192.png',
    'public/pwa-maskable-512x512.png',
    'public/apple-touch-icon.png',
    'public/favicon-32x32.png',
    'public/favicon.ico',
    'public/icon.svg',
    'public/privacy.html',
    'public/.well-known/assetlinks.json',
  ];

  for (const relPath of requiredFiles) {
    const abs = path.resolve(ROOT, relPath);
    assert.ok(fs.existsSync(abs), `Missing PWA file: ${relPath}`);
    assert.ok(fs.statSync(abs).size > 100, `PWA file is unexpectedly empty: ${relPath}`);
  }

  // Verify PNG magic bytes on PNG icons
  for (const pngFile of [
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-512x512.png',
    'public/apple-touch-icon.png',
  ]) {
    const header = fs.readFileSync(path.resolve(ROOT, pngFile)).subarray(0, 4);
    assert.deepEqual([...header], [0x89, 0x50, 0x4e, 0x47], `${pngFile} must be a valid PNG`);
  }

  // Verify Digital Asset Links JSON structure for Google Play TWA
  const assetLinks = JSON.parse(
    fs.readFileSync(path.resolve(ROOT, 'public/.well-known/assetlinks.json'), 'utf8')
  ) as Array<{ relation: string[]; target: { namespace: string; package_name: string } }>;
  assert.ok(Array.isArray(assetLinks) && assetLinks.length >= 1);
  assert.ok(assetLinks[0].relation.includes('delegate_permission/common.handle_all_urls'));
  assert.equal(assetLinks[0].target.namespace, 'android_app');

  // Verify static privacy.html contains key Google Play Data Safety sections
  const privacyHtml = fs.readFileSync(path.resolve(ROOT, 'public/privacy.html'), 'utf8');
  assert.match(privacyHtml, /Google Drive/i);
  assert.match(privacyHtml, /Gemini/i);
  assert.match(privacyHtml, /xóa dữ liệu/i);
});

test('index.html and vite.config.ts satisfy PWA installability & iOS Safari rules', () => {
  const indexHtml = fs.readFileSync(path.resolve(ROOT, 'index.html'), 'utf8');
  assert.match(indexHtml, /<link rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);
  assert.match(indexHtml, /name="mobile-web-app-capable" content="yes"/);
  assert.match(indexHtml, /name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(indexHtml, /name="theme-color"/);

  const viteConfig = fs.readFileSync(path.resolve(ROOT, 'vite.config.ts'), 'utf8');
  assert.match(viteConfig, /VitePWA\(/);
  assert.match(viteConfig, /manifestFilename:\s*'manifest\.json'/);
  assert.match(viteConfig, /display:\s*'standalone'/);
  assert.match(viteConfig, /purpose:\s*'any'/);
  assert.match(viteConfig, /purpose:\s*'maskable'/);
  assert.match(viteConfig, /enabled:\s*true/);
});
