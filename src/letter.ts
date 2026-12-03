import { CONFIG } from "./config";
import { ENVELOPES, FONTS, PAPERS, SEALS, envelope, paperSheet, pick, seal, type EnvelopeId, type FontId, type PaperId, type SealId } from "./envelope";
import { choices, h, modal, toast } from "./ui";

export function composeLetter(onDone: (data: Record<string, string>) => Promise<boolean>) {
  const data = { from: "", text: "", paper: "garis", font: "tangan", envelope: "krem", seal: "hati" };
  const { body, close } = modal("Tulis surat", "letter-modal");

  const text = h("textarea", { class: "paper-text", maxlength: 1500, placeholder: `Hai ${CONFIG.name}, selamat ulang tahun…`, "aria-label": "Isi surat" });
  const from = h("input", { class: "paper-from", maxlength: 30, placeholder: "Nama kamu", "aria-label": "Nama pengirim" });
  const sheet = h("div", {}, text, from);
  const paint = () => (sheet.className = `paper editing paper-${data.paper} font-${data.font}`);
  paint();

  const write = () => {
    body.replaceChildren(
      h("h2", {}, "Tulis suratmu"),
      choices("Desain kertas", Object.entries(PAPERS).map(([id, title]) => ({ id: id as PaperId, title, content: h("span", { class: `swatch-paper paper-${id}` }) })), pick(PAPERS, data.paper), (id) => { data.paper = id; paint(); }),
      choices("Jenis huruf", Object.entries(FONTS).map(([id, title]) => ({ id: id as FontId, title, content: title })), pick(FONTS, data.font), (id) => { data.font = id; paint(); }, "chips"),
      sheet,
      h("div", { class: "actions" }, h("button", { class: "btn dark", type: "button", onclick: () => {
        data.text = text.value.trim();
        data.from = from.value.trim();
        if (!data.text) return (toast("Suratnya masih kosong"), text.focus());
        wrap();
      } }, "Pilih amplop →")),
    );
    text.focus();
  };

  const wrap = () => {
    const stage = h("div", { class: "env-preview" });
    const redraw = () => stage.replaceChildren(envelope(data));
    redraw();
    const send = h("button", { class: "btn dark", type: "button" }, "Masukkan & tempel ✉");
    send.addEventListener("click", async () => {
      send.disabled = true;
      // animasi: kertas masuk, tutup amplop menutup, segel dicap
      const env = envelope(data, paperSheet(data));
      env.classList.add("sealing");
      stage.replaceChildren(env);
      const [ok] = await Promise.all([onDone({ ...data }), new Promise((r) => setTimeout(r, 1900))]);
      if (ok) close();
      else { send.disabled = false; redraw(); }
    });
    body.replaceChildren(
      h("h2", {}, "Pilih amplop & segel"),
      stage,
      choices("Warna amplop", Object.entries(ENVELOPES).map(([id, [color, title]]) => ({ id: id as EnvelopeId, title, style: `background:${color}` })), pick(ENVELOPES, data.envelope), (id) => { data.envelope = id; redraw(); }, "dots"),
      choices("Segel", Object.entries(SEALS).map(([id, [, title]]) => ({ id: id as SealId, title, content: seal(id) })), pick(SEALS, data.seal), (id) => { data.seal = id; redraw(); }, "seals"),
      h("div", { class: "actions" }, h("button", { class: "btn", type: "button", onclick: write }, "← Ubah surat"), send),
    );
  };

  write();
}

export function openLetter(data: Record<string, string>) {
  const { body, dialog } = modal(`Surat dari ${data.from || "seseorang"}`, "open-modal");
  const env = envelope(data, paperSheet(data));
  const stage = h("div", { class: "env-stage" }, env);
  body.append(stage);
  const reading = paperSheet(data);
  reading.classList.add("reading");
  reading.tabIndex = 0;
  setTimeout(() => env.classList.add("opening"), 250);
  setTimeout(() => {
    if (!dialog.isConnected) return;
    body.replaceChildren(reading);
    reading.focus();
  }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 2100);
}
