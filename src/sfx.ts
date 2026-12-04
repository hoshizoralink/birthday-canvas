// File suara ada di public/sfx. Dipakai Web Audio supaya langsung bunyi, termasuk di HP.
const URL_POP = `${import.meta.env.BASE_URL}sfx/bubble-pop.mp3`;

let context: AudioContext | null = null;
let buffer: AudioBuffer | null = null;
let offset = 0; // awal suara, melewati hening di depan file

const data = fetch(URL_POP).then((r) => {
  if (!r.ok) throw new Error(`${URL_POP}: ${r.status}`);
  return r.arrayBuffer();
});
data.catch((error) => console.error("SFX gagal dimuat", error));

async function load(ctx: AudioContext) {
  const decoded = await ctx.decodeAudioData((await data).slice(0));
  const samples = decoded.getChannelData(0);
  const first = samples.findIndex((v) => Math.abs(v) > 0.02);
  offset = Math.max(0, first / decoded.sampleRate - 0.01);
  return decoded;
}

// Di layar sentuh, browser baru mengizinkan suara setelah jari diangkat sekali.
function unlock() {
  context ??= new AudioContext();
  if (context.state !== "running") void context.resume();
}
for (const type of ["pointerup", "touchend", "keydown"]) addEventListener(type, unlock, true);

/** Dipanggil saat item disentuh. */
export async function playPop() {
  try {
    context ??= new AudioContext();
    if (context.state !== "running") await context.resume();
    buffer ??= await load(context);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(0, offset);
  } catch (error) {
    console.error("SFX gagal diputar", error);
  }
}
