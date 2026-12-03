/* ---------- CV anggota (cetak / simpan PDF / unduh Word) ----------
   Disusun otomatis dari profil, isian Google Form (members.extra), dan riwayat penugasan roster. */
const cvSplit = t => {
  const s = String(t || "").trim(); if (!s) return [];
  let parts = s.split(/\n+|;|•|·|(?<=\.)\s+(?=[A-Z0-9])/).map(x => x.trim().replace(/^[-*\d.)\s]+/, "").replace(/[.,;]+$/, "")).filter(x => x.length > 1);
  // daftar pendek dipisah koma ("MTDB 2019, TOT 2021, PHAST 2022")
  parts = parts.flatMap(p => { const c = p.split(/,\s*/); return c.length > 1 && c.every(x => x.length <= 60) ? c : [p]; });
  const seen = new Set(); return parts.filter(p => { const k = p.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
};
const cvYear = (t, first) => { const m = String(t).match(/\b(19[6-9]\d|20[0-4]\d)\b/g); return m ? (first ? Number(m[0]) : Math.max(...m.map(Number))) : 0; };
const cvByYear = (list, first) => list.map((t, i) => ({ t, y: cvYear(t, first), i })).sort((a, b) => (b.y - a.y) || (a.i - b.i));
const cvCap = s => String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1);

function cvData(m) {
  const X = m.extra || {}, w = washProfile(m), asg = assignmentsOf(m.id).map(({ a, c }) => ({ a, c, rep: (m.reports || {})[a.id] }));
  const trainings = cvByYear(cvSplit(X.trainings)), certs = cvByYear(cvSplit(X.certs), true);
  const skillsExtra = cvSplit(X.skills_extra), confident = cvSplit(X.confident);
  const known = new Set([...trainings, ...certs].map(x => x.t.toLowerCase()).concat(skillsExtra.map(x => x.toLowerCase())));
  const otherSkills = X.trainings || X.certs || X.skills_extra ? [] : cvSplit(m.skills).filter(x => !known.has(x.toLowerCase()));
  const field = typeof fieldHistory === "function" ? fieldHistory(X) : [];
  // Kompetensi inti WASH: profil, bidang minat, layanan yang dikuasai, bukti pengalaman
  const comp = [];
  const add = x => { x = cvCap(String(x || "").trim()); if (x && !comp.some(c => c.toLowerCase() === x.toLowerCase())) comp.push(x); };
  add(m.role); cvSplit(X.wants).forEach(add); confident.forEach(add);
  if (w.resp.length) add("Respon layanan WASH di situasi darurat");
  if (w.teach.length) add("Fasilitasi & pelatihan WASH");
  if (asg.some(x => kindOf(x.a) === "bencana")) add("Penugasan tanggap darurat bencana");
  if (asg.some(x => kindOf(x.a) === "non_bencana")) add("Penugasan pelatihan / kegiatan non bencana");
  // Ringkasan profesional
  const from = [m.chapter, m.province].filter(Boolean).join(", ");
  const sum = [];
  sum.push(`${m.level || "Anggota"} Palang Merah Indonesia${X.position && X.position.toLowerCase() !== String(m.level || "").toLowerCase() ? ` (${X.position})` : ""}${from ? ` dari ${from}` : ""} dengan spesialisasi WASH bidang ${m.role}.`);
  if (X.experience) sum.push(`Berpengalaman di kegiatan kemanusiaan bersama PMI selama ${String(X.experience).replace(/\.$/, "")}.`);
  const ev = [];
  if (w.resp.length) ev.push("respon layanan WASH di lapangan");
  if (w.teach.length) ev.push("memfasilitasi dan melatih materi WASH");
  if (w.train.length + w.act.length) ev.push("pelatihan dan kegiatan WASH di masyarakat");
  if (ev.length) sum.push(`Memiliki pengalaman ${ev.join(", ").replace(/, ([^,]*)$/, " serta $1")}.`);
  if (asg.length) sum.push(`Telah ditugaskan ${asg.length} kali melalui Roster WASH PMI.`);
  if (X.education) sum.push(`Berlatar pendidikan ${X.education}${X.study ? " " + X.study : ""}.`);
  if (trainings.length || certs.length) sum.push(`Telah mengikuti ${trainings.length} pelatihan${certs.length ? ` dan memiliki ${certs.length} sertifikasi` : ""}.`);
  return { m, X, w, asg, trainings, certs, skillsExtra, otherSkills, field, comp: comp.slice(0, 12), summary: sum.join(" ") };
}

