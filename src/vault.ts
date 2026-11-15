import { App, normalizePath, parseLinktext, stringifyYaml, TFile, TFolder } from "obsidian";
import {
  type Activity, BANK, inFolder, markdownFence, parseQuestion, type Question,
  RECORDS, RESULTS, type Result,
} from "./model";

export class LearningVault {
  private pending = new Map<string, Activity>();
  private lastWriteTime = 0;

  constructor(private app: App) {}

  questionFile(path: string, sourcePath: string): TFile | null {
    const file = this.app.metadataCache.getFirstLinkpathDest(parseLinktext(path).path, sourcePath);
    return file && this.isQuestionFile(file) ? file : null;
  }

  isQuestionFile(file: TFile): boolean {
    return inFolder(file.path, BANK) && file.extension === "md";
  }

  async question(file: TFile): Promise<Question | null> {
    const fields = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!fields) return null;
    const name = fields.title;
    const title = typeof name === "string" && name.trim() ? name.trim() : file.basename;
    return parseQuestion(file.path, title, fields, await this.app.vault.cachedRead(file));
  }

  async questions(): Promise<Question[]> {
    const files = this.app.vault.getMarkdownFiles().filter((file) => this.isQuestionFile(file));
    const results = await Promise.allSettled(files.map((file) => this.question(file)));
    return results.flatMap((result) => result.status === "fulfilled" && result.value ? [result.value] : []);
  }

  related(question: Question, note: TFile): boolean {
    if (question.path === note.path) return true;
    const cache = this.app.metadataCache.getFileCache(note);
    const forward = cache?.links?.some(({ link }) => this.questionFile(link, note.path)?.path === question.path);
    if (forward) return true;
    return question.knowledge.some((link) => {
      const target = link.slice(2, -2).split("|", 1)[0];
      const { path } = parseLinktext(target);
      return this.app.metadataCache.getFirstLinkpathDest(path, question.path)?.path === note.path;
    });
  }

  activities(): Activity[] {
    const events: Activity[] = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!inFolder(file.path, RECORDS)) continue;
      const fields = this.app.metadataCache.getFileCache(file)?.frontmatter;
      const pending = this.pending.get(file.path);
      if (pending && !fields) {
        events.push(pending);
        continue;
      }
      this.pending.delete(file.path);
      if (!fields || typeof fields.question_id !== "string") continue;
      const time = Date.parse(String(fields.created));
      if (!Number.isFinite(time)) continue;
      if (fields.kind === "favorite" && typeof fields.saved === "boolean") {
        events.push({ kind: "favorite", question: fields.question_id, saved: fields.saved, time });
      }
      if (fields.kind === "attempt" && RESULTS.includes(fields.result)) {
        events.push({ kind: "attempt", question: fields.question_id, result: fields.result, time });
      }
    }
    return events;
  }

  async save(question: Question, activity: { result: Result; answer: string } | { saved: boolean }): Promise<void> {
    const time = Math.max(Date.now(), this.lastWriteTime + 1);
    this.lastWriteTime = time;
    const created = new Date(time).toISOString();
    const questionLink = `[[${question.path.slice(0, -3)}]]`;
    const event = "saved" in activity
      ? { kind: "favorite" as const, saved: activity.saved }
      : { kind: "attempt" as const, result: activity.result };
    const yaml = stringifyYaml({ ...event, created, question_id: question.id, question: questionLink });
    const fence = "answer" in activity ? markdownFence(activity.answer) : "";
    const body = "answer" in activity
      ? `## 作答\n\n${activity.answer ? `${fence}\n${activity.answer}\n${fence}\n` : "（口头回忆）\n"}`
      : `${activity.saved ? "加入" : "移出"}错题与收藏。\n`;
    await this.ensureRecordFolder();
    const id = globalThis.crypto.randomUUID();
    const path = normalizePath(`${RECORDS}/${created.slice(0, 10)}-${id}.md`);
    await this.app.vault.create(path, `---\n${yaml.trimEnd()}\n---\n\n题目：${questionLink}\n\n${body}`);
    this.pending.set(path, { ...event, question: question.id, time });
  }

  private async ensureRecordFolder(): Promise<void> {
    for (const path of ["学习记录", RECORDS]) {
      if (this.app.vault.getAbstractFileByPath(path) instanceof TFolder) continue;
      try {
        await this.app.vault.createFolder(path);
      } catch (error) {
        if (!(this.app.vault.getAbstractFileByPath(path) instanceof TFolder)) throw error;
      }
    }
  }
}
