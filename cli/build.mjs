#!/usr/bin/env node
import { runBuildCli } from './run-build.mjs';

process.exitCode = await runBuildCli();
