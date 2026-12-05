// Elemen #loader ada di index.html supaya tampil sebelum JavaScript termuat
const el = () => document.getElementById("loader")!;

export function showLoader(message = "Menyiapkan kanvas…") {
  el().querySelector("p")!.textContent = message;
  el().classList.remove("done");
}

export const hideLoader = () => el().classList.add("done");

/** Tunggu gambar di dalam elemen siap tampil; jaringan lambat tidak ditunggu selamanya. */
export function imagesReady(root: Element, timeout = 12000) {
  const all = Promise.allSettled([...root.querySelectorAll("img")].map((img) => img.decode()));
  return Promise.race([all, new Promise((done) => setTimeout(done, timeout))]);
}

/** Tampilkan loader saat pindah ke halaman lain di situs ini. */
export function watchNavigation() {
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin || link.pathname.includes(".")) return;
    showLoader("Membuka halaman…");
  });
  // tombol "kembali" bisa memulihkan halaman dengan loader masih terbuka
  addEventListener("pageshow", (e) => {
    if (e.persisted) hideLoader();
  });
}
