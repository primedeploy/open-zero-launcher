#!/usr/bin/env node
"use strict";

const { spawnSync } = require("child_process");

const warningFlag = "--disable-warning=DEP0169";
const nodeOptions = [process.env.NODE_OPTIONS, warningFlag]
  .filter(Boolean)
  .join(" ");

const result = spawnSync("yarn", process.argv.slice(2), {
  stdio: "inherit",
  env: {
    ...process.env,
    YARN_IGNORE_PATH: "1",
    NODE_OPTIONS: nodeOptions,
  },
  shell: process.platform === "win32",
});

process.exit(result.status ?? 1);
