import { existsSync } from "node:fs";
import { isAbsolute, win32 } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolvePythonExecutable } from "../server/python-executable.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const configuredPython = process.env.PYTHON_EXECUTABLE;
const configuredPythonIsAbsolute =
  configuredPython &&
  (process.platform === "win32"
    ? win32.isAbsolute(configuredPython)
    : isAbsolute(configuredPython));
const pythonExecutable = resolvePythonExecutable(root);
if (configuredPythonIsAbsolute && !existsSync(configuredPython)) {
  console.warn(
    `PYTHON_EXECUTABLE does not exist: ${configuredPython}. Falling back to ${pythonExecutable}.`,
  );
}
const children = [
  spawn(
    pythonExecutable,
    [
      "-m",
      "uvicorn",
      "server.source_api:app",
      "--host",
      "127.0.0.1",
      "--port",
      "8000",
    ],
    { cwd: root, stdio: "inherit", env: { ...process.env } },
  ),
  spawn(process.execPath, ["--env-file-if-exists=.env", "server/index.mjs"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PYTHON_SOURCE_API_URL: "http://127.0.0.1:8000" },
  }),
  spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--host",
      "127.0.0.1",
      ...process.argv.slice(2),
    ],
    { cwd: root, stdio: "inherit" },
  ),
];

let stopping = false;

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

const processNames = ["Python source API", "ScopeSeed API", "Vite frontend"];

for (const [index, child] of children.entries()) {
  const name = processNames[index];
  child.on("error", (error) => {
    console.error(`Could not start ${name}.`, error);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.error(
      `${name} exited unexpectedly (${signal ? `signal ${signal}` : `exit code ${code}`}). Stopping development services.`,
    );
    stop(code || 1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
