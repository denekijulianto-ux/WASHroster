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
  const X = mx(m), w = washProfile(m), asg = assignmentsOf(m.id).map(({ a, c }) => ({ a, c, rep: (m.reports || {})[a.id] }));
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
  sum.push(`${String(m.level || "Anggota").replace(/\s*\bPMI\b\s*/g, " ").trim() || "Anggota"} Palang Merah Indonesia${X.position && X.position.toLowerCase() !== String(m.level || "").toLowerCase() ? ` (${X.position})` : ""}${from ? ` dari ${from}` : ""} dengan spesialisasi WASH bidang ${m.role}.`);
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

// Pengalaman mobilisasi bersama PMI, dikelompokkan: bencana / non bencana.
const CV_DIS = /(bencana|gempa|banjir|tsunami|erupsi|longsor|kekeringan|kebakaran|pengungsi|posko|tanggap darurat|\btdb\b|respon|wabah|covid|pandemi|huntara|darurat|siklon|angin puting)/i;
function cvMobilisasi(d) {
  const bencana = [], non = [], seen = new Set(), norm = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "");
  d.asg.forEach(({ a, c, rep }) => {
    const it = { t: a.role, sub: [a.title, a.location].filter(Boolean).join(" · "), when: `${fmt(a.start)} – ${fmt(endOf(a))}`, y: +String(a.start).slice(0, 4),
      pts: [`${a.emergency || KINDS[kindOf(a)]} · ${a.dur} hari · No. kartu ${c.cardNo || a.code}`].concat(rep && rep.summary ? [rep.summary] : []), roster: 1 };
    seen.add(norm(a.role + a.title)); (kindOf(a) === "bencana" ? bencana : non).push(it);
  });
  const addLine = x => { x = String(x || "").trim(); const k = norm(x).slice(0, 70); if (!x || x.length < 4 || seen.has(k)) return; seen.add(k);
    const [head, ...rest] = x.split(/\s+[—–]\s+|\s+-\s+/), y = cvYear(x), sub = rest.join(" — ");
    const it = { t: head, sub, when: y && !x.includes(String(y)) ? String(y) : "", y: y || 0, pts: [], roster: 0 };
    (CV_DIS.test(x) ? bencana : non).push(it); };
  String(d.X.field_history || "").split(/\n+/).forEach(addLine);
  d.field.forEach(addLine);
  const ord = (a, b) => (b.roster - a.roster) || (b.y - a.y);
  return { bencana: bencana.sort(ord), non: non.sort(ord) };
}
const cvStripYear = t => String(t).replace(/[\s,–-]*\(?\b(19|20)\d{2}(\s*[–-]\s*(19|20)\d{2})?\)?\s*$/, "").trim() || String(t);
const cvYears = t => (String(t).match(/\b(19|20)\d{2}(\s*[–-]\s*(19|20)\d{2})?\)?\s*$/) || [""])[0].replace(/\)$/, "").trim();
async function cvHTML(m) {
  // Format satu kolom: foto + nama + kontak di atas, lalu bagian bertajuk dengan garis bawah.
  const d = cvData(m), X = d.X, e = esc, mob = cvMobilisasi(d);
  const role2 = [m.role ? "Spesialis WASH · " + m.role : "", m.level].filter(Boolean).join(" · ");
  const photo = m.photo ? `<img class="ph" src="${e(m.photo)}" alt="">` : `<div class="ph ini">${e(initials(m.name || "?"))}</div>`;
  const sec = (title, body) => body ? `<section class="card"><h2>${title}</h2>${body}</section>` : "";
  const row = (k, v) => v ? `<tr><td>${k}</td><td>${v}</td></tr>` : "";
  const contact = [row("Telepon/WA", m.phone ? "+" + e(waNum(m.phone)) : ""), row("Email", e(m.email || "")),
    row("Markas PMI", e([m.chapter, m.province].filter(Boolean).join(", "))), row("No. MIS", e(m.mis || ""))].join("");
  const entry = (title, when, pts, sub) => `<div class="en"><div class="eh"><b>${title}</b>${when ? `<span>${e(when)}</span>` : ""}</div>${sub ? `<div class="sub">${e(sub)}</div>` : ""}${pts && pts.length ? `<ul>${pts.map(p => `<li>${e(p)}</li>`).join("")}</ul>` : ""}</div>`;
  const mobList = list => list.map(it => entry(e(it.t), it.when, it.pts, it.sub)).join("");
  const mobHTML = (mob.bencana.length ? `<h3>Bencana</h3>${mobList(mob.bencana)}` : "") + (mob.non.length ? `<h3>Non bencana (pelatihan, workshop, kegiatan lain)</h3>${mobList(mob.non)}` : "");
  const posPts = [X.activity, X.contribution].filter(Boolean);
  const posHTML = X.position || posPts.length ? entry(e([X.position || m.level || "Anggota", "Palang Merah Indonesia" + (m.chapter ? " " + m.chapter : "")].join(", ")), X.experience ? "Pengalaman " + X.experience : "", posPts) : "";
  const eduHTML = X.education || X.study ? entry(e([X.education, X.study].filter(Boolean).join(" — ")), "", []) : "";
  const yl = list => list.length ? `<ul class="yl">${list.map(it => { const yr = cvYears(it.t); return `<li><span>${e(yr ? cvStripYear(it.t) : it.t)}</span><span class="yr">${e(yr || (it.y || ""))}</span></li>`; }).join("")}</ul>` : "";
  const langs = cvSplit(m.lang), extra = d.skillsExtra.concat(d.otherSkills);
  const info = [d.comp.length ? `<li><b>Kemampuan WASH:</b> ${e(d.comp.join(", "))}</li>` : "", extra.length ? `<li><b>Keahlian lain:</b> ${e(extra.join(", "))}</li>` : "",
    langs.length ? `<li><b>Bahasa:</b> ${e(langs.join(", "))}</li>` : "", d.certs.length ? `<li><b>Sertifikasi:</b> ${e(d.certs.map(x => x.t).join(", "))}</li>` : ""].join("");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Daftar Riwayat Hidup ${e(m.name)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" rel="stylesheet">
<style>
@page{size:A4;margin:12mm 0 10mm}@page :first{margin:0 0 10mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:8.9pt/1.5 Poppins,"Segoe UI",Arial,sans-serif;color:#2A2D34;background:#EEF0F4}
.page{width:210mm;min-height:297mm;margin:0 auto;background:#fff;padding:12mm 15mm 9mm}
.hd{display:grid;grid-template-columns:40mm 1fr;gap:9mm;align-items:start;margin-bottom:6mm}
.ph{width:40mm;height:47mm;object-fit:cover;display:block;background:#F3F4F7}
.ph.ini{display:grid;place-items:center;color:#C8102E;font:700 30pt Poppins,sans-serif;background:#FBE9EC}
.doc{font-size:7.6pt;font-weight:600;letter-spacing:.14em;color:#8A8F9C;text-transform:uppercase;margin-top:1mm}
h1{margin:1mm 0 0;font:700 24pt/1.1 Poppins,sans-serif;color:#B5121B;text-transform:uppercase;letter-spacing:.02em;overflow-wrap:anywhere}
.rl{font-style:italic;font-size:11pt;color:#3A3F4A;margin-top:.5mm}
.ct{margin-top:4mm;border-collapse:collapse;font-size:8.9pt}.ct td{padding:.3mm 0;vertical-align:top}.ct td:first-child{width:27mm;color:#3A3F4A}
.card{margin:0 0 4.5mm}
h2{margin:0 0 2mm;padding-bottom:1mm;border-bottom:.35mm solid #E3C7CC;font:700 10.5pt Poppins,sans-serif;color:#B5121B;text-transform:uppercase;letter-spacing:.03em;break-after:avoid}
h3{margin:2.4mm 0 1mm;font:600 8.4pt Poppins,sans-serif;color:#8A8F9C;text-transform:uppercase;letter-spacing:.06em}
p{margin:0;text-align:justify}
.en{margin:0 0 2.2mm;break-inside:avoid}.eh{display:flex;justify-content:space-between;gap:4mm}.eh b{font-weight:600;overflow-wrap:anywhere}.eh span{font-weight:600;white-space:nowrap;flex:none}
.sub{color:#5A5F6B;font-size:8.6pt}
ul{margin:.6mm 0 0;padding-left:5mm}li{margin:.25mm 0}
.yl li span{display:inline}.yl li{display:list-item}.yl li .yr{float:right;font-weight:600;margin-left:4mm}
.foot{margin-top:3mm;font-size:7.2pt;color:#9A9FAA;display:flex;justify-content:space-between;border-top:.25mm solid #EEE;padding-top:1.5mm}
@media screen{body{padding:14px}.page{box-shadow:0 8px 30px -12px rgba(0,0,0,.35)}}
@media print{body{background:#fff}.page{min-height:0;width:auto}}
</style></head><body><div class="page">
<div class="hd">${photo}<div>
  <div class="doc">Daftar Riwayat Hidup · Roster WASH PMI</div>
  <h1>${e(m.name)}</h1><div class="rl">${e(role2)}</div>
  ${contact ? `<table class="ct">${contact}</table>` : ""}
</div></div>
${sec("Ringkasan", `<p>${e(d.summary)}</p>`)}
${sec("Pengalaman mobilisasi bersama PMI", mobHTML)}
${sec("Posisi & aktivitas di PMI", posHTML)}
${sec("Pendidikan", eduHTML)}
${sec("Pelatihan", yl(d.trainings))}
${sec("Informasi tambahan", info ? `<ul>${info}</ul>` : "")}
<div class="foot"><span>Disusun otomatis dari data Roster WASH PMI · ${e(fmtLong(today()))}</span><span>${e(m.name)}</span></div>
</div>
<script>
// Bila isi hanya sedikit melebihi satu halaman A4, perkecil proporsional agar muat satu halaman.
(function(){var A4=276*96/25.4;function fit(){var p=document.querySelector(".page");if(!p)return;p.style.zoom=1;var h=p.scrollHeight;p.style.zoom=(h>A4&&h<A4*1.3)?((A4-4)/h).toFixed(4):1;}
window.addEventListener("load",fit);window.addEventListener("beforeprint",fit);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);fit();})();
</script></body></html>`;
}

function cvAllowed(mid) { return (S.isAdmin && !memberView()) || (S.uid && mid === S.uid); }
async function cvModal(mid) {
  const m0 = S.members[mid]; if (!m0) return; if (!cvAllowed(mid)) return toast("CV hanya bisa dibuka oleh admin atau pemilik profil.");
  const m = Object.assign({ id: mid }, m0), html = await cvHTML(m); S.cvFor = mid;
  openModal("CV · " + m.name, `<p class="muted" style="font-size:.84rem;margin:0">Disusun otomatis dari profil, isian Google Form, dan riwayat penugasan. Pilih <b>Simpan sebagai PDF</b> pada jendela cetak untuk membuat file PDF. Unduh versi Word bila ingin menyunting.</p>
    <iframe id="cvframe" title="Pratinjau CV" style="width:100%;height:68vh;border:1px solid var(--line);border-radius:12px;background:#EEF2F7"></iframe>`,
    `<button class="btn" data-act="cv-doc" data-m="${mid}" style="margin-right:auto">${I.dl}Unduh Word (.doc)</button><button class="btn" data-act="close">Tutup</button><button class="btn primary" data-act="cv-print">Cetak / Simpan PDF</button>`, true);
  const f = document.getElementById("cvframe"); if (f) f.srcdoc = html;
}
async function cvDoc(mid) {
  const m0 = S.members[mid]; if (!m0 || !cvAllowed(mid)) return;
  const html = (await cvHTML(Object.assign({ id: mid }, m0))).replace("<html lang=\"id\">", '<html lang="id" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">');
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
