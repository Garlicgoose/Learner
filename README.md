# Learner

Learner 是一个 Obsidian 插件。它在笔记左侧显示边注，在练习面板呈现单选、多选、填空、判断、问答和代码题。答案和解析按需展开，日常作答、收藏和自评保存在库内的 Markdown 文件里。

## 安装

1. 从 Releases 下载 `learner-0.2.0.zip`，将其中的 `learner` 文件夹放进 Obsidian 库的 `.obsidian/plugins/`。
2. 在 Obsidian「设置 → 第三方插件」启用 Learner。命令面板里搜索 **Learner** 即可打开练习面板。
3. 如需试用内容，将 `learner-0.2.0-examples.zip` 中的几个目录复制到库根目录，选择跳过同名文件。打开 `Codex规则/Learner 使用指南.md` 开始。

样例包含英语、Excel、Python 的 10 篇笔记与 11 道题，其中有两道 Python 代码题。分组题库使用 Obsidian 核心插件 Bases，模板可配合 Templater。

## 从源码构建

使用 Node.js 24 执行 `npm ci`、`npm test` 和 `npm run build`。可安装文件在 `dist/`，样例在 `vault/`。
