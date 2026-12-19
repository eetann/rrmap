import { useRef } from "react";
import { cn } from "@/lib/utils";

export interface StepperOption<T extends string> {
  value: T;
  label: string;
}

/**
 * ステータスを、進む順に並べた点と線で選ばせる。今の位置より左は塗り、右は抜きで描く。
 * 流れから外れる値（中止など）は extra として右に離して置く。
 * 矢印キーで動かせるよう、radiogroupとして振る舞わせる。
 */
export function StatusStepper<T extends string>({
  value,
  steps,
  extra,
  onChange,
}: {
  value: T;
  steps: StepperOption<T>[];
  extra?: StepperOption<T>;
  onChange: (value: T) => void;
}) {
  const all = extra ? [...steps, extra] : steps;
  const currentIndex = steps.findIndex((s) => s.value === value);
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next = index;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      next = (index + 1) % all.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      next = (index - 1 + all.length) % all.length;
    } else {
      return;
    }
    e.preventDefault();
    const option = all[next];
    if (option) {
      onChange(option.value);
      buttonsRef.current[next]?.focus();
    }
  };

  // 選ばれている項目だけをTabで止まる場所にする（radiogroupの作法）
  const tabIndexOf = (optionValue: T) =>
    optionValue === value || (!all.some((o) => o.value === value) && optionValue === all[0]?.value)
      ? 0
      : -1;

  return (
    <div role="radiogroup" aria-label="ステータス" className="flex max-w-[560px] items-start">
      {steps.map((step, i) => {
        const selected = step.value === value;
        const reached = currentIndex >= 0 && i <= currentIndex;
        return (
          <div key={step.value} className={cn("flex items-start", i > 0 && "flex-1")}>
            {i > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  "mt-2 h-1 flex-1",
                  currentIndex >= 0 && i <= currentIndex ? "bg-foreground" : "bg-border",
                )}
              />
            )}
            <button
              ref={(el) => {
                buttonsRef.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={tabIndexOf(step.value)}
              onClick={() => onChange(step.value)}
              onKeyDown={(e) => handleKeyDown(e, i)}
              className={cn(
                "group flex min-h-11 min-w-[60px] flex-col items-center gap-1.5 rounded-md text-[12.5px]",
                selected ? "font-bold text-foreground" : "text-[#4a515b] hover:text-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "box-border rounded-full",
                  selected
                    ? "h-5 w-5 border-[5px] border-foreground bg-card"
                    : reached
                      ? "mt-[3px] h-3.5 w-3.5 bg-foreground"
                      : "mt-[3px] h-3.5 w-3.5 border-2 border-[#aeb4bc] bg-card group-hover:border-foreground",
                )}
              />
              {step.label}
            </button>
          </div>
        );
      })}
      {extra && (
        <button
          ref={(el) => {
            buttonsRef.current[steps.length] = el;
          }}
          type="button"
          role="radio"
          aria-checked={extra.value === value}
          tabIndex={tabIndexOf(extra.value)}
          onClick={() => onChange(extra.value)}
          onKeyDown={(e) => handleKeyDown(e, steps.length)}
          className={cn(
            "ml-[18px] min-h-9 flex-none rounded-md border px-3 text-[12.5px]",
            extra.value === value
              ? "border-foreground bg-foreground font-bold text-card"
              : "border-input bg-card text-[#4a515b] hover:border-foreground hover:text-foreground",
          )}
        >
          {extra.label}
        </button>
      )}
    </div>
  );
}
