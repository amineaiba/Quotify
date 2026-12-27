/** Ignores case and accents, so "faience" finds "Faïence". */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function matches(query: string, ...texts: (string | null)[]) {
  const wanted = fold(query.trim());
  return texts.some((text) => fold(text ?? "").includes(wanted));
}
