'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { matchesBuildTarget, resolveBuildTargets } = require('./build-config.js');

function createProject(t, files) {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novapack-build-config-'));
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = path.join(projectDir, ...relativePath.split('/'));
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content);
  }
  return projectDir;
}

test('projects without novapack.json infer their one target from the manifest', (t) => {
  const projectDir = createProject(t, {
    'manifest.json': JSON.stringify({ id: 'com.example.app', name: 'Example', version: '1.0.0', entry: 'index.html' }),
  });
  const config = resolveBuildTargets(projectDir);
  assert.equal(config.defaultTarget, 'default');
  assert.equal(config.targets[0].type, 'app');
  assert.equal(config.targets[0].manifestPath, 'manifest.json');
});

test('novapack.json resolves multiple typed targets and safe file patterns', (t) => {
  const projectDir = createProject(t, {
    'app/manifest.json': JSON.stringify({ id: 'com.example.app', entry: 'app/index.html' }),
    'library/manifest.json': JSON.stringify({ kind: 'library', id: 'com.example.library', entry: 'library/index.js' }),
    'novapack.json': JSON.stringify({
      version: 1,
      defaultTarget: 'library',
      targets: [
        { name: 'app', type: 'app', manifest: 'app/manifest.json', include: ['app/**'], exclude: ['app/test/**'] },
        { name: 'library', type: 'library', manifest: 'library/manifest.json', include: ['library/**'] },
      ],
    }),
  });
  const config = resolveBuildTargets(projectDir);
  assert.equal(config.defaultTarget, 'library');
  assert.deepEqual(config.targets.map(({ name, type }) => [name, type]), [
    ['app', 'app'],
    ['library', 'library'],
  ]);
  assert.equal(matchesBuildTarget('app/index.html', config.targets[0]), true);
  assert.equal(matchesBuildTarget('app/test/index.html', config.targets[0]), false);
  assert.equal(matchesBuildTarget('library/index.js', config.targets[0]), false);
});

test('targets without include globs default to their manifest folder', (t) => {
  const projectDir = createProject(t, {
    'apps/web/manifest.json': JSON.stringify({ id: 'com.example.web', entry: 'apps/web/index.html' }),
    'novapack.json': JSON.stringify({
      version: 1,
      targets: [{ name: 'web', type: 'app', manifest: 'apps/web/manifest.json' }],
    }),
  });
  const [target] = resolveBuildTargets(projectDir).targets;
  assert.deepEqual(target.include, ['apps/web/**']);
  assert.equal(matchesBuildTarget('apps/web/index.html', target), true);
  assert.equal(matchesBuildTarget('libraries/shared/index.js', target), false);
});

test('novapack.json rejects unsafe manifest paths, target type mismatches, and duplicate outputs', (t) => {
  const projectDir = createProject(t, {
    'manifest.json': JSON.stringify({ id: 'com.example.app', entry: 'index.html' }),
  });
  const configPath = path.join(projectDir, 'novapack.json');
  const writeConfig = (config) => fs.writeFileSync(configPath, JSON.stringify(config));
  const target = { name: 'main', type: 'app', manifest: 'manifest.json' };

  writeConfig({ version: 1, targets: [{ ...target, manifest: '../outside.json' }] });
  assert.throws(() => resolveBuildTargets(projectDir), /safe project-relative path/);

  writeConfig({ version: 1, targets: [{ ...target, type: 'library' }] });
  assert.throws(() => resolveBuildTargets(projectDir), /is a library but/);

  writeConfig({
    version: 1,
    targets: [target, { ...target, name: 'other' }],
  });
  assert.throws(() => resolveBuildTargets(projectDir), /duplicate app package ID/);
});
