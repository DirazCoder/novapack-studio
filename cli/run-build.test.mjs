import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseArgs, runBuildCli } from './run-build.mjs';

test('CLI argument parser handles project, target, output, and signing options', () => {
  const parsed = parseArgs([
    '--project', 'project',
    '--target', 'release',
    '--out', 'artifacts',
    '--integrity', 'sha256',
    '--signing-key', 'publisher.jwk',
    '--signing-method', 'ed25519',
    '--signer', 'Example Publisher',
  ]);
  assert.equal(parsed.projectDir, 'project');
  assert.equal(parsed.targetName, 'release');
  assert.equal(parsed.outDir, 'artifacts');
  assert.equal(parsed.integrityMethod, 'sha256');
  assert.equal(parsed.signingKeyPath, 'publisher.jwk');
  assert.equal(parsed.signerName, 'Example Publisher');
});

test('CLI rejects conflicting and unsupported options', () => {
  assert.throws(() => parseArgs(['--all', '--target', 'release']), /cannot be used together/);
  assert.throws(() => parseArgs(['--integrity', 'md5']), /Unsupported integrity method/);
  assert.throws(() => parseArgs(['--signer', 'Publisher']), /requires --signing-key/);
  assert.throws(() => parseArgs(['--unknown']), /Unknown option/);
});

test('CLI lists configured targets without invoking Studio', async (t) => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novapack-cli-list-'));
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(projectDir, 'manifest.json'), JSON.stringify({
    id: 'com.example.cli',
    name: 'CLI App',
    version: '1.0.0',
    entry: 'index.html',
  }));
  fs.writeFileSync(path.join(projectDir, 'index.html'), '<!doctype html>');
  fs.writeFileSync(path.join(projectDir, 'novapack.json'), JSON.stringify({
    version: 1,
    defaultTarget: 'app',
    targets: [{ name: 'app', type: 'app' }],
  }));

  const lines = [];
  const originalLog = console.log;
  console.log = (...values) => lines.push(values.join(' '));
  try {
    assert.equal(await runBuildCli(['--project', projectDir, '--list']), 0);
  } finally {
    console.log = originalLog;
  }
  assert.deepEqual(lines, ['app\tapp\tcom.example.cli\tmanifest.json']);
});

test('CLI builds app and library targets without launching Studio', async (t) => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novapack-cli-build-'));
  t.after(() => fs.rmSync(projectDir, { recursive: true, force: true }));
  const appDir = path.join(projectDir, 'app');
  const libraryDir = path.join(projectDir, 'library');
  fs.mkdirSync(appDir);
  fs.mkdirSync(libraryDir);
  fs.writeFileSync(path.join(appDir, 'manifest.json'), JSON.stringify({
    id: 'com.example.cliapp',
    name: 'CLI App',
    version: '1.0.0',
    entry: 'app/index.html',
  }));
  fs.writeFileSync(path.join(appDir, 'index.html'), '<!doctype html>');
  fs.writeFileSync(path.join(libraryDir, 'manifest.json'), JSON.stringify({
    kind: 'library',
    id: 'com.example.clilib',
    version: '1.0.0',
    entry: 'library/index.js',
    exports: ['value'],
  }));
  fs.writeFileSync(path.join(libraryDir, 'index.js'), 'export const value = 1;');
  fs.writeFileSync(path.join(projectDir, 'novapack.json'), JSON.stringify({
    version: 1,
    defaultTarget: 'app',
    targets: [
      { name: 'app', type: 'app', manifest: 'app/manifest.json' },
      { name: 'library', type: 'library', manifest: 'library/manifest.json' },
    ],
  }));

  const originalLog = console.log;
  const originalError = console.error;
  console.log = () => {};
  console.error = () => {};
  let exitCode;
  try {
    exitCode = await runBuildCli([
      '--project', projectDir,
      '--all',
      '--integrity', 'none',
    ]);
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
  assert.equal(exitCode, 0);
  assert.ok(fs.existsSync(path.join(projectDir, 'dist', 'app', 'com.example.cliapp.novaapp')));
  assert.ok(fs.existsSync(path.join(projectDir, 'dist', 'library', 'com.example.clilib.novalib')));
});
