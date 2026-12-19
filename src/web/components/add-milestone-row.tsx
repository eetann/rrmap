import { type FormEvent, useEffect, useRef, useState } from "react";
import { PlusIcon } from "./icons";

/**
 * マイルストーンはタスクほど頻繁には作らないので、入力欄は常設せず
 * ボタンを押したときだけ開く。サイドバーの＋からも openRequested 経由で開ける。
 */
export function AddMilestoneRow({
  onAdd,
  openRequested,
  onOpenHandled,
}: {
  onAdd: (title: string) => Promise<void>;
  openRequested: boolean;
  onOpenHandled: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!openRequested) {
      return;
    }
    // 受け取った合図は一度で消す。そうしないとビューを往復しただけで再び開いてしまう
    onOpenHandled();
    setEditing(true);
    // すでに開いているときはここでフォーカスが戻る。
    // 閉じていたときはinputがまだ無いので、下のuseEffectが描画後にフォーカスする
    inputRef.current?.focus();
  }, [openRequested, onOpenHandled]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
    }
  }, [editing]);

  const close = () => {
    setValue("");
    setEditing(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const title = value.trim();
    if (title === "" || submitting) {
      return;
    }
    setSubmitting(true);
    try {
      await onAdd(title);
      // 作成すると詳細パネルが開くので、入力欄は閉じて邪魔にならないようにする
      close();
    } finally {
      setSubmitting(false);
    }
  };

  if (!editing) {
    return (
      <button
        type="button"
        data-add-milestone
        onClick={() => setEditing(true)}
        className="flex min-h-12 w-[240px] flex-none scroll-ml-4 items-center gap-2.5 rounded-lg border border-dashed border-input px-3.5 text-left text-[13px] text-[#4a515b] hover:border-foreground hover:bg-card hover:text-foreground"
      >
        <PlusIcon size={15} className="flex-shrink-0" />
        マイルストーンを追加
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-add-milestone
      className="flex min-h-12 w-[240px] flex-none scroll-ml-4 items-center gap-2.5 rounded-lg border border-foreground bg-card px-3.5"
    >
      <PlusIcon size={15} className="flex-shrink-0 text-[#4a515b]" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            close();
          }
        }}
        // 書きかけを消してしまわないよう、空のまま離れたときだけ閉じる
        onBlur={() => {
          if (value.trim() === "" && !submitting) {
            close();
          }
        }}
        placeholder="マイルストーン名"
        aria-label="マイルストーン名"
        disabled={submitting}
        className="min-w-0 flex-1 border-none bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
      />
    </form>
  );
}
