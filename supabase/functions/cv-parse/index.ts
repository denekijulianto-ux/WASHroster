// Roster WASH PMI — baca CV yang diunggah admin dan ubah menjadi data profil anggota.
// Hanya admin (public.is_admin()). Dengan rahasia ANTHROPIC_API_KEY, CV dibaca oleh Claude
// (claude-opus-5-5, structured outputs). Tanpa kunci itu, dipakai pembaca sederhana berbasis judul bagian CV.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";
import mammoth from "npm:mammoth@1.8.0";
import { extractText, getDocumentProxy } from "npm:unpdf@0.12.1";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string) => (Deno.env.get(k) || "").trim();

const ROLES = ["Koordinator WASH", "Suplai Air Bersih", "Sanitasi & Limbah", "Promosi Kebersihan", "Kualitas Air", "Pengendalian Vektor", "Operator Unit Pengolahan Air"];
const LEVELS = ["Relawan (KSR/TSR)", "Staf PMI", "Pengurus PMI", "Team Leader"];
const FIELDS = ["name", "email", "phone", "province", "chapter", "mis", "position", "level", "role", "education", "study", "experience",
  "trainings", "certs", "skills_extra", "languages", "wants", "confident", "activity", "contribution", "field_history"] as const;

const str = (description: string) => ({ type: "string", description });
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [...FIELDS],
  properties: {
    name: str("Nama lengkap beserta gelar seperti tertulis di CV."),
    email: str("Alamat email."),
    phone: str("Nomor telepon/WhatsApp."),
    province: str("Provinsi domisili atau asal PMI (nama provinsi Indonesia)."),
    chapter: str("Asal markas PMI, mis. 'PMI Kota Semarang', 'Markas Pusat PMI', 'IFRC'."),
    mis: str("Nomor anggota MIS/SIAMO PMI bila ada."),
    position: str("Status/jabatan di PMI apa adanya, mis. 'Relawan KSR', 'Staf Bidang PB', 'Pengurus'."),
    level: { type: "string", enum: [...LEVELS, ""], description: "Kategori keanggotaan PMI yang paling sesuai; kosong bila tidak jelas." },
    role: { type: "string", enum: [...ROLES, ""], description: "Bidang WASH yang paling sesuai dengan pengalaman; kosong bila tidak jelas." },
    education: str("Jenjang pendidikan terakhir, mis. 'S1', 'D3', 'SMA'."),
    study: str("Program studi / jurusan dan institusi."),
    experience: str("Lama pengalaman di kegiatan kemanusiaan/PMI, mis. '6 tahun (sejak 2018)'."),
    trainings: { type: "array", items: { type: "string" }, description: "Pelatihan yang pernah diikuti, satu per butir, format 'Nama pelatihan (penyelenggara) tahun'." },
    certs: { type: "array", items: { type: "string" }, description: "Sertifikasi/sertifikat kompetensi, satu per butir, dengan tahun/masa berlaku." },
    skills_extra: { type: "array", items: { type: "string" }, description: "Keahlian tambahan di luar WASH (mekanik, kelistrikan, desain, IT, logistik, fotografi, mengemudi, dll.)." },
    languages: { type: "array", items: { type: "string" }, description: "Bahasa yang dikuasai." },
    wants: str("Bidang WASH yang diminati untuk ditugaskan bila disebut."),
    confident: str("Layanan WASH yang dikuasai, dipisah koma (mis. 'Promosi kebersihan, Distribusi air bersih')."),
    activity: str("Aktivitas/pekerjaan keseharian dan kegiatan di masyarakat saat ini, 1-3 kalimat."),
    contribution: str("Ringkasan pengalaman dan kontribusi paling relevan dengan WASH dan kemanusiaan, 120-220 kata, kalimat utuh dalam bahasa Indonesia."),
    field_history: { type: "array", items: { type: "string" }, description: "Riwayat penugasan/respon/kegiatan lapangan, satu per butir: 'Peran — kegiatan/operasi, lokasi, tahun'. Utamakan yang terkait WASH." },
  },
};

const SYSTEM = `Anda membantu admin Roster WASH Palang Merah Indonesia mengisi profil anggota dari CV.
Ambil informasi HANYA dari dokumen. Jangan mengarang: bila suatu informasi tidak ada, isi string kosong atau array kosong.
Tulis dalam bahasa Indonesia. Pertahankan nama pelatihan, sertifikasi, institusi, dan tahun persis seperti di CV.
Untuk riwayat lapangan dan kontribusi, tonjolkan pengalaman layanan WASH (air bersih, sanitasi, promosi kebersihan, kualitas air, pengendalian vektor) serta pengalaman melatih/memfasilitasi WASH.`;

