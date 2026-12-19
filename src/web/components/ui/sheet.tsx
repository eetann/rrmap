import { Dialog as SheetPrimitive } from "radix-ui";
import type * as React from "react";
import { cn } from "@/lib/utils";

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetClose({ ...props }: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & { side?: "left" | "right" }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay
        data-slot="sheet-overlay"
        className="fixed inset-0 z-40 bg-(--scrim)"
      />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          // 端に56pxだけ下の画面を残して、どこから出てきたかが分かるようにする
          "fixed inset-y-0 z-50 flex w-[calc(100%-56px)] flex-col bg-card outline-none",
          side === "left"
            ? "left-0 max-w-[520px] shadow-[16px_0_40px_rgb(29_33_41/0.25)] animate-[sheet-in-left_160ms_ease-out]"
            : "right-0 max-w-[640px] shadow-[-16px_0_40px_rgb(29_33_41/0.25)] animate-[sheet-in-right_160ms_ease-out]",
          className,
        )}
        {...props}
      >
        {children}
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return <SheetPrimitive.Title data-slot="sheet-title" className={className} {...props} />;
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description data-slot="sheet-description" className={className} {...props} />
  );
}

export { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle };
