import { BOOKING_STEPS, type BookingStepKey } from "@/lib/booking/selection";

export function BookingSteps({ current }: { current: BookingStepKey }) {
  const currentIndex = BOOKING_STEPS.findIndex((step) => step.key === current);

  return (
    <ol aria-label="خطوات الحجز" className="grid grid-cols-4 gap-2">
      {BOOKING_STEPS.map((step, index) => {
        const isDone = index < currentIndex;
        const isCurrent = index === currentIndex;

        return (
          <li
            key={step.key}
            aria-current={isCurrent ? "step" : undefined}
            className="flex flex-col items-center gap-1 text-center"
          >
            <span
              className={`flex size-8 items-center justify-center rounded-full text-sm font-bold ${
                isDone || isCurrent
                  ? "bg-brand text-brand-contrast"
                  : "border border-line bg-surface-raised text-muted"
              } ${isDone ? "opacity-70" : ""}`}
            >
              {isDone ? "✓" : index + 1}
            </span>
            <span className={`text-xs ${isCurrent ? "font-bold text-ink" : "text-muted"}`}>
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}