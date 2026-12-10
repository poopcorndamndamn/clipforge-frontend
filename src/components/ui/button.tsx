import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-[background,border-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] disabled:pointer-events-none disabled:opacity-45 active:scale-[0.97] [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // White pill, ink text: the one obvious next step. Red stays a signal, never a button colour.
        primary: "bg-foreground text-background font-semibold hover:bg-foreground/85",
        accent: "bg-accent text-on-accent font-semibold hover:bg-accent-strong",
        secondary: "border border-border bg-surface-2 text-foreground hover:border-border-strong hover:bg-surface-3",
        outline: "border border-border-strong bg-transparent text-foreground hover:border-foreground/60 hover:bg-surface-2",
        ghost: "text-muted hover:bg-surface-2 hover:text-foreground",
        danger: "border border-danger/30 bg-danger/10 text-danger hover:bg-danger/20",
        link: "h-auto rounded-none p-0 text-accent-strong underline-offset-4 hover:underline",
      },
      size: { sm: "h-8 px-3.5 text-[13px]", md: "h-9 px-4", lg: "h-12 px-6 text-[15px]", icon: "size-9", "icon-sm": "size-8" },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
});
Button.displayName = "Button";
export { buttonVariants };
