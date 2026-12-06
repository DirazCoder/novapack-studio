'use strict';

const fs = require('fs');
const path = require('path');
const { minimatch, escape: escapeGlob } = require('minimatch');

const CONFIG_FILE = 'novapack.json';
const TARGET_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

function isSafeProjectRelativePath(value) {
  return typeof value === 'string'
    && value.length > 0
    && !value.startsWith('/')
    && !/^[A-Za-z]:/.test(value)
    && !value.includes(':')
    && !value.includes('\\')
    && !/[\x00-\x1f\x7f]/.test(value)
    && !value.split('/').includes('..')
    && !value.split('/').includes('');
}

function _validatePatterns(value, field, targetName) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new Error(`novapack.json target "${targetName}" ${field} must be an array of glob patterns`);
  }
  return value.map((pattern, index) => {
    if (!isSafeProjectRelativePath(pattern) || pattern.startsWith('!')) {
      throw new Error(`novapack.json target "${targetName}" ${field}[${index}] is not a safe relative glob`);
    }
    return pattern;
  });
}

function _readManifest(projectDir, relativePath) {
  const manifestPath = path.join(projectDir, ...relativePath.split('/'));
  if (!fs.existsSync(manifestPath) || !fs.statSync(manifestPath).isFile()) {
    throw new Error(`Build target manifest not found: ${relativePath}`);
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid build target manifest "${relativePath}": ${error.message}`);
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error(`Build target manifest "${relativePath}" must contain a JSON object`);
  }
  return manifest;
}

function _normalizeTarget(projectDir, target, index) {
  if (!target || typeof target !== 'object' || Array.isArray(target)) {
    throw new Error(`novapack.json targets[${index}] must be an object`);
  }
  const allowedFields = new Set(['name', 'type', 'manifest', 'include', 'exclude']);
  const unknownFields = Object.keys(target).filter((field) => !allowedFields.has(field));
  if (unknownFields.length) {
    throw new Error(`novapack.json target has unsupported field(s): ${unknownFields.join(', ')}`);
  }
  if (typeof target.name !== 'string' || !TARGET_NAME_PATTERN.test(target.name)) {
    throw new Error(`novapack.json targets[${index}].name must be a short identifier`);
  }
  if (target.type !== 'app' && target.type !== 'library') {
    throw new Error(`novapack.json target "${target.name}" type must be "app" or "library"`);
  }
  const manifestPath = target.manifest === undefined ? 'manifest.json' : target.manifest;
  if (!isSafeProjectRelativePath(manifestPath)) {
    throw new Error(`novapack.json target "${target.name}" manifest must be a safe project-relative path`);
  }
  const manifest = _readManifest(projectDir, manifestPath);
  if (target.type === 'library' && manifest.kind !== 'library') {
    throw new Error(`Build target "${target.name}" is a library but ${manifestPath} does not declare kind: "library"`);
  }
  if (target.type === 'app' && manifest.kind === 'library') {
    throw new Error(`Build target "${target.name}" is an app but ${manifestPath} declares kind: "library"`);
  }
  const include = _validatePatterns(target.include, 'include', target.name);
  const manifestDirectory = path.posix.dirname(manifestPath);
  return {
    name: target.name,
    type: target.type,
    manifestPath,
    manifest,
    include: target.include === undefined && manifestDirectory !== '.'
      ? [`${escapeGlob(manifestDirectory, { windows: false })}/**`]
      : include,
    exclude: _validatePatterns(target.exclude, 'exclude', target.name),
  };
}

function resolveBuildTargets(projectDir) {
  const absDir = path.resolve(projectDir);
  const configPath = path.join(absDir, CONFIG_FILE);
  if (!fs.existsSync(configPath)) {
    const manifestPath = fs.existsSync(path.join(absDir, 'manifest.json'))
      ? 'manifest.json'
      : 'novaapp.json';
    const manifest = _readManifest(absDir, manifestPath);
    return {
      configPath: null,
      defaultTarget: 'default',
      targets: [{
        name: 'default',
        type: manifest.kind === 'library' ? 'library' : 'app',
        manifestPath,
        manifest,
        include: [],
        exclude: [],
      }],
    };
  }

  let config;
  try {
    config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid novapack.json: ${error.message}`);
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('novapack.json must contain a JSON object');
  }
  const unknownFields = Object.keys(config).filter((field) => !['version', 'defaultTarget', 'targets'].includes(field));
  if (unknownFields.length) {
    throw new Error(`novapack.json has unsupported field(s): ${unknownFields.join(', ')}`);
  }
  if (config.version !== 1) {
    throw new Error('novapack.json version must be 1');
  }
  if (!Array.isArray(config.targets) || config.targets.length === 0) {
    throw new Error('novapack.json targets must be a non-empty array');
  }

  const targets = config.targets.map((target, index) => _normalizeTarget(absDir, target, index));
  const seenNames = new Set();
  const seenOutputs = new Set();
  for (const target of targets) {
    if (seenNames.has(target.name)) {
      throw new Error(`novapack.json contains duplicate target name "${target.name}"`);
    }
    seenNames.add(target.name);
    const output = `${target.type}:${target.manifest.id}`;
    if (seenOutputs.has(output)) {
      throw new Error(`novapack.json has duplicate ${target.type} package ID "${target.manifest.id}"`);
    }
    seenOutputs.add(output);
  }
  const defaultTarget = config.defaultTarget === undefined ? targets[0].name : config.defaultTarget;
  if (typeof defaultTarget !== 'string' || !seenNames.has(defaultTarget)) {
    throw new Error('novapack.json defaultTarget must name a configured target');
  }
  return { configPath, defaultTarget, targets };
}

function matchesBuildTarget(relativePath, target) {
  const normalizedPath = relativePath.split(path.sep).join('/');
  const include = Array.isArray(target.include) ? target.include : [];
  const exclude = Array.isArray(target.exclude) ? target.exclude : [];
  if (include.length && !include.some((pattern) => minimatch(normalizedPath, pattern, { dot: false }))) {
    return false;
  }
  return !exclude.some((pattern) => minimatch(normalizedPath, pattern, { dot: false }));
}

module.exports = {
  CONFIG_FILE,
  matchesBuildTarget,
  resolveBuildTargets,
};
