import { spawn } from "node:child_process";
import { watch } from "node:fs";

let child = start();

function start() {
  const next = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { stdio: "inherit" });
  next.on("exit", (code) => {
    if (code && code !== 0) console.error(`api durdu (kod ${code})`);
  });
  return next;
}

watch("src", { recursive: true }, () => {
  child.kill();
  setTimeout(() => { child = start(); }, 300);
});
