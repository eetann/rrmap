import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { type Ref, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import {
  createBodyExtensions,
  createMarkdownManager,
  parseBody,
  serializeBody,
} from "../lib/markdown";

export type BodyEditorHandle = {
  focus: () => void;
};

const PROSE_CLASS =
  "prose prose-sm max-w-none min-h-[170px] text-[13.5px] font-mono leading-relaxed text-foreground outline-none prose-headings:text-foreground prose-strong:font-bold prose-strong:text-foreground prose-code:text-foreground prose-code:before:content-none prose-code:after:content-none [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:font-normal [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none prose-pre:border prose-pre:border-border prose-pre:bg-muted prose-pre:text-foreground [&>:first-child]:mt-0 [&>:last-child]:mb-0 dark:prose-invert";

// 本文をMarkdownのまま見せつつその場で編集できるエディタ。
// 表示と編集で見た目が切り替わらないので、読んでいた箇所を見失わずに書き足せる。
// 対象（タスク・マイルストーン）が変わったら key を変えて作り直す前提
export function BodyEditor({
  value,
  placeholder,
  onChange,
  ref,
}: {
  value: string;
  placeholder: string;
  // debounce=false は確定（フォーカスが外れたとき）
  onChange: (value: string, debounce: boolean) => void;
  ref?: Ref<BodyEditorHandle>;
}) {
  const extensions = useMemo(() => createBodyExtensions(), []);
  const manager = useMemo(() => createMarkdownManager(extensions), [extensions]);
  // エディタの中身をMarkdownにしたもの。propsのvalueと比べて、外から変わったかを判定する
  const currentRef = useRef(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const editor = useEditor({
    extensions: [...extensions, Placeholder.configure({ placeholder })],
    content: parseBody(manager, value),
    editorProps: { attributes: { class: PROSE_CLASS } },
    // 開いただけでは書き出さない。tiptapを通すと表の桁揃えなど細かな正規化が入るので、
    // 実際に編集したときだけ保存してファイルに余計な差分を出さない
    onUpdate: ({ editor }) => {
      const markdown = serializeBody(manager, editor.getJSON());
      if (markdown === currentRef.current) {
        return;
      }
      currentRef.current = markdown;
      onChangeRef.current(markdown, true);
    },
    onBlur: () => {
      onChangeRef.current(currentRef.current, false);
    },
  });

  // 自動保存後のSSE再取得やCLIからの編集でpropsが更新されたとき。
  // 編集中に上書きするとカーソル位置や変換中の文字が飛ぶので、フォーカス中は同期しない
  useEffect(() => {
    if (!editor || editor.isFocused || value === currentRef.current) {
      return;
    }
    currentRef.current = value;
    editor.commands.setContent(parseBody(manager, value), { emitUpdate: false });
  }, [editor, manager, value]);

  useImperativeHandle(ref, () => ({
    focus: () => editor?.commands.focus("start"),
  }));

  return <EditorContent editor={editor} className="min-h-0 w-full flex-1 cursor-text" />;
}
