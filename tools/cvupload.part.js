/* ---------- Upload CV → profil anggota (khusus admin) ----------
   File dibaca Edge Function "cv-parse" (Claude bila ANTHROPIC_API_KEY ada, atau pembaca sederhana).
   Admin meninjau tiap kolom sebelum disimpan. Data CV disimpan di members.cv_data (tidak tertimpa sinkron Form). */
const CVU_FIELDS = [
  ["name", "Nama lengkap", "base"], ["email", "Email", "base"], ["phone", "Nomor WhatsApp", "base"], ["province", "Provinsi", "base"], ["chapter", "Asal markas PMI", "base"],
  ["mis", "No. MIS (SIAMO)", "base"], ["level", "Kategori", "base"], ["role", "Profil WASH", "base"], ["position", "Posisi/jabatan di PMI", "x"],
  ["education", "Pendidikan", "x"], ["study", "Program studi / institusi", "x"], ["experience", "Lama pengalaman kemanusiaan", "x"], ["wants", "Ingin bertugas di", "x"],
  ["confident", "Layanan WASH yang dikuasai", "x"], ["trainings", "Pelatihan", "x"], ["certs", "Sertifikasi", "x"], ["skills_extra", "Keahlian tambahan", "x"],
  ["languages", "Bahasa", "base"], ["activity", "Aktivitas keseharian & di masyarakat", "x"], ["field_history", "Riwayat penugasan/lapangan", "x"], ["contribution", "Ringkasan pengalaman & kontribusi", "x"],
];
const cvuText = v => Array.isArray(v) ? v.filter(Boolean).join("\n") : String(v || "").trim();
function cvuCurrent(m, k) {
  const X = mx(m);
  if (k === "languages") return m.lang || "";
  if (k === "field_history") return X.field_history || "";
  return ["name", "email", "phone", "province", "chapter", "mis", "level", "role"].includes(k) ? (m[k] || "") : (X[k] || "");
}
async function cvuCall(file) {
  const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onerror = rej; r.onload = () => res(String(r.result).split(",")[1] || ""); r.readAsDataURL(file); });
  const { data: { session } } = await sb.auth.getSession();
  try {
    const r = await fetch(SB_URL + "/functions/v1/cv-parse", { method: "POST", headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: "Bearer " + ((session && session.access_token) || SB_KEY) }, body: JSON.stringify({ name: file.name, type: file.type, data: b64 }) });
    const j = await r.json().catch(() => ({})); return Object.assign({ httpOk: r.ok }, j);
  } catch (e) { return { httpOk: false, error: "network" }; }
}
const CVU_ERR = { admin_only: "Hanya admin yang masuk dengan password yang bisa membaca CV.", needs_ai: "CV berupa gambar hanya bisa dibaca bila kunci Claude (ANTHROPIC_API_KEY) sudah diisi di Supabase. Unggah versi PDF atau Word.", unreadable: "File tidak bisa dibaca. Coba simpan ulang sebagai PDF atau .docx.", empty_text: "Tidak ada teks yang terbaca (mungkin PDF hasil scan). Unggah versi Word, atau isi kunci Claude agar PDF scan bisa dibaca.", file_too_large: "File terlalu besar (maks. 10 MB).", bad_key: "Kunci Claude (ANTHROPIC_API_KEY) di Supabase tidak valid.", rate_limited: "Layanan pembaca CV sedang sibuk. Coba lagi sebentar.", refused: "CV ini tidak bisa diproses otomatis. Isi profil secara manual.", network: "Tidak bisa terhubung ke server." };

