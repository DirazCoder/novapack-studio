#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const cliDirectory = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(cliDirectory, 'run-build.mjs'));
const { buildTarget } = require('../src/sdk/builder.js');
const { resolveBuildTargets } = require('../src/sdk/build-config.js');

const INTEGRITY_METHODS = new Set(['blake3', 'sha256', 'sha512', 'none']);
const SIGNING_METHODS = new Set([
  'ed25519',
  'ml-dsa-65',
  'ed448',
  'ecdsa-p256',
  'ecdsa-p384',
  'rsa-pss-4096',
]);

export function parseArgs(args) {
  const options = {
    projectDir: process.cwd(),
    targetName: null,
    all: false,
    outDir: null,
    integrityMethod: 'blake3',
    signingKeyPath: null,
    signingMethod: 'ed25519',
    signerName: null,
    help: false,
    list: false,
  };
  const valueOptions = new Map([
    ['--project', 'projectDir'],
    ['--target', 'targetName'],
    ['--out', 'outDir'],
    ['--integrity', 'integrityMethod'],
    ['--signing-key', 'signingKeyPath'],
    ['--signing-method', 'signingMethod'],
    ['--signer', 'signerName'],
  ]);
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }
    if (arg === '--all') {
      options.all = true;
      continue;
    }
    if (arg === '--list') {
      options.list = true;
      continue;
    }
    const key = valueOptions.get(arg);
    if (key) {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a value`);
      options[key] = value;
      continue;
    }
    throw new Error(`Unknown option: ${arg}`);
  }
  if (options.targetName && options.all) throw new Error('--target and --all cannot be used together');
  if (!INTEGRITY_METHODS.has(options.integrityMethod)) {
    throw new Error(`Unsupported integrity method "${options.integrityMethod}". Choose ${[...INTEGRITY_METHODS].join(', ')}.`);
  }
  if (!SIGNING_METHODS.has(options.signingMethod)) {
    throw new Error(`Unsupported signing method "${options.signingMethod}". Choose ${[...SIGNING_METHODS].join(', ')}.`);
  }
  if (options.signerName && !options.signingKeyPath) {
    throw new Error('--signer requires --signing-key');
  }
  return options;
}

function printHelp(scriptName, forcedType) {
  const typeDescription = forcedType ? ` (${forcedType} targets only)` : '';
  console.log(`NovaByte package builder${typeDescription}

Usage:
  node ${scriptName} [options]

Options:
  --project <dir>          Project directory (default: current directory)
  --target <name>          Build one target from novapack.json
  --all                    Build every matching target in novapack.json
  --out <dir>              Output directory (default: <project>/dist)
  --integrity <method>     blake3, sha256, sha512, or none (default: blake3)
  --signing-key <file>     Private JWK JSON file; builds unsigned if omitted
  --signing-method <name>  ed25519, ml-dsa-65, ed448, ecdsa-p256,
                           ecdsa-p384, or rsa-pss-4096 (default: ed25519)
  --signer <name>          Signer name to embed in the package
  --list                   List matching configured targets
  -h, --help               Show this help

Without novapack.json, the manifest selects one app or library target. C/C++
app projects need emcc on PATH (or NOVAPACK_EMSDK pointing to an Emscripten SDK).`);
}

export async function runBuildCli(args = process.argv.slice(2), { forcedType = null } = {}) {
  let options;
  try {
    options = parseArgs(args);
    if (options.help) {
      printHelp(path.basename(process.argv[1] || 'cli/build.mjs'), forcedType);
      return 0;
    }

    const projectDir = path.resolve(options.projectDir);
    const config = resolveBuildTargets(projectDir);
    let targets = config.targets;
    if (forcedType) targets = targets.filter((target) => target.type === forcedType);
    if (options.targetName) targets = targets.filter((target) => target.name === options.targetName);
    else if (!options.all && !options.list) {
      const defaultTarget = config.targets.find((target) => target.name === config.defaultTarget);
      if (defaultTarget && targets.includes(defaultTarget)) {
        targets = [defaultTarget];
      } else if (targets.length === 1) {
        targets = [targets[0]];
      } else {
        targets = [];
      }
    }
    if (targets.length === 0) {
      throw new Error(options.targetName
        ? `No matching ${forcedType || ''} build target named "${options.targetName}".`
        : `No ${forcedType || ''} build targets found.`);
    }
    if (!options.all && targets.length !== 1) {
      throw new Error('Select one target with --target or use --all.');
    }
    if (options.list) {
      for (const target of targets) {
        console.log(`${target.name}\t${target.type}\t${target.manifest.id}\t${target.manifestPath}`);
      }
      return 0;
    }
    if (options.targetName && !config.targets.some((target) => target.name === options.targetName)) {
      throw new Error(`Build target not found: ${options.targetName}`);
    }

    let signingKey;
    if (options.signingKeyPath) {
      const keyPath = path.resolve(options.signingKeyPath);
      try {
        signingKey = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
      } catch (error) {
        throw new Error(`Could not read signing JWK "${keyPath}": ${error.message}`);
      }
      if (!signingKey || typeof signingKey !== 'object' || Array.isArray(signingKey)) {
        throw new Error('Signing key file must contain a JWK JSON object.');
      }
    }

    const outputRoot = options.outDir ? path.resolve(options.outDir) : path.join(projectDir, 'dist');
    let failed = false;
    for (const target of targets) {
      const outDir = config.targets.length > 1 ? path.join(outputRoot, target.name) : outputRoot;
      console.log(`\nBuilding ${target.type} target "${target.name}" (${target.manifest.id})`);
      const result = await buildTarget({
        projectDir,
        targetName: target.name,
        outDir,
        integrityMethod: options.integrityMethod,
        signingKey,
        signingMethod: options.signingMethod,
        signerName: options.signerName || undefined,
        onLog(type, message) {
          const prefix = type === 'error' ? 'ERROR' : type === 'warn' ? 'WARN' : type.toUpperCase();
          console.log(`[${prefix}] ${message}`);
        },
      });
      if (!result.success) {
        failed = true;
        console.error(`Failed to build "${target.name}": ${result.error}`);
      } else {
        console.log(`Created ${result.outFile}`);
      }
    }
    return failed ? 1 : 0;
  } catch (error) {
    console.error(`novapack: ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await runBuildCli();
}