function cvHTML(m) {
  const d = cvData(m), X = d.X, e = esc, dt = s => fmtLong(s);
  const photo = m.photo ? `<img class="ph" src="${e(m.photo)}" alt="">` : `<div class="ph ini">${e(initials(m.name || "?"))}</div>`;
  const contact = [m.phone ? `<span>☎ +${e(waNum(m.phone))}</span>` : "", m.email ? `<span>✉ ${e(m.email)}</span>` : "", [m.chapter, m.province].filter(Boolean).length ? `<span>⌂ ${e([m.chapter, m.province].filter(Boolean).join(", "))}</span>` : "", m.mis ? `<span>No. MIS (SIAMO): <b>${e(m.mis)}</b></span>` : ""].filter(Boolean).join("");
  const sec = (title, body) => body ? `<section><h2>${title}</h2>${body}</section>` : "";
  const yr = it => it.y ? `<span class="yr">${it.y}</span>` : `<span class="yr"></span>`;
  const asgHTML = d.asg.length ? `<div class="tl">${d.asg.map(({ a, c, rep }) => `<div class="ti"><div class="td">${dt(a.start)}<br>– ${dt(endOf(a))}</div><div class="tb"><b>${e(a.role)}</b> · ${e(a.title)}<div class="mu">${e(KINDS[kindOf(a)])}${a.emergency ? " · " + e(a.emergency) : ""} · ${e(a.location)} · ${a.dur} hari · <span class="mono">${e(c.cardNo || a.code)}</span></div>${rep && rep.summary ? `<div class="rep">${e(rep.summary)}</div>` : ""}</div></div>`).join("")}</div>` : "";
  const fieldHTML = d.field.length || X.activity ? `${X.activity ? `<p>${e(X.activity)}</p>` : ""}${(fl => fl.length ? `<ul>${fl.map(f => `<li>${e(f)}</li>`).join("")}</ul>` : "")(d.field.filter(f => !(X.activity || "").includes(f) && !(X.contribution || "").includes(f)))}` : "";
  const list = items => items.length ? `<div class="yl">${items.map(it => `<div class="yi">${yr(it)}<span>${e(it.t)}</span></div>`).join("")}</div>` : "";
  const chips = items => items.length ? `<div class="chips">${items.map(x => `<span>${e(x)}</span>`).join("")}</div>` : "";
  const evid = [["Respon layanan WASH", d.w.resp], ["Melatih / mengajar WASH", d.w.teach]].filter(([, l]) => l.length).map(([t, l]) => `<div class="ev"><b>${t}</b><ul>${l.slice(0, 4).map(x => `<li>${e(x)}</li>`).join("")}</ul></div>`).join("");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>CV ${e(m.name)}</title>
<style>
@page{size:A4;margin:14mm 14mm 16mm}
*{box-sizing:border-box}body{margin:0;font:10.5pt/1.45 "Segoe UI",Arial,sans-serif;color:#13233A;background:#fff}
.page{max-width:182mm;margin:0 auto}
header{display:flex;gap:16px;align-items:center;padding-bottom:12px;border-bottom:3px solid #C8102E}
.ph{width:30mm;height:37mm;object-fit:cover;border-radius:6px;flex:none;border:1px solid #E3E8EF}.ini{display:grid;place-items:center;background:#FDECEE;color:#C8102E;font:700 26pt Arial}
h1{margin:0;font-size:21pt;line-height:1.15;letter-spacing:-.01em}.role{color:#C8102E;font-weight:700;font-size:11.5pt;margin:3px 0 6px}
.ct{display:flex;flex-wrap:wrap;gap:3px 14px;font-size:9.5pt;color:#3C4B61}
.brand{margin-left:auto;text-align:right;font-size:8pt;color:#8A97AA;align-self:flex-start}
.grid{display:grid;grid-template-columns:62mm 1fr;gap:0 9mm;margin-top:10px}
section{margin-top:12px;break-inside:avoid-page}h2{font-size:10pt;text-transform:uppercase;letter-spacing:.09em;color:#C8102E;margin:0 0 6px;padding-bottom:3px;border-bottom:1px solid #F1C9CF}
p{margin:0 0 6px}ul{margin:4px 0 0;padding-left:16px}li{margin:2px 0}
.chips{display:flex;flex-wrap:wrap;gap:4px}.chips span{background:#F3F6FA;border:1px solid #E1E8F0;border-radius:4px;padding:2px 7px;font-size:9pt}
.kv{display:grid;grid-template-columns:auto 1fr;gap:3px 8px;font-size:9.5pt}.kv dt{color:#5B6B82}.kv dd{margin:0;font-weight:600}
.yl{display:flex;flex-direction:column;gap:4px;font-size:9.5pt}.yi{display:flex;gap:8px}.yr{flex:none;width:10mm;color:#C8102E;font-weight:700}
.tl{display:flex;flex-direction:column;gap:8px}.ti{display:flex;gap:10px;break-inside:avoid}.td{flex:none;width:27mm;font-size:8.5pt;color:#5B6B82}.tb{flex:1}
.mu{font-size:8.8pt;color:#5B6B82}.rep{font-size:9pt;margin-top:2px;font-style:italic}.mono{font-family:Consolas,monospace}
.ev{margin-top:6px;font-size:9.5pt}
footer{margin-top:16px;padding-top:6px;border-top:1px solid #E3E8EF;font-size:8pt;color:#8A97AA;display:flex;justify-content:space-between}
@media screen{body{background:#EEF2F7;padding:18px}.page{background:#fff;padding:14mm;box-shadow:0 6px 24px -10px rgba(0,0,0,.3)}}
@media print{.noprint{display:none}}
</style></head><body><div class="page">
<header>${photo}<div><h1>${e(m.name)}</h1><div class="role">${e(m.role)} · ${e(m.level || "")}${X.position && X.position.toLowerCase() !== String(m.level || "").toLowerCase() ? ` · ${e(X.position)}` : ""}</div><div class="ct">${contact}</div></div><div class="brand">ROSTER WASH<br>PALANG MERAH INDONESIA</div></header>
${sec("Ringkasan profil", `<p>${e(d.summary)}</p>`)}
<div class="grid"><div>
${sec("Kompetensi inti WASH", chips(d.comp))}
${sec("Data diri", `<dl class="kv">${[["Kategori", m.level], ["Posisi di PMI", X.position], ["Asal markas", m.chapter], ["Provinsi", m.province], ["No. MIS", m.mis], ["Pengalaman", X.experience], ["Ketersediaan", (MSTAT[m.status] || [m.status])[0]]].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${e(v)}</dd>`).join("")}</dl>`)}
${sec("Pendidikan", X.education || X.study ? `<p><b>${e(X.education || "")}</b>${X.study ? `<br>${e(X.study)}` : ""}</p>` : "")}
${sec("Keahlian tambahan", chips(d.skillsExtra.concat(d.otherSkills)))}
${sec("Bahasa", m.lang ? chips(cvSplit(m.lang)) : "")}
</div><div>
${sec("Riwayat penugasan Roster WASH PMI", asgHTML)}
${sec("Pengalaman lapangan & aktivitas", fieldHTML)}
${sec("Pelatihan", list(d.trainings))}
${sec("Sertifikasi", list(d.certs))}
${sec("Kontribusi pada kegiatan", X.contribution ? `<p>${e(X.contribution)}</p>` : "")}
</div></div>
<footer><span>Disusun otomatis dari data Roster WASH PMI · ${e(fmtLong(today()))}</span><span>${e(m.name)}</span></footer>
</div></body></html>`;
}

function cvAllowed(mid) { return (S.isAdmin && !memberView()) || (S.uid && mid === S.uid); }
function cvModal(mid) {
  const m0 = S.members[mid]; if (!m0) return; if (!cvAllowed(mid)) return toast("CV hanya bisa dibuka oleh admin atau pemilik profil.");
  const m = Object.assign({ id: mid }, m0), html = cvHTML(m); S.cvFor = mid;
  openModal("CV · " + m.name, `<p class="muted" style="font-size:.84rem;margin:0">Disusun otomatis dari profil, isian Google Form, dan riwayat penugasan. Pilih <b>Simpan sebagai PDF</b> pada jendela cetak untuk membuat file PDF. Unduh versi Word bila ingin menyunting.</p>
    <iframe id="cvframe" title="Pratinjau CV" style="width:100%;height:68vh;border:1px solid var(--line);border-radius:12px;background:#EEF2F7"></iframe>`,
    `<button class="btn" data-act="cv-doc" data-m="${mid}" style="margin-right:auto">${I.dl}Unduh Word (.doc)</button><button class="btn" data-act="close">Tutup</button><button class="btn primary" data-act="cv-print">Cetak / Simpan PDF</button>`, true);
  const f = document.getElementById("cvframe"); if (f) f.srcdoc = html;
}
async function cvDoc(mid) {
  const m0 = S.members[mid]; if (!m0 || !cvAllowed(mid)) return;
  const html = cvHTML(Object.assign({ id: mid }, m0)).replace("<html lang=\"id\">", '<html lang="id" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">');
  const name = `CV-${String(m0.name || "anggota").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")}.doc`;
  if (!S.downloads) return toast("Unduhan tidak tersedia di tampilan ini.");
  try { await S.downloads.save({ filename: name, data: new Blob(["﻿" + html], { type: "application/msword" }) }); toast("CV diunduh"); } catch (e) { if (e && e.code !== "declined") toast("CV tidak bisa diunduh di sini."); }
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return; const a = b.dataset.act; if (!a.startsWith("cv-")) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (a === "cv-open") cvModal(b.dataset.m);
  else if (a === "cv-doc") cvDoc(b.dataset.m);
  else if (a === "cv-print") { const f = document.getElementById("cvframe"); try { f.contentWindow.focus(); f.contentWindow.print(); } catch (err) { toast("Gunakan Ctrl+P untuk mencetak."); } }
}, true);
