type Attrs = Record<string, string | number | boolean | EventListener | undefined>;

/** Pembuat elemen kecil. Teks selalu masuk sebagai text node (aman dari XSS). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    if (typeof value === "function") el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  el.append(...children.filter((c): c is Node | string => c != null));
  return el;
}

let toastTimer = 0;
export function toast(message: string) {
  const el = document.getElementById("toast")!;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("show"), 3200);
}

export function modal(label: string, className = "") {
  const dialog = h("dialog", { class: `modal ${className}`, "aria-label": label });
  const body = h("div", { class: "modal-body" });
  const close = () => {
    if (dialog.classList.contains("closing")) return;
    dialog.classList.add("closing");
    setTimeout(() => {
      dialog.close();
      dialog.remove();
    }, 180);
  };
  const x = h("button", { class: "close", type: "button", "aria-label": "Tutup", onclick: close }, "✕");
  dialog.append(x, body);
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, body, close };
}

/** Deretan pilihan (radio) bergaya chip/swatch. */
export function choices<T extends string>(
  label: string,
  options: { id: T; title: string; content?: Node | string; style?: string }[],
  initial: T,
  onPick: (id: T) => void,
  className = "",
) {
  const row = h("div", { class: `choices ${className}`, role: "radiogroup", "aria-label": label });
  for (const option of options) {
    const button = h(
      "button",
      { type: "button", role: "radio", title: option.title, "aria-label": option.title, style: option.style, "aria-checked": String(option.id === initial) },
      option.content ?? "",
    );
    button.addEventListener("click", () => {
      row.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", "false"));
      button.setAttribute("aria-checked", "true");
      onPick(option.id);
    });
    row.append(button);
  }
  return row;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gambar tidak bisa dibaca"));
    img.src = src;
  });
}

/** Potong area transparan di tepi; null jika kanvas kosong. */
export function trimCanvas(source: HTMLCanvasElement, pad = 8): HTMLCanvasElement | null {
  const { width, height } = source;
  const data = source.getContext("2d")!.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const out = h("canvas", { width: maxX - minX + 1, height: maxY - minY + 1 });
  out.getContext("2d")!.drawImage(source, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
