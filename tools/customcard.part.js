/* ---------- Kartu ID custom (khusus admin) ----------
   Kartu untuk orang yang tidak terpilih lewat seleksi (mis. pendamping, panitia, tamu, atau anggota roster
   yang ditugaskan di luar alert). Disimpan di settings key "custom_cards" (hanya admin yang bisa membaca). */
const CC_KEY = "custom_cards";
const ccList = () => ((S.customCards && S.customCards.list) || []).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
function ccNextNo() {
  const yr = new Date().getFullYear(), n = ccList().filter(c => String(c.cardNo || "").startsWith(`CUS-${yr}-`)).length + 1;
  return `CUS-${yr}-${String(n).padStart(3, "0")}`;
}
const ccParts = d => ({
  a: { code: d.band || "KARTU KHUSUS", role: d.role || "", title: d.title || "", location: d.location || "", start: d.start || today(), dur: Math.max(1, +d.dur || 1) },
  m: { name: d.name || "", photo: d.photo || "", mis: d.mis || "" },
  c: { cardNo: d.cardNo || "" },
});
async function ccCanvas(d) { const { a, m, c } = ccParts(d); return drawCard(a, m, c); }

function ccTiles(selId) {
  const list = ccList();
  if (!list.length) return `<div class="empty"><h3>Belum ada kartu custom</h3><p>Buat kartu ID untuk orang yang tidak melalui seleksi alert, mis. pendamping, panitia, narasumber tamu, atau anggota yang ditugaskan langsung.</p><button class="btn primary" data-act="cc-new">${I.plus}Buat kartu custom</button></div>`;
  return `<div class="cards">${list.map(d => `<button class="tile ${selId === d.id ? "sel" : ""}" data-act="cc-sel" data-v="${d.id}"><div class="band"><span>${esc(d.band || "Kartu khusus")}</span><span class="mono">${esc(d.cardNo)}</span></div><div class="body"><div class="who">${d.photo ? `<img class="av" src="${esc(d.photo)}" alt="">` : `<div class="av" aria-hidden="true">${esc(initials(d.name || "?"))}</div>`}<div><b>${esc(d.name)}</b><small>${esc(d.role)}</small></div></div><dl class="kv"><dt>Kegiatan</dt><dd>${esc(d.title || "-")}</dd><dt>Lokasi</dt><dd>${esc(d.location || "-")}</dd><dt>Periode</dt><dd>${fmt(d.start)} – ${fmt(endOf({ start: d.start, dur: Math.max(1, +d.dur || 1) }))}</dd></dl></div></button>`).join("")}</div>`;
}
function ccInspector(d) {
  if (!d) return ihint("Pilih kartu custom untuk melihat pratinjau dan mengunduhnya, atau buat kartu baru.");
  return `<div class="isec"><div id="ccimg"><div class="skeleton" style="height:420px;max-width:300px;margin:0 auto"></div></div></div>
    <div class="isec"><dl class="kv"><dt>No. kartu</dt><dd class="mono">${esc(d.cardNo)}</dd><dt>Nama</dt><dd>${esc(d.name)}</dd><dt>Posisi</dt><dd>${esc(d.role)}</dd><dt>Sumber data</dt><dd>${d.memberId && S.members[d.memberId] ? "Anggota roster" : "Isi manual"}</dd><dt>Dibuat</dt><dd>${d.createdAt ? stampT(d.createdAt) : "-"}</dd></dl>
    ${S.downloads ? `<button class="btn primary" data-act="cc-dl" data-v="${d.id}">${I.dl}Unduh kartu (PNG)</button>` : `<p class="note">Tekan lama gambar kartu untuk menyimpannya.</p>`}
    <div class="row" style="gap:6px"><button class="btn sm" data-act="cc-edit" data-v="${d.id}">${I.edit}Ubah</button><button class="btn sm ghost danger" data-act="cc-del" data-v="${d.id}">Hapus</button></div>
    <p class="note">Kartu custom dibuat admin dan tidak tercatat sebagai penugasan, jadi tidak muncul di peringkat penugasan maupun di Beranda anggota.</p></div>`;
}
async function ccPaintInspector() {
  const d = ccList().find(x => x.id === S.ccSel), box = document.getElementById("ccimg"); if (!d || !box) return;
  const cv = await ccCanvas(d); if (S.ccSel === d.id && box.isConnected) box.innerHTML = `<img class="cardimg" src="${cv.toDataURL("image/png")}" alt="Kartu ID ${esc(d.name)}">`;
}

