import { useEffect, useState } from "react";

// Files handed from one screen to the next (home drop box or reader -> a tool). Memory only.
let pending: File[] = [];
export const giveFiles = (files: File[]) => void (pending = files);

/**
 * Receive handed-over files. They are only READ while the screen is built (React may build it twice),
 * and cleared once it is actually on screen, so nothing is lost and nothing lingers.
 */
export function useHandedFiles<T>(pick: (files: File[]) => T): T {
  const [value] = useState(() => pick(pending));
  useEffect(() => { pending = []; }, []);
  return value;
}
