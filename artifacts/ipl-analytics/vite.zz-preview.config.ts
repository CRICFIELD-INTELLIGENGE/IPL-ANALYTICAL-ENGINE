// Local preview only (do not commit): this machine can't spawn child processes (EPERM),
// and Vite's Windows realpath helper runs `net use` once. Skip that probe, keep the real config.
import { createRequire, syncBuiltinESMExports } from "node:module";

const cp = createRequire(import.meta.url)("node:child_process");
const exec = cp.exec;
cp.exec = (cmd: string, ...rest: any[]) => {
  if (cmd !== "net use") return exec(cmd, ...rest);
  const cb = rest.find((a) => typeof a === "function");
  if (cb) queueMicrotask(() => cb(new Error("net use skipped"), "", ""));
  return undefined;
};
syncBuiltinESMExports();

export { default } from "./vite.config";