function ccModal(id) {
  if (!S.isAdmin) { toast("Hanya admin yang bisa membuat kartu custom."); return; }
  const ex = id && ccList().find(x => x.id === id);
  S.ccDraft = ex ? Object.assign({}, ex) : { id: null, memberId: "", name: "", mis: "", photo: "", role: "", title: "", location: "", start: today(), dur: 7, band: "KARTU KHUSUS", cardNo: ccNextNo() };
  const d = S.ccDraft, ms = members().slice().sort((a, b) => a.name.localeCompare(b.name));
  const roleOpts = [...new Set(ROLES.concat(NB_POS, ["Pendamping", "Relawan pendukung", "Tamu", "Observer"]))];
  openModal(ex ? "Ubah kartu ID custom" : "Buat kartu ID custom", `<div class="ccgrid"><form class="form" id="ccform" novalidate>
      <div class="field full"><label for="ccmem">Ambil data dari anggota roster (opsional)</label><select class="input" id="ccmem"><option value="">— Isi manual (bukan anggota roster) —</option>${ms.map(m => `<option value="${m.id}" ${d.memberId === m.id ? "selected" : ""}>${esc(m.name)} · ${esc(m.role)}${m.province ? " · " + esc(m.province) : ""}</option>`).join("")}</select><span class="hint">Nama, No. MIS, dan foto terisi otomatis; tetap bisa diubah.</span></div>
      <div class="field full"><label for="ccname">Nama lengkap</label><input class="input" id="ccname" value="${esc(d.name)}"></div>
      <div class="field"><label for="ccmis">No. MIS (SIAMO)</label><input class="input mono" id="ccmis" value="${esc(d.mis)}" placeholder="opsional"></div>
      <div class="field"><label for="ccrole">Posisi / peran</label><input class="input" id="ccrole" list="ccroles" value="${esc(d.role)}" placeholder="mis. Pendamping lapangan"><datalist id="ccroles">${roleOpts.map(r => `<option value="${esc(r)}">`).join("")}</datalist></div>
      <div class="field full"><label for="cctitle">Kegiatan / operasi</label><input class="input" id="cctitle" value="${esc(d.title)}" placeholder="mis. Pelatihan WASH Darurat Kab. Garut"></div>
      <div class="field full"><label for="ccloc">Lokasi</label><input class="input" id="ccloc" value="${esc(d.location)}"></div>
      <div class="field"><label for="ccstart">Tanggal mulai</label><input class="input" id="ccstart" type="date" value="${esc(d.start)}"></div>
      <div class="field"><label for="ccdur">Durasi (hari)</label><input class="input" id="ccdur" type="number" min="1" max="365" value="${esc(d.dur)}"></div>
      <div class="field"><label for="ccband">Tulisan di pita merah</label><input class="input" id="ccband" maxlength="22" value="${esc(d.band)}"></div>
      <div class="field"><label for="ccno">No. kartu</label><input class="input mono" id="ccno" maxlength="24" value="${esc(d.cardNo)}"></div>
      <div class="field full"><label for="ccfile">Foto (opsional)</label><input type="file" id="ccfile" accept="image/*"><span class="hint">Foto wajah tampak depan, otomatis dipotong 4:5.${d.photo ? " Kosongkan untuk tetap memakai foto saat ini." : ""}</span></div>
      <p class="err field full" id="ccerr" hidden></p></form>
      <div class="ccprev"><span class="lbl-up">Pratinjau</span><div id="ccprev"><div class="skeleton" style="height:420px"></div></div></div></div>`,
    `<button class="btn" data-act="close">Batal</button><button class="btn primary" data-act="cc-save">${ex ? "Simpan perubahan" : "Simpan kartu"}</button>`, true);
  ccPreview();
}
function ccRead() {
  const d = S.ccDraft, v = id => ((document.getElementById(id) || {}).value || "").trim();
  Object.assign(d, { name: v("ccname"), mis: v("ccmis"), role: v("ccrole"), title: v("cctitle"), location: v("ccloc"), start: v("ccstart") || today(), dur: Math.max(1, Math.min(365, parseInt(v("ccdur")) || 1)), band: v("ccband") || "KARTU KHUSUS", cardNo: v("ccno") });
  return d;
}
let ccT = null;
function ccPreview() { clearTimeout(ccT); ccT = setTimeout(async () => { const box = document.getElementById("ccprev"); if (!box || !S.ccDraft) return; const cv = await ccCanvas(ccRead()); if (box.isConnected) box.innerHTML = `<img class="cardimg" src="${cv.toDataURL("image/png")}" alt="Pratinjau kartu">`; }, 180); }
async function ccSave(btn) {
  const d = ccRead(), err = document.getElementById("ccerr"), fail = t => { err.textContent = t; err.hidden = false; };
  if (!d.name) return fail("Isi nama lengkap.");
  if (!d.role) return fail("Isi posisi / peran.");
  if (!d.title || !d.location) return fail("Isi kegiatan / operasi dan lokasi.");
  if (!d.cardNo) return fail("Isi nomor kartu.");
  if (ccList().some(x => x.id !== d.id && x.cardNo === d.cardNo)) return fail("Nomor kartu sudah dipakai kartu lain.");
  btn.disabled = true; btn.textContent = "Menyimpan…";
  try { if (d.photo && d.photo.startsWith("data:")) d.photo = await uploadPhoto(d.photo); } catch (e) { btn.disabled = false; btn.textContent = "Simpan kartu"; return fail("Foto gagal diunggah: " + (e.message || e)); }
  const item = { id: d.id || crypto.randomUUID(), memberId: d.memberId || "", name: d.name, mis: d.mis, photo: d.photo || "", role: d.role, title: d.title, location: d.location, start: d.start, dur: d.dur, band: d.band, cardNo: d.cardNo, createdAt: d.createdAt || Date.now(), updatedAt: Date.now() };
  const list = ccList().filter(x => x.id !== item.id).concat([item]);
  try { await write("set", "settings", CC_KEY, { list }); S.customCards = { list }; } catch (e) { btn.disabled = false; btn.textContent = "Simpan kartu"; return fail("Gagal menyimpan. Coba lagi."); }
  S.ccDraft = null; S.ccSel = item.id; S.kg = "custom"; closeModal(); if (location.hash !== "#kartu") location.hash = "kartu"; else render(); toast("Kartu custom tersimpan");
}
async function ccDownload(id) {
  if (!S.isAdmin) return toast("Hanya admin yang bisa mengunduh kartu custom.");
  const d = ccList().find(x => x.id === id); if (!d || !S.downloads) return;
  const cv = await ccCanvas(d);
  cv.toBlob(async blob => { try { await S.downloads.save({ filename: `kartu-id-${d.cardNo}.png`, data: blob }); toast("Kartu disimpan"); } catch (err) { if (err && err.code !== "declined") toast("Kartu tidak bisa diunduh di sini."); } }, "image/png");
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act; if (!a.startsWith("cc-")) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!S.isAdmin) { toast("Khusus Mode Admin."); return; }
  if (a === "cc-new") ccModal(null);
  else if (a === "cc-edit") ccModal(b.dataset.v);
  else if (a === "cc-sel") { S.ccSel = b.dataset.v; render(); }
  else if (a === "cc-save") ccSave(b);
  else if (a === "cc-dl") ccDownload(b.dataset.v);
  else if (a === "cc-del") { if (!arm(b, "ccdel" + b.dataset.v, "Tekan lagi untuk menghapus")) return; const list = ccList().filter(x => x.id !== b.dataset.v); await write("set", "settings", CC_KEY, { list }).catch(() => {}); S.customCards = { list }; S.ccSel = null; render(); toast("Kartu custom dihapus"); }
}, true);
document.addEventListener("input", e => { if (e.target.closest && e.target.closest("#ccform") && e.target.type !== "file") ccPreview(); });
document.addEventListener("change", e => {
  const t = e.target; if (!S.ccDraft) return;
  if (t.id === "ccmem") { const m = S.members[t.value]; S.ccDraft.memberId = t.value; if (m) { const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; }; set("ccname", m.name); set("ccmis", m.mis); if (!document.getElementById("ccrole").value) set("ccrole", m.role); S.ccDraft.photo = m.photo || ""; } ccPreview(); }
  else if (t.id === "ccfile") { const f = t.files[0]; if (!f) return; resizePhoto(f).then(d => { S.ccDraft.photo = d; ccPreview(); }).catch(() => toast("Foto tidak bisa dibaca. Coba file JPG atau PNG.")); }
  else if (t.closest && t.closest("#ccform")) ccPreview();
});
// Rekap per jenis: ingat kelompok yang sedang dibuka saat periode diubah.
document.addEventListener("toggle", e => { const d = e.target; if (d && d.classList && d.classList.contains("rcg") && S.recap) S.recap.open[d.dataset.cat] = d.open; }, true);
// Ubah kartu ID penugasan: pratinjau langsung saat mengetik.
document.addEventListener("input", e => { if (e.target.closest && e.target.closest("#ceform") && e.target.type !== "file" && typeof cePreview === "function") cePreview(); });
