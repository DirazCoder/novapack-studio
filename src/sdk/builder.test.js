'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { buildTarget, loadPackage, previewProjectFiles } = require('./builder.js');
const { resolveBuildTargets } = require('./build-config.js');

function createProject(t) {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novapack-target-build-'));
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  const write = (relativePath, content) => {
    const filePath = path.join(projectDir, ...relativePath.split('/'));
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content);
  };
  write('app/manifest.json', JSON.stringify({
    id: 'com.example.app',
    name: 'Example App',
    version: '1.0.0',
    entry: 'app/index.html',
  }));
  write('app/index.html', '<!doctype html><title>App</title>');
  write('app/private/test.txt', 'not packaged');
  write('library/manifest.json', JSON.stringify({
    kind: 'library',
    id: 'com.example.library',
    version: '1.0.0',
    entry: 'library/index.js',
    exports: ['value'],
    styles: ['library/style.css'],
  }));
  write('library/index.js', 'exports.value = 1;');
  write('library/style.css', '.example { color: red; }');
  write('README.md', 'project notes');
  write('novapack.json', JSON.stringify({
    version: 1,
    defaultTarget: 'app',
    targets: [
      {
        name: 'app',
        type: 'app',
        manifest: 'app/manifest.json',
        include: ['app/**'],
        exclude: ['app/private/**'],
      },
      {
        name: 'library',
        type: 'library',
        manifest: 'library/manifest.json',
        include: ['library/**'],
      },
    ],
  }));
  return { projectDir, write };
}

test('buildTarget packages only the selected app target files', async (t) => {
  const { projectDir } = createProject(t);
  const outDir = path.join(projectDir, 'output');
  const appTarget = resolveBuildTargets(projectDir).targets[0];
  const preview = previewProjectFiles(projectDir, appTarget);
  assert.deepEqual(preview.included, ['app/index.html']);
  assert.ok(preview.excluded.some((file) => file.path === 'README.md'));

  const result = await buildTarget({
    projectDir,
    outDir,
    integrityMethod: 'none',
    onLog: () => {},
  });
  assert.equal(result.success, true, result.error);
  const pkg = loadPackage(result.outFile);
  assert.deepEqual(Object.keys(pkg.files).sort(), ['app/index.html']);
  assert.equal(pkg.manifest.id, 'com.example.app');
  assert.match(result.outFile, /\.novaapp$/);
});

test('buildTarget packages selected library files and keeps app files out', async (t) => {
  const { projectDir } = createProject(t);
  const outDir = path.join(projectDir, 'output');
  const result = await buildTarget({
    projectDir,
    targetName: 'library',
    outDir,
    integrityMethod: 'none',
    onLog: () => {},
  });
  assert.equal(result.success, true, result.error);
  const pkg = loadPackage(result.outFile);
  assert.deepEqual(Object.keys(pkg.files).sort(), ['library/index.js', 'library/style.css']);
  assert.equal(pkg.manifest.id, 'com.example.library');
  assert.match(result.outFile, /\.novalib$/);
});

test('buildTarget fails when target file rules exclude its manifest entry', async (t) => {
  const { projectDir, write } = createProject(t);
  const configPath = path.join(projectDir, 'novapack.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  config.targets[0].include = ['app/private/**'];
  write('novapack.json', JSON.stringify(config));

  const result = await buildTarget({
    projectDir,
    targetName: 'app',
    outDir: path.join(projectDir, 'output'),
    integrityMethod: 'none',
    onLog: () => {},
  });
  assert.equal(result.success, false);
  assert.match(result.error, /entry file "app\/index\.html" is not among the packaged files/);
});

test('buildTarget preserves the one-manifest build behavior when no config exists', async (t) => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novapack-legacy-build-'));
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(projectDir, 'manifest.json'), JSON.stringify({
    id: 'com.example.legacy',
    name: 'Legacy App',
    version: '1.0.0',
    entry: 'index.html',
  }));
  fs.writeFileSync(path.join(projectDir, 'index.html'), '<!doctype html><title>Legacy</title>');

  const result = await buildTarget({
    projectDir,
    outDir: path.join(projectDir, 'output'),
    integrityMethod: 'none',
    onLog: () => {},
  });
  assert.equal(result.success, true, result.error);
  assert.match(result.outFile, /com\.example\.legacy\.novaapp$/);
  assert.deepEqual(Object.keys(loadPackage(result.outFile).files), ['index.html']);
});
