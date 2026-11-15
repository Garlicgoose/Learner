import { debounce, MarkdownView, Notice, Platform, Plugin, TFile } from "obsidian";
import { annotationEditor, insertAnnotation, renderAnnotations } from "./annotations";
import { inFolder, RECORDS, START } from "./model";
import { PRACTICE_VIEW, PracticeView } from "./practice";
import { LearningVault } from "./vault";

export default class Learner extends Plugin {
  private store!: LearningVault;

  onload(): void {
    this.store = new LearningVault(this.app);
    this.registerEditorExtension(annotationEditor(this.app));
    this.registerView(PRACTICE_VIEW, (leaf) => new PracticeView(leaf, this.store));
    const launch = () => {
      const file = this.app.workspace.getActiveFile();
      void this.openPractice(file);
    };
    this.addRibbonIcon("graduation-cap", "打开 Learner", launch);
    this.addCommand({ id: "open", name: "打开练习面板", callback: launch });
    this.addCommand({
      id: "start",
      name: "打开使用指南",
      callback: () => { void this.app.workspace.openLinkText(START, "", false); },
    });
    this.addCommand({
      id: "annotate",
      name: "插入注释",
      hotkeys: [{ modifiers: ["Mod", "Shift"], key: "J" }],
      editorCallback: (editor, info) => {
        if (!(info instanceof MarkdownView)) return;
        const file = info.file;
        insertAnnotation(this.app, editor, () => info.file === file);
      },
    });
    this.registerEvent(this.app.workspace.on("file-open", (file) => {
      for (const leaf of this.app.workspace.getLeavesOfType(PRACTICE_VIEW)) {
        if (leaf.view instanceof PracticeView) leaf.view.follow(file);
      }
    }));
    const refresh = debounce(() => {
      for (const leaf of this.app.workspace.getLeavesOfType(PRACTICE_VIEW)) {
        if (leaf.view instanceof PracticeView) leaf.view.refreshList();
      }
    }, 150, true);
    const refreshIfRelevant = (file: TFile) => {
      if (this.store.isQuestionFile(file) || inFolder(file.path, RECORDS)) refresh();
    };
    this.registerEvent(this.app.metadataCache.on("changed", refreshIfRelevant));
    this.registerEvent(this.app.metadataCache.on("deleted", refreshIfRelevant));
    this.registerEvent(this.app.vault.on("rename", (file) => { if (file instanceof TFile) refresh(); }));
    this.register(() => refresh.cancel());
    this.registerMarkdownPostProcessor((element, context) => {
      renderAnnotations(element, context);
      for (const link of element.querySelectorAll<HTMLAnchorElement>("a.internal-link[data-href]")) {
        const file = this.store.questionFile(link.dataset.href ?? "", context.sourcePath);
        if (!file || this.store.questionFile(context.sourcePath, "")?.path === file.path) continue;
        link.addClass("learner-practice-link");
        link.addEventListener("click", (event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          void this.openPractice(file);
        }, { capture: true });
      }
    });
  }

  private async openPractice(note: ReturnType<typeof this.app.workspace.getActiveFile>): Promise<void> {
    try {
      const workspace = this.app.workspace;
      let leaf = workspace.getLeavesOfType(PRACTICE_VIEW)[0];
      if (!leaf) {
        leaf = (Platform.isMobile ? workspace.getLeaf("tab") : workspace.getRightLeaf(false)) ?? workspace.getLeaf("tab");
        await leaf.setViewState({ type: PRACTICE_VIEW, active: true });
      }
      await workspace.revealLeaf(leaf);
      if (!(leaf.view instanceof PracticeView)) return;
      if (note && this.store.isQuestionFile(note)) {
        const question = await this.store.question(note);
        if (question) leaf.view.showQuestion(question);
        else new Notice("题目格式不完整，请检查题型、题干、参考答案与选项。");
      } else {
        leaf.view.showNote(note);
      }
    } catch (error) {
      console.error("Learner", error);
      new Notice("无法打开 Learner 面板。");
    }
  }
}
