import assert from "node:assert/strict";
import { test } from "node:test";
import { readdir, readFile, stat } from "node:fs/promises";
import { BANK, markdownFence, parseQuestion, readActivities, reviewQueue } from "../src/model.ts";
import { annotationRanges } from "../src/annotation-syntax.ts";

const minute = 60_000;
const hour = 60 * minute;

test("样例覆盖五类题和三个时长，题目与知识点双链均可定位", async () => {
  const dir = new URL("../vault/题库/", import.meta.url);
  const files = (await readdir(dir)).filter((name) => name.endsWith(".md"));
  const ids = new Set();
  const types = new Set();
  const durations = new Set();
  let multi = 0;
  let code = 0;
  for (const file of files) {
    const markdown = await readFile(new URL(encodeURIComponent(file), dir), "utf8");
    const yaml = markdown.split("---")[1];
    const fields = Object.fromEntries([...yaml.matchAll(/^(\w+): (.+)$/gm)].map((match) => [match[1], match[2]]));
    if (fields.multiple === "true") fields.multiple = true;
    const [link] = yaml.match(/\[\[.+\]\]/);
    fields.knowledge = [link];
    const question = parseQuestion(`${BANK}/${file}`, file, fields, markdown);
    assert.ok(question, file);
    assert.ok(!ids.has(question.id));
    ids.add(question.id);
    types.add(question.type);
    durations.add(question.minutes);
    if (question.multiple) multi++;
    if (question.type === "代码") code++;
    const [note, heading] = link.slice(2, -2).split("#");
    const linkedNote = await readFile(new URL(encodeURI(`../vault/${note}.md`), import.meta.url), "utf8");
    assert.ok(linkedNote.split(/\r?\n/).includes(`## ${heading}`));
    assert.ok(linkedNote.includes(`[[题库/${file.slice(0, -3)}|`));
  }
  assert.equal(ids.size, 11);
  assert.equal(multi, 2);
  assert.equal(code, 2);
  assert.equal(types.size, 5);
  assert.deepEqual([...durations].sort((a, b) => a - b), [5, 15, 30]);
  assert.ok((await stat(new URL("题库一览.base", dir))).isFile());
});

test("编辑器注释兼容旧的行内标记，并忽略代码示例与转义序列", () => {
  const doc = [
    "---", "example: `注：属性里的示例`", "---",
    "原文 `注：一句话`。还有 ``注：可含 `code` ``。",
    "~~~markdown", "`注：代码块里的示例`", "~~~",
    "转义：\\`注：转义示例`",
    "普通代码 ``return `注：内嵌示例```",
  ].join("\n");
  const annotations = annotationRanges(doc);
  assert.deepEqual(annotations.map(({text}) => text), ["一句话", "可含 `code`"]);
  assert.deepEqual(annotations.map(({from,to}) => doc.slice(from,to)), ["`注：一句话`", "``注：可含 `code` ``"]);
});

test("解析忽略代码块中的章节名并保留代码缩进", () => {
  const question = parseQuestion("题库/code.md", "代码", { type: "代码" }, [
    "## 题干", "题面", "## 参考答案", "~~~~python", "def a():", "    return 1", "## 解析", "~~~~", "## 解析", "真实解析",
  ].join("\r\n"));
  assert.equal(question.minutes, 30);
  assert.equal(question.answer, "~~~~python\ndef a():\n    return 1\n## 解析\n~~~~");
  assert.equal(question.explanation, "真实解析");
  assert.equal(markdownFence("a\n    ```\n  b"), "````");
});

test("复习按时长、是否收藏和最近自评计算，对旧路径记录兼容", () => {
  const now = Date.UTC(2026, 10, 14);
  const template = "## 题干\n问\n## 参考答案\n答";
  const questions = [5, 5, 15, 30].map((minutes, i) =>
    parseQuestion(`题库/${i}.md`, String(i), { id: String(i), type: "问答", minutes }, template));
  const activities = [
    { question: "0", time: now - hour, kind: "attempt", result: "正确" },
    { question: "1", time: now - hour, kind: "favorite", saved: true },
    { question: "1", time: now, kind: "favorite", saved: false },
    { question: "2", time: now - hour, kind: "attempt", result: "不稳" },
    { question: "题库/2.md", time: now, kind: "favorite", saved: true },
    { question: "3", time: now, kind: "attempt", result: "错误" },
  ].reverse();
  const states = readActivities(questions, activities);
  assert.deepEqual(reviewQueue(questions, states, 5, now).map((item) => item.id), ["1"]);
  assert.deepEqual(reviewQueue(questions, states, 15, now).map((item) => item.id), ["2", "1"]);
  assert.deepEqual(reviewQueue(questions, states, 30, now).map((item) => item.id), ["2", "3", "1"]);
});
