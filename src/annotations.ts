import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { App, Editor, MarkdownRenderChild, type MarkdownPostProcessorContext, Modal, Notice, Setting } from "obsidian";
import { markdownFence } from "./model";
import { annotationRanges, ANNOTATION_PREFIX } from "./annotation-syntax";
import { attachMarginNote, refreshMargin } from "./margin";

function encodeAnnotation(text: string): string {
  const delimiter = markdownFence(text);
  return delimiter + ANNOTATION_PREFIX + text + (text.endsWith("`") ? " " : "") + delimiter;
}

class AnnotationModal extends Modal {
  constructor(app: App, private write: (text: string) => boolean, private existing = "") { super(app); }

  onOpen(): void {
    this.setTitle(this.existing ? "编辑注释" : "插入注释");
    const input = this.contentEl.createEl("textarea", {
      cls: "learner-annotation-input",
      attr: { "aria-label": "注释内容", placeholder: "补充解释、提示或疑问", rows: "4" },
    });
    input.value = this.existing;
    new Setting(this.contentEl).addButton((button) => button.setButtonText(this.existing ? "保存" : "插入").setCta().onClick(() => {
      const text = input.value.replace(/\s*\r?\n\s*/g, " ").trim();
      if (!text) return;
      if (!this.write(text)) new Notice("笔记已变动，请重新定位注释。");
      this.close();
    }));
    input.focus();
  }

  onClose(): void { this.contentEl.empty(); }
}

export function insertAnnotation(app: App, editor: Editor, stillEditing: () => boolean): void {
  const original = editor.getValue();
  const end = editor.getCursor("to");
  new AnnotationModal(app, (text) => {
    if (!stillEditing() || editor.getValue() !== original) return false;
    editor.replaceRange(" " + encodeAnnotation(text), end);
    return true;
  }).open();
}

class PreviewAnnotation extends MarkdownRenderChild {
  private detach?: () => void;
  private frame = 0;

  constructor(element: HTMLElement, private value: string) { super(element); }

  onload(): void {
    const frameWindow = this.containerEl.ownerDocument.defaultView;
    if (!frameWindow) return;
    let attempts = 0;
    const attach = () => {
      if (this.containerEl.isConnected) {
        this.detach = attachMarginNote(this.containerEl, this.value);
      } else if (++attempts < 30) {
        this.frame = frameWindow.requestAnimationFrame(attach);
      }
    };
    attach();
  }

  onunload(): void {
    this.containerEl.ownerDocument.defaultView?.cancelAnimationFrame(this.frame);
    this.detach?.();
  }
}

export function renderAnnotations(element: HTMLElement, context: MarkdownPostProcessorContext): void {
  for (const code of element.querySelectorAll("code")) {
    const text = code.textContent ?? "";
    if (!text.startsWith(ANNOTATION_PREFIX) || code.closest("pre")) continue;
    const anchor = code.ownerDocument.createElement("span");
    anchor.className = "learner-annotation-anchor";
    anchor.setAttribute("aria-hidden", "true");
    code.replaceWith(anchor);
    context.addChild(new PreviewAnnotation(anchor, text.slice(ANNOTATION_PREFIX.length).trimEnd()));
  }
}

class EditorAnnotation extends WidgetType {
  constructor(private value: string) { super(); }
  eq(other: EditorAnnotation): boolean { return other.value === this.value; }

  toDOM(view: EditorView): HTMLElement {
    const anchor = view.dom.ownerDocument.createElement("span");
    anchor.className = "learner-annotation-anchor";
    anchor.setAttribute("aria-hidden", "true");
    anchor.dataset.learnerNote = this.value;
    return anchor;
  }
}

export function annotationEditor(app: App) {
  const build = (view: EditorView): DecorationSet => {
    return Decoration.set(annotationRanges(view.state.doc.toString()).map(({ from, to, text }) =>
      Decoration.replace({ widget: new EditorAnnotation(text) }).range(from, to)));
  };
  return ViewPlugin.fromClass(class {
    decorations: DecorationSet;
    private readonly observer: MutationObserver;
    private readonly anchors = new Map<HTMLElement, () => void>();
    private readonly win: Window;
    private frame = 0;

    constructor(private view: EditorView) {
      this.win = view.dom.ownerDocument.defaultView!;
      this.decorations = build(view);
      this.observer = new MutationObserver(this.schedule);
      this.observer.observe(view.contentDOM, { childList: true, subtree: true });
      this.schedule();
    }

    update(update: ViewUpdate): void {
      if (update.docChanged) this.decorations = build(update.view);
      if (update.docChanged || update.viewportChanged || update.geometryChanged) this.schedule();
    }

    destroy(): void {
      this.win.cancelAnimationFrame(this.frame);
      this.observer.disconnect();
      for (const detach of this.anchors.values()) detach();
    }

    private schedule = (): void => {
      if (this.frame) return;
      this.frame = this.win.requestAnimationFrame(() => {
        this.frame = 0;
        if (!this.view.dom.isConnected) return;
        const visible = new Set(this.view.contentDOM.querySelectorAll<HTMLElement>("[data-learner-note]"));
        for (const [anchor, detach] of this.anchors) {
          if (!visible.has(anchor)) {
            detach();
            this.anchors.delete(anchor);
          }
        }
        for (const anchor of visible) {
          if (this.anchors.has(anchor)) continue;
          const value = anchor.dataset.learnerNote ?? "";
          this.anchors.set(anchor, attachMarginNote(anchor, value, () => this.edit(anchor, value)));
        }
        refreshMargin(this.view.dom);
      });
    };

    private edit(anchor: HTMLElement, value: string): void {
      const view = this.view;
      const position = view.posAtDOM(anchor);
      const line = view.state.doc.lineAt(position);
      const match = annotationRanges(line.text).find((range) =>
        range.from + line.from <= position && range.to + line.from >= position && range.text === value);
      if (!match) return;
      const document = view.state.doc;
      new AnnotationModal(app, (text) => {
        if (!view.dom.isConnected || view.state.doc !== document) return false;
        view.dispatch({ changes: { from: line.from + match.from, to: line.from + match.to, insert: encodeAnnotation(text) } });
        return true;
      }, value).open();
    }
  }, { decorations: (editor) => editor.decorations });
}
