// Use the independent DME checkout only during upgrades, never in the app build.
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const source = resolve(process.argv[2] ?? "../Drawing-Media-Engine", "sdk", "drawing-media.ts");
const target = fileURLToPath(new URL("../lib/vendor/drawing-media.ts", import.meta.url));
const upstream = await readFile(source);
if (process.argv.includes("--write")) await writeFile(target, upstream);
if (!upstream.equals(await readFile(target)))
  throw Error("SDK differs from DME. Review the upstream change before syncing with --write.");
console.log("Drawing Media SDK matches the DME checkout.");
