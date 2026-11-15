import { Component, ItemView, MarkdownRenderer, Notice, TFile, WorkspaceLeaf } from "obsidian";
import { type Question, readActivities, RESULTS, type Result, reviewQueue } from "./model";
import { LearningVault } from "./vault";

export const PRACTICE_VIEW = "learner-practice";
type Mode = "related" | "all" | "favorite" | 5 | 15 | 30;
type Draft = { answer: string; revealed: boolean; result: Result };
let answerGroup = 0;

export class PracticeView extends ItemView {
  private mode: Mode = "related";
  private note: TFile | null = null;
  private selection: Question | null = null;
  private renderer: Component | null = null;
  private revision = 0;
  private busy = false;
  private drafts = new Map<string, Draft>();

  constructor(leaf: WorkspaceLeaf, private store: LearningVault) {
    super(leaf);
  }

  getViewType(): string { return PRACTICE_VIEW; }
  getDisplayText(): string { return "Learner"; }
  getIcon(): string { return "graduation-cap"; }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("learner-view");
    this.note = this.app.workspace.getActiveFile();
    await this.render();
  }

  async onClose(): Promise<void> {
    this.revision++;
    this.clearRenderer();
  }

  follow(note: TFile | null): void {
    this.note = note;
    if (this.mode === "related" && !this.selection && !this.busy) this.redraw();
  }

  refreshList(): void {
    if (!this.selection && !this.busy) this.redraw();
  }

  showQuestion(question: Question): void {
    if (this.busy) return;
    this.selection = question;
    this.redraw();
  }

  showNote(note: TFile | null): void {
    if (this.busy) return;
    this.note = note;
    this.setMode("related");
  }

  private redraw(): void {
    void this.render().catch((error) => {
      console.error("Learner", error);
      new Notice("Learner 无法读取题库，请重试。");
    });
  }

  private setMode(mode: Mode): void {
    if (this.busy) return;
    this.mode = mode;
    this.selection = null;
    this.redraw();
  }

  private clearRenderer(): void {
    if (this.renderer) this.removeChild(this.renderer);
    this.renderer = null;
  }

  private button(parent: HTMLElement, text: string, action: () => void, active = false): HTMLButtonElement {
    const button = parent.createEl("button", { text, cls: active ? "mod-cta" : "", attr: { type: "button" } });
    if (active) button.setAttribute("aria-pressed", "true");
    button.addEventListener("click", action);
    return button;
  }

  private async render(): Promise<void> {
    const revision = ++this.revision;
    const selection = this.selection;
    if (!selection) {
      const questions = await this.store.questions();
      if (revision !== this.revision) return;
      const states = readActivities(questions, this.store.activities());
      this.resetContent();
      const navigation = this.contentEl.createDiv({ cls: "learner-actions" });
      this.button(navigation, "当前笔记", () => this.setMode("related"), this.mode === "related");
      this.button(navigation, "全部题目", () => this.setMode("all"), this.mode === "all");
      this.button(navigation, "错题与收藏", () => this.setMode("favorite"), this.mode === "favorite");
      const review = this.contentEl.createDiv({ cls: "learner-actions" });
      for (const minutes of [5, 15, 30] as const) {
        this.button(review, `${minutes} 分钟复习`, () => this.setMode(minutes), this.mode === minutes);
      }

      let visible = questions;
      if (this.mode === "related") {
        const note = this.note;
        visible = note ? questions.filter((question) => this.store.related(question, note)) : [];
        if (note) this.contentEl.createEl("p", { cls: "learner-muted", text: note.basename });
      } else if (this.mode === "favorite") {
        visible = questions.filter((question) => states.get(question.id)?.saved);
      } else if (typeof this.mode === "number") {
        visible = reviewQueue(questions, states, this.mode, Date.now());
      }
      if (!visible.length) {
        const message = this.mode === "related"
          ? "当前笔记没有关联题目。"
          : this.mode === "favorite" ? "还没有收藏的题目。" : "当前没有符合条件的题目。";
        this.contentEl.createEl("p", { text: message, cls: "learner-muted" });
        return;
      }
      const list = this.contentEl.createDiv({ cls: "learner-question-list" });
      for (const question of visible) {
        const button = this.button(list, question.title, () => this.showQuestion(question));
        button.addClass("learner-question");
        const state = states.get(question.id);
        button.createSpan({
          cls: "learner-muted",
          text: [question.subject, question.type, `${question.minutes} 分钟`, state?.last?.result].filter(Boolean).join(" · "),
        });
      }
      return;
    }
    await this.renderQuestion(selection, revision);
  }

  private resetContent(): void {
    this.clearRenderer();
    this.renderer = this.addChild(new Component());
    this.contentEl.empty();
  }

  private async renderQuestion(question: Question, revision: number): Promise<void> {
    this.resetContent();
    const renderer = this.renderer!;
    const state = readActivities([question], this.store.activities()).get(question.id);
    const draft = this.drafts.get(question.id) ?? { answer: "", revealed: false, result: "未自评" };
    this.drafts.set(question.id, draft);
    const root = this.contentEl.createDiv({ cls: "learner-detail" });
    const actions = root.createDiv({ cls: "learner-actions learner-detail-nav" });
    this.button(actions, "‹ 题目列表", () => this.setMode(this.mode));
    this.button(actions, "打开原题", () => {
      void this.app.workspace.openLinkText(question.path, "", false);
    });
    const card = root.createEl("article", { cls: "learner-card" });
    const stem = card.createDiv({ cls: "learner-card-section" });
    stem.createEl("p", {
      cls: "learner-muted",
      text: [question.subject, question.multiple ? "多选" : question.type, `${question.minutes} 分钟`].filter(Boolean).join(" · "),
    });
    stem.createEl("h2", { text: question.title });
    const prompt = stem.createDiv({ cls: "learner-prompt" });
    const renderMarkdown = (text: string, element: HTMLElement) =>
      MarkdownRenderer.render(this.app, text, element, question.path, renderer);
    await renderMarkdown(question.prompt, prompt);
    if (revision !== this.revision) return;

    const answerArea = card.createDiv({ cls: "learner-card-section learner-answer-area" });
    if (question.type === "选择" || question.type === "判断") {
      const options = question.type === "选择" ? question.options : ["正确", "错误"];
      const group = answerArea.createEl("fieldset", { cls: "learner-options" });
      group.createEl("legend", { text: question.multiple ? "可多选" : "请选择一项" });
      const groupName = `learner-option-${++answerGroup}`;
      const selected = new Set(draft.answer ? draft.answer.split("\n") : []);
      for (const option of options) {
        const row = group.createEl("label", { cls: "learner-option" });
        const input = row.createEl("input", { type: question.multiple ? "checkbox" : "radio", attr: { name: groupName } });
        input.checked = selected.has(option);
        input.addEventListener("change", () => {
          if (!question.multiple) selected.clear();
          if (input.checked) selected.add(option);
          else selected.delete(option);
          draft.answer = options.filter((item) => selected.has(item)).join("\n");
        });
        await renderMarkdown(option, row.createDiv());
        if (revision !== this.revision) return;
      }
    } else {
      const isCode = question.type === "代码";
      const label = answerArea.createEl("label", { text: isCode ? "你的代码" : "你的作答", cls: "learner-input-label" });
      const input = label.createEl("textarea", {
        cls: isCode ? "learner-code" : "",
        attr: {
          rows: isCode ? "8" : "4",
          spellcheck: isCode ? "false" : "true",
          placeholder: isCode ? "在这里输入或粘贴代码" : "写下你的答案",
          ...(isCode ? { autocapitalize: "off", autocomplete: "off" } : {}),
        },
      });
      input.value = draft.answer;
      input.addEventListener("input", () => { draft.answer = input.value; });
      if (isCode) {
        this.button(answerArea, "复制代码", () => {
          void navigator.clipboard.writeText(input.value).then(
            () => new Notice("已复制代码。"),
            () => new Notice("无法访问剪贴板，可在输入框中手动复制。"),
          );
        });
      }
    }

    const footer = card.createDiv({ cls: "learner-card-section learner-card-footer learner-actions" });
    const reveal = this.button(footer, "显示答案", () => {
      draft.revealed = !draft.revealed;
      updateReveal();
      if (draft.revealed && !solution.hasChildNodes()) {
        void renderSolution().catch((error) => {
          solution.empty();
          console.error("Learner", error);
          new Notice("无法显示参考答案，请重试。");
        });
      }
    });
    reveal.addClass("mod-cta");
    let saved = state?.saved ?? false;
    const favorite = this.button(footer, saved ? "移出收藏" : "加入错题与收藏", () => {
      void runSave(async () => {
        await this.store.save(question, { saved: !saved });
        saved = !saved;
        favorite.setText(saved ? "移出收藏" : "加入错题与收藏");
        new Notice(saved ? "已加入错题与收藏。" : "已移出收藏。");
      });
    });
    const solution = root.createDiv({ cls: "learner-solution" });
    solution.id = `learner-solution-${++answerGroup}`;
    reveal.setAttribute("aria-controls", solution.id);
    const evaluation = root.createDiv({ cls: "learner-actions learner-evaluation" });
    const rating = evaluation.createEl("label", { text: "自评" });
    const select = rating.createEl("select");
    for (const result of RESULTS) select.createEl("option", { text: result, value: result });
    select.value = draft.result;
    select.addEventListener("change", () => { draft.result = select.value as Result; });
    const save = this.button(evaluation, "保存练习", () => {
      void runSave(async () => {
        await this.store.save(question, { result: draft.result, answer: draft.answer });
        this.drafts.delete(question.id);
        this.setAfterSave();
      });
    });
    const updateReveal = () => {
      reveal.setText(draft.revealed ? "收起答案" : "显示答案");
      reveal.setAttribute("aria-expanded", String(draft.revealed));
      solution.hidden = !draft.revealed;
    };
    const renderSolution = async () => {
      for (const [title, text] of [
        ["参考答案", question.answer], ["解析", question.explanation], ["评分要点", question.rubric],
      ]) {
        if (!text || revision !== this.revision) continue;
        solution.createEl("h3", { text: title });
        await renderMarkdown(text, solution.createDiv());
      }
    };
    const runSave = async (action: () => Promise<void>) => {
      if (this.busy) return;
      this.busy = true;
      save.disabled = favorite.disabled = true;
      try {
        await action();
      } catch (error) {
        console.error("Learner", error);
        new Notice("写入学习记录失败，请检查目录后重试。");
      } finally {
        this.busy = false;
        save.disabled = favorite.disabled = false;
      }
    };
    updateReveal();
    if (draft.revealed) await renderSolution();
  }

  private setAfterSave(): void {
    new Notice("练习已保存。");
    this.selection = null;
    this.redraw();
  }
}
