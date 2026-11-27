import { Dialog as DialogPrimitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../lib/utils'

/** Bottom sheet built on Radix Dialog (focus trap, Esc to close, aria wiring). */
export const Sheet = DialogPrimitive.Root
export const SheetTitle = DialogPrimitive.Title
export const SheetDescription = DialogPrimitive.Description

export function SheetContent({ className, children, ...props }: ComponentProps<typeof DialogPrimitive.Content> & { children: ReactNode }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[60] animate-fade-in bg-black/50" />
      <DialogPrimitive.Content
        className={cn(
          'fixed inset-x-0 bottom-0 z-[61] mx-auto w-full max-w-[480px] animate-slide-up rounded-t-3xl border-t border-border bg-card px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-3 shadow-float outline-none',
          // Desktop: a centred dialog over the content area instead of a bottom sheet
          'lg:bottom-auto lg:left-64 lg:top-[12vh] lg:max-h-[80vh] lg:max-w-lg lg:overflow-y-auto lg:rounded-3xl lg:border lg:px-7 lg:pb-7 lg:pt-7',
          className,
        )}
        {...props}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-border lg:hidden" aria-hidden />
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
