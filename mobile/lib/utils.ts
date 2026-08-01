import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Combine class names and resolve conflicting Tailwind utilities (last wins).
 * The shadcn / React Native Reusables `cn` contract — RNR components import this
 * from `@/lib/utils`. This is the single implementation; `src/lib/utils`
 * re-exports it for our own components.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
