import { icon } from "./icons";
import { h, modal, toast } from "./ui";

export function shareModal(url: string, text: string) {
  const { body } = modal("Bagikan", "share-modal");
  const input = h("input", { class: "field", readonly: true, value: url, "aria-label": "Link halaman" });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast("Link disalin");
    } catch {
      input.select();
      toast("Salin manual link yang terpilih");
    }
  };
  body.append(
    h("h2", {}, "Bagikan kanvas ini"),
    input,
    h("div", { class: "actions wrap" },
      h("button", { type: "button", class: "btn", onclick: copy }, icon("copy"), "Salin link"),
      h("a", { class: "btn", href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, target: "_blank", rel: "noopener" }, icon("chat"), "WhatsApp"),
      typeof navigator.share === "function"
        ? h("button", { type: "button", class: "btn dark", onclick: () => void navigator.share({ text, url }).catch(() => {}) }, icon("share"), "Lainnya")
        : null,
    ),
  );
}
