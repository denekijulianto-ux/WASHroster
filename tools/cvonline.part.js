/* ---------- CV online anggota + dokumen pendukung ----------
   Anggota memperbarui CV-nya sendiri (save_my_cv → members.cv_data) dan mengunggah sertifikat ke bucket privat "docs".
   Isi CV & judul dokumen langsung dipakai di ringkasan profil, penilaian WASH, skor kecocokan, dan cetak CV. */
const DOC_KIND = { pelatihan: ["Sertifikat pelatihan", "teal"], tot: ["TOT / fasilitator", "red"], sertifikat: ["Sertifikat kompetensi", "ok"], lainnya: ["Dokumen lain", "off"] };
const docsOf = mid => ((S.docs || {})[mid] || []).slice().sort((a, b) => (b.year || 0) - (a.year || 0) || String(b.created_at).localeCompare(String(a.created_at)));
const docLine = d => [d.title, d.issuer ? `(${d.issuer})` : "", d.year || ""].filter(Boolean).join(" ");
async function loadDocs() {
  try { const r = await sb.from("member_docs").select("*"); if (r.error) return; const by = {}; (r.data || []).forEach(d => { (by[d.member_id] = by[d.member_id] || []).push(d); }); S.docs = by; } catch (e) { }
}
const CVO_FIELDS = [
  ["Status & posisi", [["position", "Posisi/jabatan di PMI", "mis. Relawan KSR Unit Kampus, Staf Bidang PB"], ["experience", "Lama pengalaman kemanusiaan", "mis. 6 tahun (sejak 2019)"]]],
  ["Pendidikan", [["education", "Jenjang terakhir", "mis. S1, D3, SMA"], ["study", "Program studi & institusi", "mis. Teknik Lingkungan, Universitas …"]]],
  ["Kompetensi WASH", [["wants", "Ingin bertugas di bidang", "mis. Promosi Kebersihan"], ["confident", "Layanan WASH yang dikuasai", "mis. Promosi kebersihan, Distribusi air bersih"]]],
  ["Pelatihan & sertifikasi", [["trainings", "Pelatihan yang pernah diikuti", "Satu per baris, dengan tahun. mis.\nTOT WASH PMI 2021\nPelatihan PHAST 2022", 1], ["certs", "Sertifikasi", "Satu per baris, dengan tahun/masa berlaku. mis.\nBNSP Fasilitator 2024–2027", 1]]],
  ["Pengalaman", [["field_history", "Riwayat penugasan / respon / kegiatan lapangan", "Satu per baris: Peran — kegiatan, lokasi, tahun. mis.\nPromosi Kebersihan — Respon Banjir Demak 2024", 1], ["activity", "Aktivitas keseharian & di masyarakat", "Pekerjaan sehari-hari dan kegiatan di masyarakat", 1], ["contribution", "Kontribusi pada kegiatan tersebut", "Uraian singkat 100–250 kata", 1]]],
  ["Keahlian lain", [["skills_extra", "Keahlian tambahan", "mis. Logistik, Fotografi, Mengemudi", 1], ["lang", "Bahasa", "mis. Indonesia, Inggris, Jawa"]]],
];
function cvoCompleteness(m) {
  const X = mx(m), keys = ["position", "experience", "education", "study", "confident", "trainings", "certs", "field_history", "activity", "contribution"];
  const n = keys.filter(k => String(X[k] || "").trim()).length + (m.photo ? 1 : 0) + (m.mis ? 1 : 0) + (docsOf(m.id).length ? 1 : 0);
  return Math.round(n / (keys.length + 3) * 100);
}
function cvoPanel(m) {
  const pc = cvoCompleteness(m), docs = docsOf(m.id);
  return `<div class="cvopanel" id="m-cv"><div class="spread"><div><b>Profil & CV online</b><div class="muted" style="font-size:.82rem">Profil yang lengkap membuat Anda lebih mudah direkomendasikan untuk penugasan yang cocok.</div></div><span class="pill ${pc >= 80 ? "ok" : pc >= 50 ? "teal" : "off"}">${pc}% lengkap</span></div>
    <div class="cvbar"><i style="width:${pc}%"></i></div>
    <div class="row" style="gap:8px"><button type="button" class="btn sm primary" data-act="cvo-open" data-m="${m.id}">${I.edit}Lengkapi CV online</button><button type="button" class="btn sm" data-act="cvu-open" data-m="${m.id}">${I.up}Upload CV terbaru</button><button type="button" class="btn sm" data-act="doc-open" data-m="${m.id}">${I.up}Unggah sertifikat</button><button type="button" class="btn sm" data-act="cv-open" data-m="${m.id}">${I.dl}Lihat / cetak CV</button></div>
    <span class="muted" style="font-size:.76rem">Tombol di atas membuka jendela baru. Simpan dulu perubahan data diri di bawah bila ada.</span>
    ${docs.length ? `<div class="doclist">${docs.map(docRow).join("")}</div>` : `<p class="muted" style="font-size:.84rem;margin:0">Belum ada dokumen. Unggah sertifikat pelatihan, TOT/fasilitator, atau sertifikat kompetensi.</p>`}
    <details class="more"><summary>Lihat ringkasan profil saya (seperti yang dilihat admin)</summary>${memberSummary(m)}</details></div>`;
}
function cvoCard(m) {
  const pc = cvoCompleteness(m), docs = docsOf(m.id);
  return `<section class="card" id="m-cv"><div class="card-h"><div><h2>Profil & CV online</h2><p class="muted" style="font-size:.84rem;margin-top:2px">Profil yang lengkap membuat Anda lebih mudah direkomendasikan untuk penugasan yang cocok.</p></div><span class="pill ${pc >= 80 ? "ok" : pc >= 50 ? "teal" : "off"}">${pc}% lengkap</span></div><div class="card-b">
    <div class="cvbar"><i style="width:${pc}%"></i></div>
    <div class="row" style="gap:8px"><button class="btn primary" data-act="cvo-open" data-m="${m.id}">${I.edit}Lengkapi CV online</button><button class="btn" data-act="cvu-open" data-m="${m.id}">${I.up}Upload CV terbaru</button><button class="btn" data-act="doc-open" data-m="${m.id}">${I.up}Unggah sertifikat</button><button class="btn" data-act="cv-open" data-m="${m.id}">${I.dl}Lihat / cetak CV</button></div>
    ${docs.length ? `<div class="doclist">${docs.slice(0, 6).map(docRow).join("")}</div>${docs.length > 6 ? `<p class="muted" style="font-size:.8rem">+${docs.length - 6} dokumen lain</p>` : ""}` : `<p class="muted" style="font-size:.84rem">Belum ada dokumen. Unggah sertifikat pelatihan, TOT/fasilitator, atau sertifikat kompetensi Anda.</p>`}
    <details class="more"><summary>Lihat ringkasan profil saya (seperti yang dilihat admin)</summary>${memberSummary(m)}</details></div></section>`;
}
function docRow(d) {
  const k = DOC_KIND[d.kind] || DOC_KIND.lainnya;
  return `<div class="docrow"><span class="pill ${k[1]}">${k[0]}</span><span class="docti"><b>${esc(d.title)}</b><small class="muted">${esc([d.issuer, d.year].filter(Boolean).join(" · "))}</small></span><span class="row" style="gap:4px"><button class="btn sm ghost" data-act="doc-view" data-v="${d.id}" data-m="${d.member_id}">Buka</button>${d.member_id === S.uid || (S.isAdmin && !memberView()) ? `<button class="btn sm ghost danger" data-act="doc-del" data-v="${d.id}" data-m="${d.member_id}" aria-label="Hapus">${I.x}</button>` : ""}</span></div>`;
}
function docsInspector(mid) {
  const docs = docsOf(mid);
  return `<div class="isec"><span class="lbl-up">Dokumen pendukung (${docs.length})</span>${docs.length ? `<div class="doclist">${docs.map(docRow).join("")}</div>` : `<p class="muted" style="font-size:.86rem">Belum ada sertifikat yang diunggah.</p>`}<div><button class="btn sm" data-act="doc-open" data-m="${mid}">${I.up}Unggah dokumen</button></div></div>`;
}
function cvoCanEdit(mid) { return (S.uid && mid === S.uid) || (S.isAdmin && !memberView()); }
function cvoModal(mid) {
  const m0 = S.members[mid]; if (!m0 || !cvoCanEdit(mid)) return toast("Hanya pemilik profil atau admin yang bisa mengubah CV ini.");
  const m = Object.assign({ id: mid }, m0), X = mx(m);
  const val = k => k === "lang" ? (m.lang || "") : String(X[k] || "");
  openModal("CV online · " + m.name, `<p class="muted" style="font-size:.86rem;margin:0">Isi selengkap mungkin. Data ini tampil di ringkasan profil, dipakai untuk mencocokkan Anda dengan penugasan, dan dicetak di CV. Data dari Google Form sudah terisi; ubah bila perlu.</p>
    <form class="form" id="cvoform" novalidate>${CVO_FIELDS.map(([sec, fs]) => `<div class="field full"><span class="lbl-up" style="margin-top:6px">${sec}</span></div>${fs.map(([k, l, ph, area]) => `<div class="field ${area ? "full" : ""}"><label for="cvo-${k}">${l}</label>${area ? `<textarea class="input" id="cvo-${k}" rows="${Math.min(8, Math.max(3, val(k).split("\n").length + 1))}" placeholder="${esc(ph)}">${esc(val(k))}</textarea>` : `<input class="input" id="cvo-${k}" value="${esc(val(k))}" placeholder="${esc(ph)}">`}</div>`).join("")}`).join("")}
    <p class="err field full" id="cvoerr" hidden></p></form>`,
    `<button class="btn" data-act="doc-open" data-m="${mid}" style="margin-right:auto">${I.up}Unggah sertifikat</button><button class="btn" data-act="close">Batal</button><button class="btn primary" data-act="cvo-save" data-m="${mid}">Simpan CV</button>`, true);
}
async function cvoSave(btn, mid) {
  const p = {}; CVO_FIELDS.forEach(([, fs]) => fs.forEach(([k]) => { p[k] = (($("#cvo-" + k) || {}).value || "").trim(); }));
  btn.disabled = true; btn.textContent = "Menyimpan…";
  const fail = t => { const e = $("#cvoerr"); e.textContent = t; e.hidden = false; btn.disabled = false; btn.textContent = "Simpan CV"; };
  try {
    if (mid === S.uid) { const r = await sb.rpc("save_my_cv", { p }); if (r.error) return fail("Gagal menyimpan: " + r.error.message); }
    else { const m = S.members[mid], lang = p.lang; delete p.lang; await write("update", "members", mid, { lang, cvData: Object.assign({}, m.cvData || {}, p, { updatedAt: Date.now(), source: "admin" }) }); }
  } catch (e) { return fail("Gagal menyimpan. Coba lagi."); }
  closeModal(); toast("CV online tersimpan"); await loadAll(); cvoBack(mid);
}
function docModal(mid) {
  if (!cvoCanEdit(mid)) return toast("Hanya pemilik profil atau admin yang bisa mengunggah dokumen.");
  const y = new Date().getFullYear();
  openModal("Unggah dokumen pendukung", `<p class="muted" style="font-size:.86rem;margin:0">Dokumen hanya bisa dilihat oleh Anda dan admin. Judul & tahun langsung masuk ke ringkasan profil dan CV.</p>
    <form class="form" id="docform" novalidate>
      <div class="field full"><label for="docfile">File (PDF atau foto, maks. 10 MB)</label><input type="file" id="docfile" accept="application/pdf,image/png,image/jpeg,image/webp"></div>
      <div class="field"><label for="dockind">Jenis dokumen</label><select class="input" id="dockind">${Object.entries(DOC_KIND).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
      <div class="field"><label for="docyear">Tahun</label><input class="input" id="docyear" type="number" min="1960" max="${y + 5}" value="${y}"></div>
      <div class="field full"><label for="doctitle">Nama pelatihan / sertifikat</label><input class="input" id="doctitle" placeholder="mis. Training of Trainer WASH PMI"></div>
      <div class="field full"><label for="docissuer">Penyelenggara / penerbit (opsional)</label><input class="input" id="docissuer" placeholder="mis. PMI Pusat, BNSP, IFRC"></div>
      <p class="err field full" id="docerr" hidden></p></form>`,
    `<button class="btn" data-act="close">Batal</button><button class="btn primary" data-act="doc-save" data-m="${mid}">Unggah</button>`, true);
}
async function docSave(btn, mid) {
  const f = ($("#docfile") || {}).files && $("#docfile").files[0], v = id => (($("#" + id) || {}).value || "").trim(), err = $("#docerr");
  const fail = t => { err.textContent = t; err.hidden = false; btn.disabled = false; btn.textContent = "Unggah"; };
  if (!f) return fail("Pilih file dokumen.");
  if (f.size > 10 * 1024 * 1024) return fail("File terlalu besar (maks. 10 MB).");
  if (!/^(application\/pdf|image\/(png|jpe?g|webp))$/.test(f.type)) return fail("Format harus PDF, JPG, PNG, atau WEBP.");
  const title = v("doctitle") || f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "); if (title.length < 2) return fail("Isi nama pelatihan / sertifikat.");
  const year = parseInt(v("docyear")) || null;
  btn.disabled = true; btn.textContent = "Mengunggah…";
  const ext = (f.name.match(/\.([a-z0-9]+)$/i) || [, "pdf"])[1].toLowerCase(), path = `${mid}/${crypto.randomUUID()}.${ext}`;
  const up = await sb.storage.from("docs").upload(path, f, { contentType: f.type, upsert: false }); if (up.error) return fail("Unggah gagal: " + up.error.message);
  const ins = await sb.from("member_docs").insert({ member_id: mid, kind: v("dockind") || "lainnya", title: title.slice(0, 200), issuer: v("docissuer").slice(0, 120), year, path, mime: f.type, size: f.size });
  if (ins.error) { await sb.storage.from("docs").remove([path]).catch(() => { }); return fail("Gagal menyimpan: " + ins.error.message); }
  closeModal(); toast("Dokumen diunggah dan ditambahkan ke profil"); await loadDocs(); render(); cvoBack(mid);
}
async function docView(id, mid) {
  const d = docsOf(mid).find(x => x.id === id); if (!d) return;
  const r = await sb.storage.from("docs").createSignedUrl(d.path, 300); if (r.error || !r.data) return toast("Dokumen tidak bisa dibuka.");
  window.open(r.data.signedUrl, "_blank", "noopener");
}
async function docDel(btn, id, mid) {
  const d = docsOf(mid).find(x => x.id === id); if (!d) return; if (!arm(btn, "dd" + id, "Hapus?")) return;
  const r = await sb.from("member_docs").delete().eq("id", id); if (r.error) return toast("Gagal menghapus.");
  await sb.storage.from("docs").remove([d.path]).catch(() => { }); toast("Dokumen dihapus"); await loadDocs(); render(); if ($("#m-cv")) cvoBack(mid);
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act; if (!(a.startsWith("cvo-") || a.startsWith("doc-"))) return;
  e.preventDefault(); e.stopImmediatePropagation(); const mid = b.dataset.m;
  if (a === "cvo-open") cvoModal(mid); else if (a === "cvo-save") cvoSave(b, mid);
  else if (a === "doc-open") docModal(mid); else if (a === "doc-save") docSave(b, mid);
  else if (a === "doc-view") docView(b.dataset.v, mid); else if (a === "doc-del") docDel(b, b.dataset.v, mid);
}, true);

// Kembali ke jendela "Ubah profil saya" setelah anggota menyimpan CV / dokumen.
function cvoBack(mid) { if (mid === S.uid && memberView() && typeof memberForm === "function" && S.members[mid]) memberForm(Object.assign({ id: mid }, S.members[mid]), true); }
