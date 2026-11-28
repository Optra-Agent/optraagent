"use client";

import { Check } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export function WizardStepper({
  steps,
  currentStep,
}: {
  steps: readonly string[];
  currentStep: number;
}) {
  const progressPct = ((currentStep + 1) / steps.length) * 100;

  return (
    <div className="border-y border-[var(--line-soft)] py-3.5">
      {/* Compact mobile stepper */}
      <div className="space-y-2 sm:hidden">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--text)]">
            Step {currentStep + 1} of {steps.length}:{" "}
            <span className="text-[var(--azure-hover)]">{steps[currentStep]}</span>
          </span>
          <span className="mono text-[11px] text-[var(--dim)]">
            {Math.round(progressPct)}%
          </span>
        </div>
        <Progress value={progressPct} className="h-1.5 bg-[var(--raised)]" />
      </div>

      {/* Spacious desktop horizontal stepper — never truncates labels */}
      <ol
        aria-label="Wizard steps"
        className="hidden items-start justify-between gap-1 sm:flex"
      >
        {steps.map((label, idx) => {
          const done = idx < currentStep;
          const active = idx === currentStep;
          return (
            <li
              key={label}
              aria-current={active ? "step" : undefined}
              className="flex flex-1 items-center"
            >
              <div className="flex flex-col items-center gap-1.5 text-center">
                <span
                  className={cn(
                    "mono flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold transition-all duration-200",
                    done &&
                      "border-[var(--azure)] bg-[var(--azure)] text-[var(--azure-ink)]",
                    active &&
                      "border-[var(--azure)] bg-[var(--azure-wash)] text-[var(--azure-hover)] ring-4 ring-[rgb(255_90_31/0.14)]",
                    !done &&
                      !active &&
                      "border-[var(--line)] bg-[var(--bg)] text-[var(--dim)]",
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : idx + 1}
                </span>
                <span
                  className={cn(
                    "whitespace-nowrap text-xs transition-colors",
                    active && "font-semibold text-[var(--text)]",
                    done && "text-[var(--muted)]",
                    !done && !active && "text-[var(--dim)]",
                  )}
                >
                  {label}
                </span>
              </div>
              {idx < steps.length - 1 ? (
                <div
                  aria-hidden="true"
                  className={cn(
                    "mx-2 mt-3.5 h-[2px] flex-1 self-start rounded-full transition-colors duration-200",
                    done ? "bg-[var(--azure-line)]" : "bg-[var(--line)]",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
