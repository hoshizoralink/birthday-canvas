import { h } from "./ui";

// Ikon garis orisinal (viewBox 24x24)
const PATHS = {
  home: "M4 11l8-7 8 7M6 10v10h12V10M10 20v-5h4v5",
  letter: "M3 6h18v12H3zM3 7l9 7 9-7",
  draw: "M4 20l1-5L15 5l4 4L9 19zM13 7l4 4",
  sticker: "M5 4h14v10l-6 6H5zM13 20v-6h6M9 10h.01M14 10h.01",
  share: "M12 15V4M8 8l4-4 4 4M6 12H5v8h14v-8h-1",
  tidy: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  plus: "M12 5v14M5 12h14",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 15-5 16 0",
  out: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  copy: "M8 8h11v12H8zM5 16V4h11",
  chat: "M4 5h16v11H10l-5 4v-4H4z",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  edit: "M4 20l1-5L15 5l4 4L9 19zM13 7l4 4",
  camera:
    "M4 8h4l2-3h4l2 3h4v11H4zM12 16.500a3.200 3.200 0 100-6.400 3.200 3.200 0 000 6.400z",
  photo: "M4 5h16v14H4zM4 17l5-5 4 4 3-3 4 4M15.500 9h.01",
  // add-four dari SVG Repo, diskalakan dari viewBox 48 ke 24
  screenshot:
    "M8 3H4a1 1 0 00-1 1v4M8 21H4a1 1 0 01-1-1v-4M16 21h4a1 1 0 001-1v-4M16 3h4a1 1 0 011 1v4M16 12H8M12 16V8",
  close: "M6 6l12 12M18 6L6 18",
  info: "M12 11v6M12 7h.01",
  back: "M10 6l-6 6 6 6M4 12h16",
  google: "M20 12h-8M20 12a8 8 0 11-2.500-5.800",
} as const;

export function icon(name: keyof typeof PATHS) {
  const el = h("span", { class: "ico", "aria-hidden": "true" });
  el.innerHTML = `<svg viewBox="0 0 24 24"><path d="${PATHS[name]}"/></svg>`;
  return el;
}

const STYLE_ART = {
  polaroid: '<path d="M5 3h14v18H5zM7 5h10v11H7z"/>',
  strip: '<path d="M7 2h10v20H7zM9 4h6v4H9zM9 10h6v4H9zM9 16h6v4H9z"/>',
  plain:
    '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M5 18l5-6 4 4 2-2 3 4M15 9h.01"/>',
  cutout:
    '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-9 15-9 16 0"/><path d="M3 7V3h4M17 3h4v4"/>',
  stack: '<path d="M8 2l10 2-1 7M2 10l10-1 1 11-10 1zM15 12l7 1-1 9-8-1"/>',
} as const;

export function styleIcon(name: keyof typeof STYLE_ART) {
  const el = h("span", { class: "ico", "aria-hidden": "true" });
  el.innerHTML = `<svg viewBox="0 0 24 24">${STYLE_ART[name]}</svg>`;
  return el;
}
