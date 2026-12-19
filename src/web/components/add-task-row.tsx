import { type FormEvent, useEffect, useRef, useState } from "react";
import { PlusIcon } from "./icons";

export function AddTaskRow({ onAdd }: { onAdd: (title: string) => Promise<void> }) {
  const [value, setValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const refocusPendingRef = useRef(false);

  // input要素はsubmitting中disabledになるため、DOMの更新(disabled解除)が
  // 反映された後のuseEffectでfocusしないと、フォーカスがbodyに抜けてしまう。
  useEffect(() => {
    if (!submitting && refocusPendingRef.current) {
      refocusPendingRef.current = false;
      inputRef.current?.focus();
    }
  }, [submitting]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const title = value.trim();
    if (title === "" || submitting) {
      return;
    }
    setSubmitting(true);
    try {
      await onAdd(title);
      setValue("");
    } finally {
      refocusPendingRef.current = true;
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-h-11 items-center gap-2.5 rounded-b-lg px-3 text-[#4a515b] focus-within:bg-muted"
    >
      <PlusIcon size={15} className="flex-shrink-0" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="タスクを追加"
        aria-label="タスクを追加"
        disabled={submitting}
        className="min-w-0 flex-1 border-none bg-transparent text-[13px] text-foreground outline-none placeholder:text-[#4a515b] focus-visible:outline-none"
      />
    </form>
  );
}
