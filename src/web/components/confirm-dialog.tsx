import { AlertDialog } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * window.confirm の代わりに使う確認ダイアログ。
 * 自作ターミナルの webview などダイアログを出せない環境では confirm が黙って false を返すので、アプリ内で描画する。
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  // 取り消せない操作は赤いボタンにして目立たせる
  destructive?: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-lg border bg-background p-5 shadow-lg">
          <div className="flex flex-col gap-2">
            <AlertDialog.Title className="text-base font-semibold">{title}</AlertDialog.Title>
            {description !== undefined ? (
              <AlertDialog.Description className="text-sm text-muted-foreground">
                {description}
              </AlertDialog.Description>
            ) : (
              // Radix は Description がないと警告を出すので、空でも読み上げ用に置いておく
              <AlertDialog.Description className="sr-only">{title}</AlertDialog.Description>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <AlertDialog.Cancel className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-muted">
              キャンセル
            </AlertDialog.Cancel>
            <AlertDialog.Action
              onClick={onConfirm}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium",
                destructive
                  ? "bg-destructive text-white hover:bg-destructive/90"
                  : "bg-primary text-primary-foreground hover:bg-primary/90",
              )}
            >
              {confirmLabel}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
