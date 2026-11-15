type Note = {
  anchor: HTMLElement;
  marker: HTMLButtonElement;
  text: string;
  edit?: () => void;
};

const margins = new WeakMap<HTMLElement, NoteMargin>();

export function refreshMargin(surface: HTMLElement): void {
  margins.get(surface)?.schedule();
}

export function attachMarginNote(anchor: HTMLElement, text: string, edit?: () => void): () => void {
  const surface = anchor.closest<HTMLElement>(".cm-editor, .markdown-preview-view");
  const host = surface?.closest<HTMLElement>(".view-content");
  const win = host?.ownerDocument.defaultView;
  if (!host || !surface || !win) return () => {};
  let margin = margins.get(surface);
  if (!margin) {
    margin = new NoteMargin(host, surface, win);
    margins.set(surface, margin);
  }
  return margin.add(anchor, text, edit);
}

class NoteMargin {
  private readonly overlay: HTMLDivElement;
  private readonly popover: HTMLDivElement;
  private readonly observer: ResizeObserver;
  private readonly modeObserver: MutationObserver;
  private readonly notes = new Set<Note>();
  private readonly events = new AbortController();
  private selected: Note | null = null;
  private frame = 0;

  constructor(private host: HTMLElement, private surface: HTMLElement, private win: Window) {
    const mode = surface.matches(".cm-editor") ? "editor" : "reading";
    this.overlay = host.createDiv({ cls: "learner-margin", attr: { "data-mode": mode } });
    this.popover = this.overlay.createDiv({ cls: "learner-margin-popover", attr: { role: "group", "aria-label": "注释" } });
    this.popover.hidden = true;
    host.addEventListener("scroll", this.schedule, { capture: true, passive: true, signal: this.events.signal });
    this.overlay.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.selected) {
        event.stopPropagation();
        this.selected.marker.focus();
        this.toggle(null);
      }
    }, { signal: this.events.signal });
    host.ownerDocument.addEventListener("pointerdown", (event) => {
      if (this.selected && !event.composedPath().includes(this.overlay)) this.toggle(null);
    }, { signal: this.events.signal });
    this.observer = new ResizeObserver(this.schedule);
    this.observer.observe(host);
    this.observer.observe(surface);
    const flow = this.flow();
    if (flow) this.observer.observe(flow);
    this.modeObserver = new MutationObserver(this.schedule);
    const modeContainer = surface.closest(".markdown-source-view, .markdown-reading-view");
    if (modeContainer) this.modeObserver.observe(modeContainer, { attributes: true, attributeFilter: ["class", "style", "hidden"] });
  }

  add(anchor: HTMLElement, text: string, edit?: () => void): () => void {
    const marker = this.overlay.createEl("button", {
      cls: "learner-margin-marker", text: "注", attr: { type: "button", "aria-expanded": "false", "aria-label": "展开注释" },
    });
    marker.hidden = true;
    const note = { anchor, marker, text, edit };
    marker.addEventListener("click", () => this.toggle(this.selected === note ? null : note));
    this.notes.add(note);
    this.observer.observe(anchor);
    this.schedule();
    return () => {
      if (this.selected === note) this.toggle(null);
      this.notes.delete(note);
      this.observer.unobserve(anchor);
      marker.remove();
      if (this.notes.size) {
        this.schedule();
      } else {
        this.win.cancelAnimationFrame(this.frame);
        this.observer.disconnect();
        this.modeObserver.disconnect();
        this.events.abort();
        this.overlay.remove();
        margins.delete(this.surface);
      }
    };
  }

  private flow(): HTMLElement | null {
    return this.surface.querySelector<HTMLElement>(".cm-content, .markdown-preview-sizer");
  }

  private toggle(note: Note | null): void {
    this.selected?.marker.setAttribute("aria-expanded", "false");
    this.selected?.marker.setAttribute("aria-label", "展开注释");
    this.selected = note;
    this.popover.empty();
    this.popover.hidden = !note;
    if (note) {
      note.marker.setAttribute("aria-expanded", "true");
      note.marker.setAttribute("aria-label", "收起注释");
      this.popover.createEl("p", { text: note.text });
      if (note.edit) this.popover.createEl("button", { text: "编辑", attr: { type: "button" } })
        .addEventListener("click", () => { this.toggle(null); note.edit?.(); });
    }
    this.schedule();
  }

  schedule = (): void => {
    if (this.frame) return;
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = 0;
      this.layout();
    });
  };

  private layout(): void {
    const frame = this.host.getBoundingClientRect();
    const flow = this.flow();
    const viewport = this.surface.querySelector(".cm-scroller")?.getBoundingClientRect() ?? this.surface.getBoundingClientRect();
    const padding = flow ? Number.parseFloat(this.win.getComputedStyle(flow).paddingLeft) || 0 : 0;
    const marginEnd = (flow?.getBoundingClientRect().left ?? viewport.left) - frame.left + padding;
    const markerLeft = Math.max(viewport.left - frame.left + 3, marginEnd - 34);
    const minTop = Math.max(4, viewport.top - frame.top);
    const maxTop = Math.min(frame.height, viewport.bottom - frame.top) - 24;
    const notes = [...this.notes].map((note) => ({ note, bounds: note.anchor.getBoundingClientRect() }))
      .sort((a, b) => a.bounds.top - b.bounds.top || a.bounds.left - b.bounds.left);
    let previous = minTop - 25;

    for (const { note, bounds } of notes) {
      const y = bounds.top - frame.top;
      const top = Math.max(y, previous + 25);
      note.marker.hidden = !note.anchor.isConnected || !bounds.height || y < minTop - 8 || top > maxTop;
      if (note.marker.hidden) continue;
      note.marker.style.left = markerLeft + "px";
      note.marker.style.top = top + "px";
      previous = top;
    }
    const note = this.selected;
    if (!note || note.marker.hidden) {
      this.popover.hidden = true;
      return;
    }
    const wideMargin = markerLeft >= 174;
    const left = wideMargin ? Math.max(6, markerLeft - 276) : markerLeft + 30;
    const width = wideMargin ? markerLeft - left - 6 : Math.min(272, frame.width - left - 8);
    this.popover.hidden = false;
    this.popover.style.left = left + "px";
    this.popover.style.width = Math.max(0, width) + "px";
    const wanted = Number.parseFloat(note.marker.style.top);
    this.popover.style.top = Math.max(minTop, Math.min(wanted, viewport.bottom - frame.top - this.popover.offsetHeight - 5)) + "px";
  }
}
