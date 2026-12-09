// Qualified labels identify a repository, not every fork with the same basename.
export function matchLabel(name: string, label: string): boolean {
  const n = name.toLowerCase(), l = label.toLowerCase();
  return l.includes("/") ? n === l : n.split("/").at(-1) === l;
}
