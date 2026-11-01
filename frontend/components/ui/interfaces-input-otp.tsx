"use client"

import * as React from "react"
import { OTPInput, OTPInputContext, REGEXP_ONLY_DIGITS } from "input-otp"
import { cn } from "@/lib/utils"

const InputOTP = React.forwardRef<
  React.ElementRef<typeof OTPInput>,
  React.ComponentPropsWithoutRef<typeof OTPInput>
>(({ className, containerClassName, ...props }, ref) => (
  <OTPInput
    ref={ref}
    containerClassName={cn(
      "flex items-center justify-center gap-2 has-disabled:opacity-50 pointer-events-auto",
      containerClassName
    )}
    className={cn("disabled:cursor-not-allowed", className)}
    {...props}
  />
))
InputOTP.displayName = "InputOTP"

const InputOTPGroup = React.forwardRef<
  React.ElementRef<"div">,
  React.ComponentPropsWithoutRef<"div">
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex items-center gap-2", className)} {...props} />
))
InputOTPGroup.displayName = "InputOTPGroup"

interface InputOTPSlotProps extends React.ComponentPropsWithoutRef<"div"> {
  index: number;
  isError?: boolean;
  isExpired?: boolean;
}

const InputOTPSlot = React.forwardRef<React.ElementRef<"div">, InputOTPSlotProps>(
  ({ index, className, isError, isExpired, ...props }, ref) => {
    const inputContext = React.useContext(OTPInputContext)
    const { char, hasFakeCaret, isActive } = inputContext.slots[index] || {}

    return (
      <div
        ref={ref}
        className={cn(
          "relative flex h-12 w-12 items-center justify-center border text-base font-bold transition-all duration-200 rounded-xl bg-slate-900/50 border-slate-200/10 text-slate-100",
          // Focus state (active)
          isActive && "z-10 border-indigo-500 ring-2 ring-indigo-500/20 scale-[1.04] shadow-[0_0_15px_rgba(99,102,241,0.2)]",
          // Filled state
          char && "border-purple-500/30 text-indigo-400 bg-slate-900/80 shadow-[0_0_10px_rgba(139,92,246,0.05)]",
          // Error state
          isError && "border-red-500 ring-2 ring-red-500/20 text-red-400 shadow-[0_0_12px_rgba(239,68,68,0.15)]",
          // Expired state
          isExpired && "opacity-40 bg-slate-950/40 border-slate-800 text-slate-500 cursor-not-allowed",
          className
        )}
        {...props}
      >
        {char}
        {hasFakeCaret && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-5 w-px animate-caret-blink bg-indigo-400 duration-1000" />
          </div>
        )}
      </div>
    )
  }
)
InputOTPSlot.displayName = "InputOTPSlot"

const InputOTPSeparator = React.forwardRef<
  React.ElementRef<"div">,
  React.ComponentPropsWithoutRef<"div">
>(({ ...props }, ref) => (
  <div ref={ref} role="separator" {...props}>
    <div className="h-1 w-1 rounded-full bg-slate-500" />
  </div>
))
InputOTPSeparator.displayName = "InputOTPSeparator"

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator, REGEXP_ONLY_DIGITS }
