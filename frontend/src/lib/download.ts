/** Saves a file the app already holds, such as one fetched with the owner's token. */
export function download(name: string, file: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  // Some browsers read the URL after the click returns.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
