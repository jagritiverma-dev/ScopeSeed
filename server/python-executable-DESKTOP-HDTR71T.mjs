import { existsSync } from "node:fs";
import { isAbsolute, join, win32 } from "node:path";

export function resolvePythonExecutable(
  root,
  {
    pythonExecutable = process.env.PYTHON_EXECUTABLE,
    virtualEnvironment = process.env.VIRTUAL_ENV,
    platform = process.platform,
  } = {},
) {
  const isConfiguredPath =
    pythonExecutable &&
    (platform === "win32"
      ? win32.isAbsolute(pythonExecutable)
      : isAbsolute(pythonExecutable));
  if (pythonExecutable && (!isConfiguredPath || existsSync(pythonExecutable))) {
    return pythonExecutable;
  }

  for (const environment of [
    virtualEnvironment,
    join(root, ".venv-local"),
    join(root, ".venv"),
  ]) {
    if (!environment) continue;
    const virtualEnvironmentPython = join(
      environment,
      platform === "win32" ? "Scripts" : "bin",
      platform === "win32" ? "python.exe" : "python",
    );
    if (existsSync(virtualEnvironmentPython)) return virtualEnvironmentPython;
  }

  return platform === "win32" ? "python" : "python3";
}
