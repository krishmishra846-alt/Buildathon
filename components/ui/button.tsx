import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-[#101828] text-white hover:bg-[#1D2939] shadow-sm",
        primary: "bg-[#14B8A6] text-white hover:bg-[#0D9488] shadow-sm",
        secondary: "bg-[#F2F4F7] text-[#101828] hover:bg-[#E4E7EC]",
        outline: "border border-[#D0D5DD] bg-white text-[#344054] hover:bg-[#F9FAFB]",
        ghost: "text-[#475467] hover:bg-[#F2F4F7] hover:text-[#101828]",
        danger: "bg-[#EF4444] text-white hover:bg-[#DC2626] shadow-sm",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-11 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
