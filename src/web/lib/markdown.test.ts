import { expect, test } from "bun:test";
import { resolveExtensions } from "@tiptap/core";
import {
  createBodyExtensions,
  createMarkdownManager,
  escapeMarkdownText,
  parseBody,
  serializeBody,
} from "./markdown";

const manager = createMarkdownManager(resolveExtensions(createBodyExtensions()));
const roundTrip = (markdown: string) => serializeBody(manager, manager.parse(markdown));

// 本文を開いて少し直しただけで、触っていない箇所に差分が出ないこと
test.each([
  ["見出しと段落", "## 方針\n\n本文の1行目\n2行目"],
  ["リスト項目の折り返し", "- 1つ目の項目\n  続きの行\n- 2つ目\n  - 入れ子\n    入れ子の続き"],
  ["番号付きリスト", "1. 最初\n2. 次\n3. 最後"],
  ["タスクリスト", "- [ ] やること\n- [x] やったこと"],
  ["単語中のアンダースコア", "NPM_TOKEN と deployment_branch_policy"],
  ["Wikiリンク風の記法", "[[TASK-0009]]の結果を待つ"],
  ["アンパサンド", "表示&コピー、a < b"],
  ["インライン装飾", "**太字** と *斜体* と `code` と ~~取り消し~~ と [リンク](./TASK-0001.md)"],
  ["コードブロック", "前の段落\n\n```ts\nconst a = 1;\n```"],
  ["引用", "> 引用文"],
  ["表", "| a   | b   |\n| --- | --- |\n| 1   | 2   |"],
])("%s", (_, markdown) => {
  expect(roundTrip(markdown)).toBe(markdown);
});

test("記法として読まれる文字だけエスケープする", () => {
  expect(escapeMarkdownText("a*b")).toBe("a\\*b");
  expect(escapeMarkdownText("_foo_")).toBe("\\_foo\\_");
  expect(escapeMarkdownText("[a](b)")).toBe("[a\\](b)");
  expect(escapeMarkdownText("&amp;")).toBe("&amp;amp;");
  expect(escapeMarkdownText("<div>")).toBe("&lt;div>");
  expect(escapeMarkdownText("C:\\path")).toBe("C:\\path");
});

test("エスケープした文字は元の文字に戻る", () => {
  const text = "_a_ *b* `c` ~d~ [e](f) &amp; <g> \\*";
  const json = manager.parse(escapeMarkdownText(text));
  expect(json.content?.[0]?.content?.[0]?.text).toBe(text);
});

test("空の本文は空の段落1つになり、書き出すと空文字に戻る", () => {
  const doc = parseBody(manager, "");
  expect(doc.content).toEqual([{ type: "paragraph" }]);
  expect(serializeBody(manager, doc)).toBe("");
});
