import { useState } from "react";

/** The item a list opens by itself. It stays when newer ones arrive above it. */
export function useFirstShown<T extends { id: string }>(items: T[] | undefined) {
  const [kept, setKept] = useState<string>();
  const shown = items?.find((item) => item.id === kept) ?? items?.[0];
  if (shown && shown.id !== kept) setKept(shown.id);
  return shown;
}
