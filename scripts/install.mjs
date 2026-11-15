import { constants } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const project = fileURLToPath(new URL("../", import.meta.url));
if (process.argv.length !== 3) {
  throw new Error('用法：node scripts/install.mjs "Obsidian 库的完整路径"');
}
const vault = path.resolve(process.argv[2]);
const settings = path.join(vault, ".obsidian");
if (!(await stat(settings)).isDirectory()) throw new Error("目标路径不是 Obsidian 库。");
const plugin = path.join(settings, "plugins", "learner");
const assets = ["main.js", "manifest.json", "styles.css"];
await Promise.all(assets.map((file) => stat(path.join(project, "dist", file))));
await mkdir(plugin, { recursive: true });
for (const file of assets) {
  await copyFile(path.join(project, "dist", file), path.join(plugin, file));
}

const kept = [];
async function copyExamples(source, destination) {
  await mkdir(destination, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      await copyExamples(from, to);
    } else if (entry.isFile()) {
      try {
        await copyFile(from, to, constants.COPYFILE_EXCL);
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
        kept.push(path.relative(vault, to));
      }
    }
  }
}
await copyExamples(path.join(project, "vault"), vault);
for (const folder of ["attachments", "学习记录/练习"]) {
  await mkdir(path.join(vault, folder), { recursive: true });
}

const enabledFile = path.join(settings, "community-plugins.json");
let enabled;
try {
  enabled = JSON.parse((await readFile(enabledFile, "utf8")).replace(/^\uFEFF/, ""));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  enabled = [];
}
if (!Array.isArray(enabled)) throw new Error("community-plugins.json 格式无效。");
if (!enabled.includes("learner")) {
  const temporary = enabledFile + `.learner-${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify([...enabled, "learner"], null, 2) + "\n", { flag: "wx" });
  await rename(temporary, enabledFile);
}
console.log(`Learner 已安装到 ${plugin}`);
if (kept.length) console.log("已保留原有文件：\n" + kept.join("\n"));
