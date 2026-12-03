import { online, sb } from "./backend";
import { icon } from "./icons";
import { h, modal, toast } from "./ui";

export interface User {
  id: string;
  name: string;
}

const DEMO_KEY = "kado-demo-user";

export async function currentUser(): Promise<User | null> {
  if (!online) {
    try {
      return localStorage.getItem(DEMO_KEY) ? { id: "demo-user", name: "Pengguna Demo" } : null;
    } catch {
      return null;
    }
  }
  const { data } = await (await sb()).auth.getSession();
  const user = data.session?.user;
  return user ? { id: user.id, name: String(user.user_metadata.full_name ?? user.email ?? "Kamu") } : null;
}

async function signInWithGoogle() {
  if (!online) {
    localStorage.setItem(DEMO_KEY, "1");
    location.assign("/dashboard");
    return;
  }
  const { error } = await (await sb()).auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/dashboard` } });
  if (error) toast("Gagal membuka login Google");
}

export async function signOut() {
  if (online) await (await sb()).auth.signOut();
  else localStorage.removeItem(DEMO_KEY);
  location.assign("/");
}

export function authModal(mode: "login" | "signup") {
  const { body } = modal(mode === "login" ? "Masuk" : "Daftar", "auth-modal");
  const button = h("button", { type: "button", class: "btn big", onclick: () => void signInWithGoogle() }, icon("google"), mode === "login" ? "Masuk dengan Google" : "Daftar dengan Google");
  body.append(
    h("h2", {}, mode === "login" ? "Selamat datang lagi" : "Buat kanvas kadomu"),
    h("p", { class: "muted" }, mode === "login" ? "Masuk untuk mengatur halaman ucapanmu." : "Gratis 2 halaman ucapan. Teman yang mengisi tidak perlu akun."),
    button,
    online ? "" : h("p", { class: "muted small" }, "Mode demo: Supabase belum diatur, tombol ini masuk sebagai pengguna contoh."),
    h("button", { type: "button", class: "linkish", onclick: () => { body.closest("dialog")!.remove(); authModal(mode === "login" ? "signup" : "login"); } },
      mode === "login" ? "Belum punya akun? Daftar" : "Sudah punya akun? Masuk"),
  );
}
