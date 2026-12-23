// A delivery's scan is kept as "storage/path.pdf" or "storage/path.pdf#page=3" (the page of its note inside a multi-page PDF).
export const splitScan = (s) => {
  const [path, hash = ""] = String(s || "").split("#");
  return { path, page: Number(hash.match(/^page=(\d+)$/)?.[1]) || "" };
};
export const joinScan = (path, page) => (path ? (Number(page) > 0 ? `${path}#page=${Math.floor(Number(page))}` : path) : "");