// ---------- pembaca sederhana (tanpa kunci API) ----------
function heuristic(text: string) {
  const out: Record<string, unknown> = Object.fromEntries(FIELDS.map((f) => [f, ["trainings", "certs", "skills_extra", "languages", "field_history"].includes(f) ? [] : ""]));
  const t = text.replace(/\r/g, "");
  const email = t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/); if (email) out.email = email[0];
  const phone = t.match(/(\+?62|0)8[\d\s-]{7,14}\d/); if (phone) out.phone = phone[0].replace(/[\s-]/g, "");
  const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines[0] && lines[0].length < 70 && !/@|\d{5}/.test(lines[0])) out.name = lines[0];
  const H: [string, RegExp][] = [
    ["education", /^(pendidikan|riwayat pendidikan|education)\b/i],
    ["trainings", /^(pelatihan|riwayat pelatihan|training|kursus|diklat)\b/i],
    ["certs", /^(sertifikasi|sertifikat|certification|certificates?)\b/i],
    ["field_history", /^(pengalaman|riwayat (pekerjaan|organisasi|penugasan)|experience|work experience|organisasi)\b/i],
    ["skills_extra", /^(keahlian|keterampilan|skills?|kompetensi)\b/i],
    ["languages", /^(bahasa|languages?)\b/i],
    ["activity", /^(profil|ringkasan|tentang saya|summary|profile|objective)\b/i],
  ];
  let cur = ""; const buckets: Record<string, string[]> = {};
  for (const l of lines) {
    const h = H.find(([, rx]) => rx.test(l) && l.length < 45);
    if (h) { cur = h[0]; continue; }
    if (cur) (buckets[cur] = buckets[cur] || []).push(l.replace(/^[•\-*–]\s*/, ""));
  }
  if (buckets.education) { const ed = buckets.education.join(" "); const lv = ed.match(/\b(S3|S2|S1|D4|D3|D2|D1|SMA|SMK|SMP)\b/); out.education = lv ? lv[1] : ""; out.study = buckets.education.slice(0, 2).join("; "); }
  for (const k of ["trainings", "certs", "skills_extra", "languages", "field_history"]) if (buckets[k]) out[k] = buckets[k].flatMap((x) => k === "skills_extra" || k === "languages" ? x.split(/,\s*/) : [x]).filter((x) => x.length > 1).slice(0, 30);
  if (buckets.activity) out.activity = buckets.activity.join(" ").slice(0, 600);
  const mis = t.match(/(MIS|SIAMO)[^\d]{0,12}(\d[\d.\-]{5,})/i); if (mis) out.mis = mis[2];
  const lv = t.toLowerCase();
  out.level = /pengurus/.test(lv) ? "Pengurus PMI" : /\bstaf\b|staff/.test(lv) ? "Staf PMI" : /\bksr\b|\btsr\b|relawan/.test(lv) ? "Relawan (KSR/TSR)" : "";
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const userClient = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } }, auth: { persistSession: false },
  });
  const { data: isAdmin } = await userClient.rpc("is_admin");
  if (isAdmin !== true) return json({ error: "admin_only" }, 403);

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "cv"), type = String(body.type || ""), data = String(body.data || "");
  if (!data) return json({ error: "no_file" }, 400);
  if (data.length > 14_000_000) return json({ error: "file_too_large" }, 413);
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const isPdf = type === "application/pdf" || /\.pdf$/i.test(name);
  const isDocx = /officedocument\.wordprocessingml/.test(type) || /\.docx$/i.test(name);
  const isImg = /^image\/(png|jpe?g|webp|gif)$/.test(type);

  // Teks untuk Word/TXT (dan untuk pembaca sederhana pada PDF)
  let text = "";
  try {
    if (isDocx) text = (await mammoth.extractRawText({ buffer: bytes })).value;
    else if (!isPdf && !isImg) text = new TextDecoder().decode(bytes);
  } catch (e) { return json({ error: "unreadable", detail: String((e as Error).message || e).slice(0, 200) }, 422); }

  const key = env("ANTHROPIC_API_KEY");
  if (!key) {
    if (isImg) return json({ error: "needs_ai", detail: "CV berupa gambar hanya bisa dibaca bila ANTHROPIC_API_KEY sudah diisi." }, 422);
    if (isPdf) { try { const pdf = await getDocumentProxy(bytes); text = (await extractText(pdf, { mergePages: true })).text as string; } catch { return json({ error: "unreadable" }, 422); } }
    if (!text.trim()) return json({ error: "empty_text" }, 422);
    return json({ ok: true, mode: "basic", fields: heuristic(text) });
  }

  const client = new Anthropic({ apiKey: key });
  const content: Record<string, unknown>[] = [];
  if (isPdf) content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data } });
  else if (isImg) content.push({ type: "image", source: { type: "base64", media_type: type, data } });
  else content.push({ type: "text", text: `<cv>\n${text}\n</cv>` });
  content.push({ type: "text", text: "Isi profil anggota dari CV ini sesuai skema." });

  try {
    const res = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [{ role: "user", content }],
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    } as never);
    if (res.stop_reason === "refusal") return json({ error: "refused" }, 422);
    const block = res.content.find((b) => b.type === "text") as { text: string } | undefined;
    if (!block) return json({ error: "no_output" }, 502);
    return json({ ok: true, mode: "ai", fields: JSON.parse(block.text) });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "bad_key" }, 502);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "rate_limited" }, 429);
    if (e instanceof Anthropic.APIError) return json({ error: "api_error", detail: `${e.status}: ${String(e.message).slice(0, 200)}` }, 502);
    return json({ error: "failed", detail: String((e as Error).message || e).slice(0, 200) }, 500);
  }
});
