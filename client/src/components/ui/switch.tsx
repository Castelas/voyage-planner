import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";

import { cn } from "@/lib/utils";

function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "hit peer inline-flex h-6 w-10 shrink-0 items-center rounded-pill border border-ink-3 bg-paper-3 px-0.5 transition-[background-color,border-color] duration-(--dur-micro) disabled:cursor-not-allowed disabled:opacity-55 data-[state=checked]:border-signal data-[state=checked]:bg-signal",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4 rounded-pill bg-paper-2 shadow-[0_0_0_1px_var(--color-ink-3)] transition-transform duration-(--dur-micro) ease-out data-[state=checked]:translate-x-4 data-[state=checked]:shadow-none"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