function cvuModal(mid) {
  const own = !!(S.uid && mid === S.uid), adm = !!(S.isAdmin && !memberView());
  if (!own && !adm) return toast("Hanya pemilik profil atau admin yang bisa mengunggah CV.");
  const m = S.members[mid]; if (!m) return; S.cvu = { mid, step: "pick", self: own && !adm };
  openModal("Upload CV · " + m.name, `<p class="muted" style="font-size:.86rem;margin:0">CV dibaca otomatis lalu dipetakan ke profil${S.cvu.self ? " Anda" : " anggota"}: kategori & posisi di PMI, pendidikan, pengalaman, pelatihan, sertifikasi, keahlian, aktivitas, dan riwayat lapangan. Anda meninjau hasilnya sebelum disimpan.</p>
    <div class="field"><label for="cvufile">File CV (PDF, Word .docx, teks, atau foto)</label><input type="file" id="cvufile" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/png,image/jpeg,image/webp"><span class="hint">Maks. 10 MB. File CV tidak disimpan; hanya data hasil pembacaan yang Anda setujui.</span></div>
    <p class="err" id="cvuerr" hidden></p>`,
    `<button class="btn" data-act="close">Batal</button><button class="btn primary" data-act="cvu-read" data-m="${mid}" id="cvubtn">Baca CV</button>`, true);
}
async function cvuRead(btn) {
  const f = ($("#cvufile") || {}).files && $("#cvufile").files[0], er = $("#cvuerr"), fail = t => { er.textContent = t; er.hidden = false; btn.disabled = false; btn.textContent = "Baca CV"; };
  if (!f) return fail("Pilih file CV dulu.");
  if (f.size > 10 * 1024 * 1024) return fail(CVU_ERR.file_too_large);
  btn.disabled = true; btn.textContent = "Membaca CV… (bisa sampai 1 menit)";
  const r = await cvuCall(f);
  if (!r.httpOk || !r.ok) return fail(CVU_ERR[r.error] || ("Gagal membaca CV" + (r.detail ? ": " + r.detail : ".")));
  S.cvu = { mid: S.cvu.mid, self: S.cvu.self, step: "review", mode: r.mode, fields: r.fields || {}, file: f.name };
  cvuReview();
}
function cvuReview() {
  const st = S.cvu, m = S.members[st.mid]; if (!m) return;
  const rows = CVU_FIELDS.filter(([k, , kind]) => !st.self || kind === "x" || k === "languages").map(([k, label]) => {
    const nv = cvuText(st.fields[k]), cur = cvuText(cvuCurrent(m, k)); if (!nv) return "";
    const same = nv.toLowerCase() === cur.toLowerCase();
    const def = !same && (!cur || !["name", "level", "role", "email", "phone"].includes(k));
    const long = nv.length > 70 || nv.includes("\n");
    const inp = k === "level" ? `<select class="input" id="cvu-${k}">${LEVELS.map(l => `<option ${l === nv ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`
      : k === "role" ? `<select class="input" id="cvu-${k}">${ROLES.map(l => `<option ${l === nv ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`
      : long ? `<textarea class="input" id="cvu-${k}" rows="${Math.min(8, Math.max(3, nv.split("\n").length + 1))}">${esc(nv)}</textarea>` : `<input class="input" id="cvu-${k}" value="${esc(nv)}">`;
    return `<div class="cvurow ${same ? "same" : ""}"><label class="cvuchk"><input type="checkbox" data-cvu="${k}" ${def ? "checked" : ""} ${same ? "disabled" : ""}><b>${label}</b>${same ? `<span class="pill off">sama</span>` : cur ? `<span class="pill teal">ganti</span>` : `<span class="pill ok">baru</span>`}</label>
      <div class="cvucols"><div class="cvucur"><span class="lbl-up">Sekarang</span><div class="pre">${cur ? esc(cur) : `<span class="muted">—</span>`}</div></div><div><span class="lbl-up">Dari CV</span>${inp}</div></div></div>`;
  }).join("");
  openModal("Tinjau hasil CV · " + m.name, `<div class="row" style="gap:8px;align-items:center"><span class="pill ${st.mode === "ai" ? "ok" : "teal"}">${st.mode === "ai" ? "Dibaca oleh Claude" : "Pembaca sederhana"}</span><span class="muted" style="font-size:.8rem">${esc(st.file || "")}</span></div>
    ${st.mode === "ai" ? "" : st.self ? `<p class="note" style="font-size:.82rem">CV dibaca berdasarkan judul bagian (Pendidikan, Pelatihan, Sertifikasi, Pengalaman, …). Periksa hasilnya; kolom yang kurang tepat bisa diperbaiki di sini atau lewat tombol Lengkapi CV online.</p>` : `<p class="note" style="font-size:.82rem">Pembacaan sederhana mengandalkan judul bagian CV (Pendidikan, Pelatihan, Pengalaman, …). Untuk hasil yang jauh lebih lengkap, isi rahasia <span class="mono">ANTHROPIC_API_KEY</span> di Supabase → Edge Functions → Secrets.</p>`}
    <p class="muted" style="font-size:.84rem;margin:0">Centang kolom yang ingin dipakai dan perbaiki isinya bila perlu. Kolom yang sudah ada nilainya (nama, kontak, kategori, profil WASH) tidak dicentang otomatis.</p>
    ${rows && !/data-cvu="[^"]+" (checked )?(?!disabled)/.test(rows) ? `<p class="note" style="font-size:.84rem">Semua yang terbaca dari CV sama dengan data yang sudah ada${st.mode === "ai" ? "" : `. Pembaca sederhana hanya menemukan sedikit informasi; CV dengan judul bagian yang jelas (Pendidikan, Pelatihan, Pengalaman) atau mode Claude akan memberi hasil lebih lengkap`}.</p>` : ""}
    <div class="cvulist">${rows || `<p class="muted">Tidak ada informasi yang terbaca dari CV ini.</p>`}</div><p class="err" id="cvuerr" hidden></p>`,
    `<button class="btn" data-act="cvu-again" data-m="${st.mid}" style="margin-right:auto">Pilih file lain</button><button class="btn" data-act="close">Batal</button><button class="btn primary" data-act="cvu-save" ${rows ? "" : "disabled"}>Simpan ke profil</button>`, true);
}
async function cvuSave(btn) {
  const st = S.cvu, m = S.members[st.mid]; if (!m) return;
  const picked = [...document.querySelectorAll("[data-cvu]")].filter(x => x.checked && !x.disabled).map(x => x.dataset.cvu);
  if (!picked.length) { const er = $("#cvuerr"); er.textContent = "Centang minimal satu kolom."; er.hidden = false; return; }
  const base = {}, cvd = Object.assign({}, m.cvData || {});
  picked.forEach(k => { const v = (($("#cvu-" + k) || {}).value || "").trim(); const kind = (CVU_FIELDS.find(f => f[0] === k) || [])[2];
    if (k === "languages") base.lang = v.split(/\n+/).join(", ");
    else if (kind === "base") base[k] = v;
    else cvd[k] = v; });
  // gabungkan pelatihan + sertifikasi + keahlian ke kolom "keahlian" bila kolom itu masih kosong
  if (!m.skills && (cvd.trainings || cvd.certs || cvd.skills_extra)) base.skills = [cvd.skills_extra, cvd.trainings, cvd.certs].filter(Boolean).join("\n");
  cvd.updatedAt = Date.now(); cvd.source = st.mode === "ai" ? "cv-ai" : "cv-basic"; cvd.file = st.file || "";
  btn.disabled = true; btn.textContent = "Menyimpan…";
  if (st.self) {
    const p = {}; ["position", "education", "study", "experience", "wants", "confident", "trainings", "certs", "skills_extra", "activity", "contribution", "field_history"].forEach(k => { if (cvd[k] !== undefined && picked.includes(k)) p[k] = cvd[k]; });
    if (base.lang !== undefined) p.lang = base.lang;
    const r = await sb.rpc("save_my_cv", { p }); if (r.error) { btn.disabled = false; btn.textContent = "Simpan ke profil"; const er = $("#cvuerr"); er.textContent = "Gagal menyimpan: " + r.error.message; er.hidden = false; return; }
    S.cvu = null; closeModal(); toast(`Profil Anda diperbarui dari CV (${picked.length} kolom)`); await loadAll(); if (typeof cvoBack === "function") cvoBack(st.mid); return;
  }
  try { await write("update", "members", st.mid, Object.assign(base, { cvData: cvd })); } catch (e) { btn.disabled = false; btn.textContent = "Simpan ke profil"; return; }
  S.cvu = null; closeModal(); toast(`Profil diperbarui dari CV (${picked.length} kolom)`); render();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act; if (!a.startsWith("cvu-")) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (a === "cvu-open" || a === "cvu-again") cvuModal(b.dataset.m);
  else if (a === "cvu-read") cvuRead(b);
  else if (a === "cvu-save") cvuSave(b);
}, true);
