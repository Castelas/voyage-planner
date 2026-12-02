import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The theme names its own radius and shadow steps; without them a className such as
// rounded-none could not override a variant's rounded-pill.
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ["pill", "card"], shadow: ["card"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
