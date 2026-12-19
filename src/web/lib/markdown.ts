import {
  type AnyExtension,
  Extension,
  type JSONContent,
  renderNestedMarkdownContent,
} from "@tiptap/core";
import { HardBreak } from "@tiptap/extension-hard-break";
import { ListItem, TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

// 本文はファイルに保存されるMarkdownが正なので、Markdownで表せない装飾（下線など）は使わせない
export function createBodyExtensions(): AnyExtension[] {
  return [
    StarterKit.configure({
      underline: false,
      listItem: false,
      hardBreak: false,
      link: { openOnClick: false },
    }),
    // 改行1つで<br>にする（createMarkdownManagerのbreaks）のは、これまでの表示（remark-breaks）と
    // 見た目を揃えるため。書き出しも既定の行末スペース2つではなく改行だけにして、余計な空白を残さない
    HardBreak.extend({ renderMarkdown: () => "\n" }),
    TextareaLikeEnter,
    // 既定の描画だとリスト項目内の2行目以降のインデントが消える。Markdownとしては同じ意味になるが、
    // 手で書いた本文に差分が出てしまうので、続きの行も項目の位置に揃える
    ListItem.extend({
      renderMarkdown: (node, h, ctx) =>
        renderNestedMarkdownContent(
          node,
          h,
          ctx?.parentType === "orderedList" ? orderedPrefix : "- ",
          ctx,
          {
            alignNestedToPrefix: ctx?.parentType === "orderedList",
            indentMainContent: true,
          },
        ),
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit,
  ];
}

const orderedPrefix = (ctx: { index?: number; meta?: { parentAttrs?: { start?: number } } }) =>
  `${(ctx.meta?.parentAttrs?.start ?? 1) + (ctx.index ?? 0)}. `;

// tiptap既定のエスケープは `_` `[` `&` などを常にエスケープするため、
// `NPM_TOKEN` が `NPM\_TOKEN`、`[[TASK-0001]]` が `\[\[TASK-0001\]\]` になってしまう。
// 再度パースしたときに記法として解釈されるものだけをエスケープする
export function escapeMarkdownText(text: string): string {
  return (
    text
      // 文字参照として読まれる並びの & だけ
      .replace(/&(?=#\d{1,7};|#[xX][0-9a-fA-F]{1,6};|(?:lt|gt|quot|amp);)/g, "&amp;")
      // HTMLタグとして読まれる並びの < だけ
      .replace(/<(?=[a-zA-Z/!?])/g, "&lt;")
      // 後ろが記号のバックスラッシュはエスケープとして読まれる
      .replace(/\\(?=[!-/:-@[-`{-~])/g, "\\\\")
      .replace(/[`*~]/g, "\\$&")
      // 単語の途中の _ は強調にならない
      .replace(/_/g, (m, offset: number, s: string) =>
        /[\p{L}\p{N}]/u.test(s[offset - 1] ?? "") && /[\p{L}\p{N}]/u.test(s[offset + 1] ?? "")
          ? m
          : "\\_",
      )
      // `[foo](bar)` の形にならなければリンクとして読まれない
      .replace(/\](?=\()/g, "\\]")
  );
}

export function createMarkdownManager(extensions: AnyExtension[]): MarkdownManager {
  const manager = new MarkdownManager({
    extensions,
    markedOptions: { gfm: true, breaks: true },
  });
  // 非公開メソッドの差し替え。tiptapのバージョンを上げたらmarkdown.test.tsの往復テストで確認する
  const target = manager as unknown as {
    codeTypes: Set<string>;
    encodeTextForMarkdown: (text: string, node: JSONContent, parentNode?: JSONContent) => string;
  };
  target.encodeTextForMarkdown = (text, node, parentNode) => {
    const isInsideCode =
      (parentNode?.type != null && target.codeTypes.has(parentNode.type)) ||
      (node.marks ?? []).some((m) => target.codeTypes.has(m.type));
    return isInsideCode ? text : escapeMarkdownText(text);
  };
  return manager;
}

// ファイル側の本文は前後の改行を落として持っている（task.tsのparse参照）ので揃える
export function serializeBody(manager: MarkdownManager, doc: JSONContent): string {
  return manager.serialize(doc).replace(/^\n+/, "").replace(/\n+$/, "");
}

// 本文は改行1つを<br>として読み込む（remark-breaksと同じ）ので、Enterもテキストエリアで書いていたときと
// 同じ感覚にする。段落内のEnterは改行1つ、空の行でもう一度Enterを押すと空行（段落の区切り）になる。
// リスト項目内では通常どおり項目を分けるが、隣の<br>は消す。残すと新しい項目の頭に空行が見えてしまう
const TextareaLikeEnter = Extension.create({
  name: "textareaLikeEnter",
  // リスト項目の分割などのEnterより先に処理する
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        if (!selection.empty || selection.$from.parent.type.name !== "paragraph") {
          return false;
        }
        const { $from } = selection;
        const before = $from.nodeBefore?.type.name === "hardBreak";
        const after = $from.nodeAfter?.type.name === "hardBreak";
        const inListItem = ["listItem", "taskItem"].includes($from.node(-1).type.name);

        if (!inListItem) {
          if (!before) {
            // 空の段落は通常どおり（次の段落を作る）
            return $from.parent.content.size === 0 ? false : editor.commands.setHardBreak();
          }
          // 空の行でのEnter。行の<br>を段落の区切りに置き換える
          return editor
            .chain()
            .deleteRange({ from: $from.pos - 1, to: $from.pos })
            .splitBlock()
            .run();
        }

        if (!before && !after) {
          return false;
        }
        editor.commands.deleteRange({
          from: before ? $from.pos - 1 : $from.pos,
          to: after ? $from.pos + 1 : $from.pos,
        });
        // <br>は消えたので、ここでの再入では何もせず通常のEnter（項目の分割）に進む
        return editor.commands.keyboardShortcut("Enter");
      },
    };
  },
});

// 空の本文をそのままパースすると段落が1つもない文書になり、プレースホルダーが出ない
export function parseBody(manager: MarkdownManager, markdown: string): JSONContent {
  const doc = manager.parse(markdown);
  return doc.content?.length ? doc : { type: "doc", content: [{ type: "paragraph" }] };
}
