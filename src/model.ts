export const BANK = "题库";
export const RECORDS = "学习记录/练习";
export const START = "Codex规则/Learner 使用指南";

export const TYPES = ["选择", "填空", "判断", "问答", "代码"] as const;
export type QuestionType = (typeof TYPES)[number];
export const RESULTS = ["正确", "不稳", "错误", "未自评"] as const;
export type Result = (typeof RESULTS)[number];

export interface Question {
  id: string;
  path: string;
  title: string;
  type: QuestionType;
  subject: string;
  minutes: number;
  knowledge: string[];
  source: string;
  prompt: string;
  options: string[];
  multiple: boolean;
  answer: string;
  explanation: string;
  rubric: string;
}

export type Activity = {
  question: string;
  time: number;
} & ({ kind: "attempt"; result: Result } | { kind: "favorite"; saved: boolean });

export interface ReviewState {
  saved: boolean;
  last?: Extract<Activity, { kind: "attempt" }>;
  due?: number;
}

export function inFolder(path: string, folder: string): boolean {
  return path.startsWith(folder + "/");
}

function sections(markdown: string): Map<string, string> {
  const lines = markdown.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/, "").split(/\r?\n/);
  const result = new Map<string, string>();
  let heading = "";
  let body: string[] = [];
  let fence = "";
  for (const line of lines) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = "";
    } else if (marker) {
      fence = marker[1];
    } else {
      const section = /^##\s+(题干|选项|参考答案|解析|评分要点)\s*#*\s*$/.exec(line);
      if (section) {
        if (heading) result.set(heading, body.join("\n").trim());
        heading = section[1];
        body = [];
        continue;
      }
    }
    body.push(line);
  }
  if (heading) result.set(heading, body.join("\n").trim());
  return result;
}

export function parseQuestion(
  path: string, title: string, fields: Record<string, unknown>, markdown: string,
): Question | null {
  const type = TYPES.find((item) => item === fields.type);
  if (!type) return null;
  const body = sections(markdown);
  const prompt = body.get("题干");
  const answer = body.get("参考答案");
  if (!prompt || !answer) return null;

  const options = (body.get("选项") ?? "").split("\n")
    .map((line) => /^\s*[-*]\s+(.+)$/.exec(line)?.[1])
    .filter((line): line is string => Boolean(line));
  if (type === "选择" && options.length < 2) return null;

  const minutes = Number(fields.minutes);
  const knowledge = Array.isArray(fields.knowledge) ? fields.knowledge : [fields.knowledge];
  return {
    id: typeof fields.id === "string" && fields.id.trim() ? fields.id.trim() : path,
    path,
    title,
    type,
    subject: typeof fields.subject === "string" ? fields.subject : "",
    minutes: [5, 15, 30].includes(minutes) ? minutes : type === "代码" ? 30 : type === "问答" ? 15 : 5,
    knowledge: knowledge.filter((link): link is string => typeof link === "string" && /^\[\[.+\]\]$/.test(link)),
    source: typeof fields.source === "string" ? fields.source : "",
    prompt,
    options,
    multiple: type === "选择" && fields.multiple === true,
    answer,
    explanation: body.get("解析") ?? "",
    rubric: body.get("评分要点") ?? "",
  };
}

export function readActivities(
  questions: readonly Question[], activities: readonly Activity[],
): Map<string, ReviewState> {
  const states = new Map<string, ReviewState>();
  const aliases = new Map(questions.map((question) => [question.path, question.id]));
  const day = 86_400_000;
  for (const event of [...activities].sort((a, b) => a.time - b.time)) {
    const id = aliases.get(event.question) ?? event.question;
    const state = states.get(id) ?? { saved: false };
    if (event.kind === "favorite") {
      state.saved = event.saved;
    } else {
      state.last = event;
      const days = { 正确: 7, 不稳: 1, 错误: 0, 未自评: 3 }[event.result];
      state.due = event.time + days * day;
    }
    states.set(id, state);
  }
  return states;
}

export function reviewQueue(
  questions: readonly Question[], states: ReadonlyMap<string, ReviewState>, minutes: number, now: number,
): Question[] {
  return questions.filter((question) => {
    const state = states.get(question.id);
    return question.minutes <= minutes && (state?.saved || state?.due === undefined || state.due <= now);
  }).sort((left, right) => {
    const a = states.get(left.id);
    const b = states.get(right.id);
    return Number(Boolean(b?.saved)) - Number(Boolean(a?.saved))
      || (a?.due ?? now) - (b?.due ?? now)
      || right.minutes - left.minutes
      || left.title.localeCompare(right.title, "zh-CN");
  });
}

export function markdownFence(text: string): string {
  const size = Math.max(2, ...Array.from(text.matchAll(/`+/g), ([run]) => run.length)) + 1;
  return "`".repeat(size);
}
