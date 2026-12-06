#!/usr/bin/env node
import { runBuildCli } from './run-build.mjs';

process.exitCode = await runBuildCli(process.argv.slice(2), { forcedType: 'library' });
