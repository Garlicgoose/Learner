export const ANNOTATION_PREFIX = "注：";

export function annotationRanges(markdown: string): { from: number; to: number; text: string }[] {
  const results = [];
  let position = 0;
  let fenced = "";
  let frontmatter = /^---[ \t]*(?:\r?\n|$)/.test(markdown);
  for (const line of markdown.split("\n")) {
    const start = position;
    position += line.length + 1;
    if (frontmatter) {
      if (start && /^(---|\.\.\.)[ \t\r]*$/.test(line)) frontmatter = false;
      continue;
    }
    const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fenced) {
      if (fence && fence[1].startsWith(fenced) && !fence[2].trim()) fenced = "";
      continue;
    }
    if (fence && (fence[1][0] === "~" || !fence[2].includes("`"))) {
      fenced = fence[1];
      continue;
    }
    if (/^( {4}|\t)/.test(line)) continue;

    const runs = [...line.matchAll(/`+/g)];
    for (let i = 0; i < runs.length; i++) {
      const opening = runs[i];
      const from = opening.index;
      const escaped = /(?:^|[^\\])(?:\\\\)*\\$/.test(line.slice(0, from));
      if (escaped) continue;
      const closer = runs.findIndex((run, j) => j > i && run[0].length === opening[0].length);
      if (closer < 0) continue;
      const ending = runs[closer];
      const content = line.slice(from + opening[0].length, ending.index);
      i = closer;
      if (content.startsWith(ANNOTATION_PREFIX)) {
        results.push({
          from: start + from,
          to: start + ending.index + ending[0].length,
          text: content.slice(ANNOTATION_PREFIX.length).trimEnd(),
        });
      }
    }
  }
  return results;
}
