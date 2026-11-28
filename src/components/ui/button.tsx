import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

// Press feedback is a 0.97 scale on :active (160ms strong ease-out). Colour changes use plain `ease`.
// Only the properties that actually change are transitioned; never `transition: all`.
const buttonVariants = cva(
  [
    "relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium",
    "transition-[background-color,border-color,color,box-shadow,transform] duration-160 ease-[var(--ease-out)]",
    "active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        // Electric blue with white type (5.2:1): the one saturated surface on the page.
        primary:
          "bg-electric font-semibold text-white shadow-[0_1px_0_0_rgb(255_255_255/0.25)_inset,0_10px_30px_-12px_rgb(46_91_255/0.8)] hover:bg-[#2450f0]",
        secondary: "border border-border bg-surface-2 text-foreground hover:border-border-strong hover:bg-surface-3",
        outline: "border border-border-strong bg-transparent text-foreground hover:border-foreground/40 hover:bg-surface-2",
        ghost: "text-muted hover:bg-surface-2 hover:text-foreground",
        danger: "border border-danger/30 bg-danger/10 text-danger hover:border-danger/50 hover:bg-danger/20",
        link: "h-auto rounded-none p-0 text-accent underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        sm: "h-8 px-3 text-[13px]",
        md: "h-9 px-4",
        lg: "h-11 rounded-xl px-5 text-[15px]",
        xl: "h-13 rounded-xl px-6 text-[15px]",
        icon: "size-9",
        "icon-sm": "size-8",
      },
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
          {loading && <Loader2 className="animate-spin [animation-duration:600ms]" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
});
Button.displayName = "Button";
export { buttonVariants };
