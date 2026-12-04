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

const CVI = {
  brief: '<path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 13h18"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  book: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1z"/><path d="M12 6v13"/>',
  award: '<circle cx="12" cy="9" r="5"/><path d="M8.5 13 7 21l5-3 5 3-1.5-8"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  heart: '<path d="M12 20s-7-4.5-9-9a4.5 4.5 0 0 1 9-3 4.5 4.5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>',
};
const cvIco = k => `<span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${CVI[k]}</svg></span>`;
// Tingkat kemampuan dari bukti yang tercatat (bukan angka karangan).
function cvSkillLevels(m, d) {
  const ev = [].concat(d.w.resp, d.w.teach, d.w.train, d.w.act, d.trainings.map(x => x.t), d.certs.map(x => x.t)).join("\n").toLowerCase();
  const roster = d.asg.map(x => (x.a.role + " " + x.a.title).toLowerCase()).join("\n");
  return d.comp.slice(0, 9).map(c => {
    const words = c.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 3 && !["layanan", "situasi", "darurat", "penugasan", "kegiatan", "bencana"].includes(w));
    const hits = words.length ? ev.split("\n").filter(l => words.some(w => l.includes(w))).length : 0;
    let lv = 1 + (c === m.role ? 1 : 0) + Math.min(2, hits) + (words.some(w => roster.includes(w)) ? 1 : 0);
    if (/respon layanan wash/i.test(c)) lv = 1 + Math.min(3, d.w.resp.length); if (/fasilitasi & pelatihan wash/i.test(c)) lv = 1 + Math.min(3, d.w.teach.length);
    lv = Math.max(1, Math.min(4, lv)); return { c, lv, label: ["Dasar", "Menengah", "Mahir", "Ahli"][lv - 1], pct: [38, 60, 80, 96][lv - 1] };
  });
}
function cvTimeline(d) {
  const items = d.asg.map(({ a, c, rep }) => ({ t: a.role, sub: `${a.title} · ${a.location}`, when: `${fmt(a.start)} – ${fmt(endOf(a))}`, y: +String(a.start).slice(0, 4), pts: [`${KINDS[kindOf(a)]}${a.emergency ? " · " + a.emergency : ""} · ${a.dur} hari · No. kartu ${c.cardNo || a.code}`].concat(rep && rep.summary ? [rep.summary] : []), roster: true }));
  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ""), seen = new Set();
  const addLine = x => { x = String(x || "").trim(); const k = norm(x).slice(0, 60); if (!x || seen.has(k)) return; seen.add(k);
    const [head, ...rest] = x.split(/\s+[—–-]\s+/), y = cvYear(x), sub = rest.join(" — ");
    items.push({ t: head.length > 90 ? head.slice(0, 88) + "…" : head, sub, when: y && !sub.includes(String(y)) && !head.includes(String(y)) ? String(y) : "", y: y || 0, pts: [] }); };
  String(d.X.field_history || "").split(/\n+/).forEach(addLine);
  d.field.slice(0, 6).forEach(addLine);
  return items.sort((a, b) => (b.roster - a.roster) || (b.y - a.y)).slice(0, 9);
}
async function cvHTML(m) {
  const d = cvData(m), X = d.X, e = esc;
  const parts = String(m.name || "").trim().split(/\s+/);
  const lvl = cvSkillLevels(m, d), tl = cvTimeline(d);
  const role2 = [m.role, m.level].filter(Boolean).join(" · ");
  let qr = "";
  try { qr = await QRCode.toDataURL(`MECARD:N:${String(m.name || "").replace(/[;:,]/g, " ")};${m.phone ? "TEL:+" + waNum(m.phone) + ";" : ""}${m.email ? "EMAIL:" + m.email + ";" : ""}NOTE:Roster WASH PMI;;`, { margin: 1, width: 240, color: { dark: "#13233A", light: "#ffffff" } }); } catch (err) { }
  const photo = m.photo ? `<img src="${e(m.photo)}" alt="">` : `<div class="ini">${e(initials(m.name || "?"))}</div>`;
  const card = (ico, title, body, cls) => body ? `<section class="card ${cls || ""}"><h2>${cvIco(ico)}<span>${title}</span></h2>${body}</section>` : "";
  const tlHTML = tl.length ? `<div class="tl">${tl.map(it => `<div class="ti"><b>${e(it.t)}</b>${it.sub || it.when ? `<div class="red">${e(it.sub)}${it.sub && it.when ? " | " : ""}${e(it.when)}</div>` : ""}${it.pts.length ? `<ul>${it.pts.map(p => `<li>${e(p)}</li>`).join("")}</ul>` : ""}</div>`).join("")}</div>` : "";
  const eduHTML = X.education || X.study ? `<div class="edu"><b class="red">${e(X.education || "Pendidikan")}</b><div>${e(X.study || "")}</div></div>` : "";
  const trHTML = d.trainings.length ? `<div class="grid2">${d.trainings.slice(0, 12).map(it => `<div class="ci"><b>${e(it.t.replace(/\s*\b(19|20)\d{2}\b.*$/, "") || it.t)}</b><span>${it.y || ""}</span></div>`).join("")}</div>` : "";
  const ceHTML = d.certs.length ? `<div class="grid2">${d.certs.slice(0, 10).map(it => `<div class="ci"><b>${e(it.t.replace(/\s*\b(19|20)\d{2}\b.*$/, "") || it.t)}</b><span>${e((String(it.t).match(/\b(19|20)\d{2}(\s*[–-]\s*(19|20)\d{2})?\b/) || [""])[0])}</span></div>`).join("")}</div>` : "";
  const contact = [m.phone ? `<div>+${e(waNum(m.phone))}</div>` : "", m.email ? `<div>${e(m.email)}</div>` : "", m.chapter ? `<div>${e(m.chapter)}</div>` : "", m.province ? `<div>${e(m.province)}</div>` : "", m.mis ? `<div>No. MIS (SIAMO): <b>${e(m.mis)}</b></div>` : "", X.position ? `<div>${e(X.position)}</div>` : ""].join("");
  const skills = lvl.length ? `<div class="sk">${lvl.map(s => `<div class="sr"><span class="sn">${e(s.c)}</span><span class="bar"><i style="width:${s.pct}%"></i></span><span class="sl">${s.label}</span></div>`).join("")}</div><p class="fine">Tingkat diperkirakan dari bukti pengalaman, pelatihan, dan penugasan yang tercatat.</p>` : "";
  const langs = cvSplit(m.lang);
  const langHTML = langs.length ? `<div class="lg">${langs.map(l => `<div><span class="dot"></span>${e(l)}</div>`).join("")}</div>` : "";
  const extra = d.skillsExtra.concat(d.otherSkills);
  const extraHTML = extra.length ? `<div class="chips">${extra.map(x => `<span>${e(x)}</span>`).join("")}</div>` : "";
  const act = X.activity || X.contribution ? `${X.activity ? `<p>${e(X.activity)}</p>` : ""}${X.contribution ? `<p class="mu">${e(X.contribution)}</p>` : ""}` : "";
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>CV ${e(m.name)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Public+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
@page{size:A4;margin:12mm 0 10mm}@page :first{margin:0 0 10mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:9.4pt/1.45 "Public Sans","Segoe UI",Arial,sans-serif;color:#1B1F2A;background:#EEF0F4}
.page{width:210mm;min-height:297mm;margin:0 auto;position:relative;overflow:hidden;background:#fff;padding:12mm 11mm 10mm}
.page::before{content:"";position:absolute;right:-30mm;top:-20mm;width:150mm;height:150mm;border-radius:50%;background:radial-gradient(circle,rgba(200,16,46,.22),rgba(200,16,46,.06) 55%,transparent 70%);filter:blur(4px)}
.page::after{content:"";position:absolute;left:-40mm;top:95mm;width:120mm;height:120mm;border-radius:50%;background:radial-gradient(circle,rgba(200,16,46,.10),transparent 65%)}
.z{position:relative;z-index:1}
.hero{display:grid;grid-template-columns:1fr 66mm;gap:6mm;align-items:start;min-height:96mm}
.pill{display:inline-flex;align-items:center;gap:6px;background:#fff;border-radius:99px;padding:4px 12px;font:700 8pt "Public Sans";letter-spacing:.06em;color:#B5121B;box-shadow:0 2px 8px rgba(200,16,46,.15)}
.pill i{width:7px;height:7px;border-radius:50%;background:#C8102E}
.big{font:700 44pt/0.92 Oswald,"Arial Narrow",Impact,sans-serif;letter-spacing:-.01em;margin:5mm 0 0;color:#1B1F2A;text-transform:uppercase}
.big.red{color:#C8102E;font-size:54pt}
.nm{display:flex;gap:3mm;margin-top:5mm;align-items:stretch}.nm .acc{width:2.2mm;border-radius:2mm;background:#C8102E;flex:none}
.nm h1{margin:0;font:600 22pt/1.05 Oswald,"Arial Narrow",sans-serif;text-transform:uppercase;letter-spacing:.01em}
.nm .rl{font:600 11pt Oswald,"Arial Narrow",sans-serif;color:#C8102E;text-transform:uppercase;margin-top:1mm}
.sum{margin:4mm 0 0;font-size:9pt;color:#3A4152;text-align:justify}
.ph{position:relative;margin-top:2mm}
.ph img,.ph .ini{width:66mm;height:86mm;object-fit:cover;border-radius:6mm;display:block;box-shadow:0 10px 30px -12px rgba(120,10,25,.55);border:3px solid #fff}
.ph .ini{display:grid;place-items:center;background:linear-gradient(140deg,#FDECEE,#F6C9D0);color:#C8102E;font:700 40pt Oswald,sans-serif}
.dia{position:absolute;width:9mm;height:9mm;transform:rotate(45deg);background:#C8102E;opacity:.9;border-radius:1mm}
.dia.a{left:-7mm;top:30mm}.dia.b{left:-3mm;top:36mm;width:5mm;height:5mm;opacity:.55}.dia.c{right:-5mm;bottom:10mm;width:12mm;height:12mm;opacity:.75}.dia.d{right:3mm;bottom:4mm;width:6mm;height:6mm;opacity:.45}
.cols{display:grid;grid-template-columns:1fr 70mm;gap:5mm;margin-top:5mm}
.col{display:flex;flex-direction:column;gap:4mm}
.card{background:rgba(255,255,255,.92);border:1px solid #F1D5DA;border-radius:4mm;padding:4mm 4.5mm;box-shadow:0 4px 14px -8px rgba(120,10,25,.25);break-inside:avoid}
.card h2{display:flex;align-items:center;gap:2.5mm;margin:0 0 3mm;font:600 12pt Oswald,"Arial Narrow",sans-serif;letter-spacing:.06em;text-transform:uppercase}
.ic{width:7mm;height:7mm;border-radius:1.6mm;background:#C8102E;display:grid;place-items:center;flex:none}.ic svg{width:4.4mm;height:4.4mm}
.red{color:#C8102E;font-weight:700;font-size:8.6pt}
.tl{position:relative;padding-left:5mm;display:flex;flex-direction:column;gap:3mm}
.tl::before{content:"";position:absolute;left:1.2mm;top:1.5mm;bottom:1.5mm;width:.5mm;background:#F2B9C2}
.ti{position:relative}.ti::before{content:"";position:absolute;left:-5mm;top:1mm;width:2.8mm;height:2.8mm;border-radius:50%;background:#C8102E;box-shadow:0 0 0 1mm #FDE3E7}
.ti b{font-size:9.6pt}.ti ul{margin:1mm 0 0;padding-left:4mm}.ti li{margin:.6mm 0;font-size:8.8pt;color:#3A4152}
.edu b{display:block;font-size:9.4pt}.edu div{font-size:9pt;color:#3A4152}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:2.4mm 5mm}.ci b{display:block;font-size:8.8pt;color:#C8102E;line-height:1.3}.ci span{font-size:8.2pt;color:#5B6273}
.ct div{font-size:9pt;margin:.6mm 0;color:#2A3040;overflow-wrap:anywhere}
.sk{display:flex;flex-direction:column;gap:2mm}.sr{display:grid;grid-template-columns:1fr 18mm 13mm;align-items:center;gap:2mm;font-size:8.6pt}
.sn{line-height:1.25}.bar{height:2mm;border-radius:2mm;background:#FBE3E7;overflow:hidden}.bar i{display:block;height:100%;border-radius:2mm;background:linear-gradient(90deg,#E0475E,#B5121B)}.sl{font-weight:700;font-size:7.8pt;color:#B5121B;text-align:right}
.fine{margin:2.5mm 0 0;font-size:7pt;color:#8A90A0}
.lg div{display:flex;align-items:center;gap:2mm;font-size:9pt;margin:1mm 0}.dot{width:2.2mm;height:2.2mm;border-radius:50%;background:#C8102E}
.chips{display:flex;flex-wrap:wrap;gap:1.5mm}.chips span{background:#FDECEE;color:#9E0F25;border-radius:1.5mm;padding:.8mm 2.4mm;font-size:8.2pt;font-weight:600}
p{margin:0 0 2mm}.mu{color:#3A4152;font-size:8.8pt;text-align:justify}
.cta{background:linear-gradient(135deg,#C8102E,#8E0B1F);color:#fff;border-radius:4mm;padding:4mm;display:flex;gap:3mm;align-items:center;break-inside:avoid}
.cta h3{margin:0 0 1mm;font:600 12pt Oswald,"Arial Narrow",sans-serif;letter-spacing:.05em;text-transform:uppercase}.cta p{margin:0;font-size:8pt;opacity:.92}
.cta img{width:21mm;height:21mm;border-radius:2mm;background:#fff;padding:1mm;flex:none}
.foot{margin-top:4mm;font-size:7.4pt;color:#8A90A0;display:flex;justify-content:space-between}
@media screen{body{padding:14px}.page{box-shadow:0 8px 30px -12px rgba(0,0,0,.35)}}
@media print{body{background:#fff}.page{min-height:0;width:auto}}
</style></head><body><div class="page"><div class="z">
<div class="hero"><div>
  <span class="pill"><i></i>ROSTER WASH · PALANG MERAH INDONESIA</span>
  <div class="big">Curriculum</div><div class="big red">Vitae</div>
  <div class="nm"><span class="acc"></span><div><h1>${e(m.name)}</h1><div class="rl">${e(role2)}</div></div></div>
  <p class="sum">${e(d.summary)}</p>
</div><div class="ph">${photo}<span class="dia a"></span><span class="dia b"></span><span class="dia c"></span><span class="dia d"></span></div></div>
<div class="cols"><div class="col">
  ${card("brief", "Pengalaman", tlHTML)}
  ${card("cap", "Pendidikan", eduHTML)}
  ${card("book", "Pelatihan", trHTML)}
  ${card("award", "Sertifikasi", ceHTML)}
  ${card("heart", "Aktivitas & kontribusi", act)}
</div><div class="col">
  ${card("phone", "Kontak", contact ? `<div class="ct">${contact}</div>` : "")}
  ${card("star", "Kemampuan", skills)}
  ${card("globe", "Bahasa", langHTML)}
  ${card("brief", "Keahlian lain", extraHTML)}
  ${qr ? `<div class="cta"><div><h3>Hubungi saya</h3><p>Pindai untuk menyimpan kontak${m.phone ? " WhatsApp" : ""}${m.email ? " dan email" : ""}.</p></div><img src="${qr}" alt="Kode QR kontak"></div>` : ""}
</div></div>
<div class="foot"><span>Disusun otomatis dari data Roster WASH PMI · ${e(fmtLong(today()))}</span><span>${e(m.name)}</span></div>
</div></div></body></html>`;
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
