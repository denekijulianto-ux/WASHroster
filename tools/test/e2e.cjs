// UI test against the mock backend. Usage: MOCK=1 npx vite --port 5179 & node tools/test/e2e.cjs
const { chromium } = require("playwright");
const URL = process.env.APP_URL || "http://localhost:5179/";
const OUT = process.env.SHOTS || "/tmp";
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  p.on("pageerror", e => errs.push("pageerror: " + e.message));
  p.on("console", m => { if (m.type() === "error" && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
  const step = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { console.log("FAIL", name, "-", e.message.split("\n")[0]); errs.push(name); } };
  const shot = n => p.screenshot({ path: `${OUT}/e2e-${n}.png` });
  const t = new Date().toISOString().slice(0, 10);
  // Edge Function stand-in: activation with email + WA (mirrors supabase/functions/member-login)
  await p.route("**/functions/v1/member-login", async r => {
    const b = JSON.parse(r.request().postData() || "{}");
    const st = await p.evaluate(e => { const m = window.__mockdb.members.find(x => x.email === e); return m ? { phone: m.phone, pw: m.has_password } : null; }, b.email);
    const core = x => { let d = String(x || "").replace(/\D/g, ""); if (d.startsWith("62")) d = d.slice(2); if (d.startsWith("0")) d = d.slice(1); return d; };
    const res = !st ? [404, { error: "not_registered" }] : st.pw ? [409, { error: "password_required" }] : core(st.phone) !== core(b.phone) ? [401, { error: "phone_mismatch" }] : [200, { token_hash: "th:" + b.email }];
    r.fulfill({ status: res[0], contentType: "application/json", body: JSON.stringify(res[1]) });
  });
  const sent = []; let gmailOff = false;
  await p.route("**/functions/v1/broadcast", async r => {
    const b = JSON.parse(r.request().postData() || "{}");
    if (b.mode === "status") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ channels: { email: !gmailOff, wa: false } }) });
    sent.push(b);
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, recipients: 3, email_sent: 3, email_error: null, wa_sent: 0, wa_error: null, channels: { email: true, wa: false } }) });
  });
  const srcCalls = [];
  await p.route("**/functions/v1/sheet-sync", async r => {
    const b = JSON.parse(r.request().postData() || "{}"); srcCalls.push(b);
    if (b.mode === "test") {
      if (!/docs\.google\.com\/spreadsheets/.test(b.url || "")) return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "Link bukan link Google Spreadsheet." }) });
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, headers: ["Timestamp", "Email Address", "Nama lengkap"], rows: 1, preview: [{ name: "Rina Sheet", email: "rina@contoh.id", phone: "0812", role: "Kualitas Air", province: "Bali", mis: "MIS-1" }] }) });
    }
    await p.evaluate(() => { const db = window.__mockdb; if (!db.members.find(m => m.email === "rina@contoh.id")) db.members.push({ id: crypto.randomUUID(), user_id: null, email: "rina@contoh.id", name: "Rina Sheet", phone: "0812", role: "Kualitas Air", level: "Relawan (KSR/TSR)", province: "Bali", chapter: "", skills: "", lang: "", mis: "MIS-1", status: "tersedia", photo: "", source: "form", sheet_sig: null, has_password: false, created_at: new Date().toISOString() });
      const s = db.settings.find(x => x.key === "sheet_source"); if (s) s.value = Object.assign({}, s.value, { last_at: new Date().toISOString(), last_result: { new: 1, updated: 0, filled: 0, unchanged: 0, errors: 0 } }); });
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, new: 1, updated: 0, filled: 0, unchanged: 0, errors: 0, rows: 1 }) });
  });
  await p.route("**/functions/v1/cv-parse", async r => {
    const b = JSON.parse(r.request().postData() || "{}");
    const txt = Buffer.from(b.data || "", "base64").toString();
    if (!/Pelatihan/.test(txt)) return r.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: "empty_text" }) });
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, mode: "basic", fields: { name: "Biasa Saja, S.T.", email: "", phone: "", province: "Bali", chapter: "PMI Kab. Badung", mis: "5103001", position: "Staf Bidang PB", level: "Staf PMI", role: "Kualitas Air",
      education: "S1", study: "Teknik Lingkungan, Universitas Udayana", experience: "7 tahun (sejak 2019)", trainings: ["Pelatihan Kualitas Air Darurat 2022", "TOT WASH 2023"], certs: ["BNSP Fasilitator 2024"], skills_extra: ["Logistik"], languages: ["Indonesia", "Inggris"],
      wants: "Kualitas Air", confident: "Uji kualitas air, Distribusi air bersih", activity: "Staf PMI Kab. Badung, mengelola unit pengolahan air.", contribution: "Mengoperasikan WTU saat gempa Lombok 2018 dan melatih relawan uji kualitas air.", field_history: ["Operator WTU — Respon Gempa Lombok, NTB 2018", "Uji kualitas air — Banjir Bali 2021"] } }) });
  });
  const login = async (email, pw) => { await p.fill("#lmail", email); await p.fill("#lpw", pw); await p.click("#pwform button[type=submit]"); };
  const logout = async () => { await p.click("[data-act=logout]"); await p.waitForSelector("#pwform"); };

  await p.goto(URL); await p.waitForTimeout(600);
  await p.evaluate(() => ["Hapus Satu", "Hapus Dua"].forEach((n, i) => window.__mockdb.members.push({ id: crypto.randomUUID(), user_id: null, email: "hapus" + i + "@contoh.id", name: n, phone: "08120000000" + i, role: "Kualitas Air", level: "Relawan (KSR/TSR)", province: "Bali", chapter: "", skills: "", lang: "", status: "tersedia", photo: "", source: "form", sheet_sig: null, has_password: false, created_at: new Date().toISOString() })));
  await step("login page (email + password) shown when signed out", async () => { await p.waitForSelector("#pwform"); });
  await shot("01-login");
  await step("admin logs in with email + password", async () => {
    await login("admin@pmi.id", "salah"); await p.waitForSelector("text=Email atau password salah");
    await login("admin@pmi.id", "rahasia123"); await p.waitForSelector("text=Mode admin", { timeout: 4000 });
  });
  await step("admin creates an alert", async () => {
    await p.click("#tbar [data-act=new-alert]");
    await p.fill("#atitle", "Tanggap Darurat Banjir Demak"); await p.selectOption("#arole", "Promosi Kebersihan");
    await p.fill("#aloc", "Kec. Karanganyar, Demak"); await p.fill("#astart", t); await p.fill("#adead", t); await p.fill("#aslots", "2");
    await p.click("[data-act=save-alert]"); await p.waitForTimeout(800);
    if (!(await p.locator("text=WASH-").count())) throw new Error("alert code not visible");
  });
  await step("after creating, 'send alert to all members' opens; email sends, WA shown as not active", async () => {
    await p.waitForSelector("text=Kirim alert ke anggota", { timeout: 4000 });
    const wh = await p.getAttribute("#wagshare", "href"); if (!/^https:\/\/wa\.me\/\?text=.*ALERT%20PENUGASAN/.test(wh)) throw new Error("wa share: " + wh.slice(0, 80));
    await p.fill("#wagurl", "https://contoh.com/grup"); await p.click("[data-act=wag-save]"); await p.waitForSelector("text=Link grup harus diawali");
    await p.fill("#wagurl", "https://chat.whatsapp.com/AbCdEf123456"); await p.click("[data-act=wag-save]"); await p.waitForSelector("text=Link grup disimpan");
    await p.waitForSelector("text=Pengiriman otomatis aktif");
    await p.click("[data-act=bc-send]"); await p.waitForSelector("text=3 email terkirim");
    if (sent[0].kind !== "alert" || sent[0].email !== true || sent[0].wa !== false) throw new Error(JSON.stringify(sent[0]));
    await p.click("#modal [data-act=close]");
  });
  await shot("03-broadcast");
  await step("without Gmail secrets: 'Buka di Gmail' fallback with BCC prefilled", async () => {
    gmailOff = true; await p.click(".tab:has-text('Alert Penugasan')"); await p.click("[data-act=sela]"); await p.click("[data-act=bc-open][data-k=alert]");
    await p.waitForSelector("text=Kirim lewat Gmail Anda");
    const href = await p.getAttribute("a:has-text('Buka di Gmail')", "href");
    if (!/mail\.google\.com\/mail\/\?view=cm/.test(href) || !/bcc=/.test(href)) throw new Error(href);
    await p.fill("#bc-from", "roster.wash@gmail.com"); await p.press("#bc-from", "Tab");
    const href2 = await p.getAttribute("a:has-text('Buka di Gmail')", "href");
    if (!/authuser=roster\.wash%40gmail\.com/.test(href2)) throw new Error("authuser missing: " + href2.slice(0, 120));
    await p.click("#modal [data-act=close]"); gmailOff = false;
  });
  await shot("03b-gmail");
  await step("admin deletes two members at once", async () => {
    await p.click(".tab:has-text('Anggota Roster')"); await p.waitForSelector("text=Hapus Satu");
    await p.check("tr:has-text('Hapus Satu') [data-act=rsel]"); await p.check("tr:has-text('Hapus Dua') [data-act=rsel]");
    await p.waitForSelector("text=2 anggota dipilih");
    await p.click("[data-act=rsel-del]"); await p.click("[data-act=rsel-del]"); await p.waitForTimeout(800);
    if (await p.locator("text=Hapus Satu").count()) throw new Error("still listed");
  });
  await step("admin connects the form-responses spreadsheet; members appear", async () => {
    await p.click(".tab:has-text('Beranda')"); await p.click("#tbar [data-act=sheet]"); await p.waitForSelector("#srcurl");
    await p.fill("#srcurl", "https://contoh.com/x"); await p.click("[data-act=src-test]"); await p.waitForSelector("#srcerr >> text=Link harus link Google Spreadsheet");
    await p.fill("#srcurl", "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit#gid=0"); await p.click("[data-act=src-test]");
    await p.waitForSelector("text=Terbaca: 1 jawaban"); await p.waitForSelector("#modal >> text=Rina Sheet"); await shot("02b-source");
    await p.click("[data-act=src-save]"); await p.waitForSelector("text=Sinkron selesai: 1 baru", { timeout: 4000 });
    await p.waitForSelector("text=Spreadsheet jawaban Form");
    if (srcCalls[srcCalls.length - 1].mode !== "run") throw new Error("run not called");
    const saved = await p.evaluate(() => window.__mockdb.settings.find(x => x.key === "sheet_source"));
    if (!saved || !/docs\.google\.com/.test(saved.value.url)) throw new Error("source not saved");
    await p.click(".tab:has-text('Anggota Roster')"); await p.waitForSelector("text=Rina Sheet");
  });
  await step("admin logs out", logout);

  await step("activation with unregistered email points to the Google Form", async () => {
    await p.click("[data-act=auth-mode][data-v=activate]");
    await p.fill("#aemail", "wulan@contoh.id"); await p.fill("#awa", "081355554444"); await p.click("#waform button[type=submit]");
    await p.waitForSelector("text=belum terdaftar di roster");
  });
  await step("Form answer arrives; wrong WA rejected", async () => {
    await p.evaluate(() => window.__mockdb.members.push({ id: crypto.randomUUID(), user_id: null, email: "wulan@contoh.id", name: "Wulan Pratiwi", phone: "081355554444", mis: "MIS-3374-0012", role: "Promosi Kebersihan", level: "Relawan (KSR/TSR)", province: "Jawa Tengah", chapter: "PMI Kota Semarang", skills: "", lang: "", status: "tersedia", photo: "", source: "form", sheet_sig: null, has_password: false, created_at: new Date().toISOString() }));
    await p.fill("#awa", "0811111111"); await p.click("#waform button[type=submit]"); await p.waitForSelector("text=Nomor WhatsApp tidak cocok");
  });
  await step("right WA → must create a password first", async () => {
    await p.fill("#awa", "0813-5555-4444"); await p.click("#waform button[type=submit]");
    await p.waitForSelector("#firstpw", { timeout: 4000 });
  });
  await shot("02-setpw");
  await step("create password → member home", async () => {
    await p.fill("#fpw1", "pendek"); await p.fill("#fpw2", "pendek"); await p.click("#firstpw button[type=submit]"); await p.waitForSelector("text=minimal 8 karakter");
    await p.fill("#fpw1", "wulanaman123"); await p.fill("#fpw2", "wulanaman123"); await p.click("#firstpw button[type=submit]");
    await p.waitForSelector("text=Beranda anggota", { timeout: 4000 });
  });
  await step("member applies to the alert", async () => {
    await p.click("#m-alert [data-act=respond][data-v=bersedia]"); await p.waitForTimeout(600); await p.waitForSelector("text=sudah terkirim"); await p.setViewportSize({ width: 390, height: 844 }); await p.locator("text=sudah terkirim").scrollIntoViewIfNeeded(); await shot("04b-submitted"); await p.setViewportSize({ width: 1440, height: 900 });
    if (await p.locator("[data-act=mode]").count()) throw new Error("mode switch visible to member");
  });
  await step("member logs out", logout);
  await step("after a password exists, email + WA no longer works", async () => {
    await p.click("[data-act=auth-mode][data-v=activate]");
    await p.fill("#aemail", "wulan@contoh.id"); await p.fill("#awa", "081355554444"); await p.click("#waform button[type=submit]");
    await p.waitForSelector("text=sudah punya password");
    await p.click("[data-act=auth-mode][data-v=member]");
  });

  await step("admin selects the applicant and announces", async () => {
    await login("admin@pmi.id", "rahasia123"); await p.waitForSelector("text=Mode admin"); await p.click(".tab:has-text('Beranda')"); await p.waitForSelector("text=Seleksi kandidat");
    await p.click("[data-act=select]"); await p.waitForTimeout(1500);
    await p.waitForSelector("text=Kartu ID penugasan"); await p.waitForSelector("#dlbtn");
    const [dla] = await Promise.all([p.waitForEvent("download", { timeout: 6000 }), p.click("#dlbtn")]);
    if (!/^kartu-id-WASH-.*\.png$/.test(dla.suggestedFilename())) throw new Error("admin download: " + dla.suggestedFilename());
    await p.click("#modal [data-act=cardedit]"); await p.waitForSelector("#ceform"); await p.waitForSelector("#ceprev img");
    await p.fill("#cerole", "Koordinator Promosi Kebersihan"); await p.fill("#celoc", "Posko Utama Demak"); await p.waitForTimeout(400); await shot("05c-card-edit");
    await p.click("[data-act=cardedit-save]"); await p.waitForSelector("text=Kartu diperbarui");
    const ov = await p.evaluate(() => window.__mockdb.candidates.find(c => c.state === "terpilih" && c.card_override && c.card_override.role).card_override);
    if (ov.role !== "Koordinator Promosi Kebersihan" || ov.location !== "Posko Utama Demak" || ov.name) throw new Error("override: " + JSON.stringify(ov));
    const al = await p.evaluate(() => window.__mockdb.alerts.find(a => a.title === "Tanggap Darurat Banjir Demak"));
    if (al.role !== "Promosi Kebersihan" || /Posko Utama/.test(al.location)) throw new Error("alert data must not change");
    await p.click(".tab:has-text('Seleksi Kandidat')"); await p.waitForTimeout(400);
    await p.fill("#annnote", "Briefing di Markas PMI Jateng pukul 08.00."); await p.click("[data-act=announce]"); await p.waitForTimeout(600);
    await p.waitForSelector("text=Kirim pengumuman ke anggota", { timeout: 4000 }); await p.waitForSelector("#wagshare");
    await p.waitForSelector(".msgbox >> text=Kepada seluruh personel yang telah terpilih");
    if (!/Kepada%20seluruh%20personel/.test(await p.getAttribute("#wagshare", "href"))) throw new Error("WA text lacks preparation text");
    await p.click("[data-act=bc-send]"); await p.waitForSelector("text=3 email terkirim");
    if (sent[sent.length - 1].kind !== "announce") throw new Error("announce not sent");
    await p.click("#modal [data-act=close]");
    await p.waitForSelector("text=Diumumkan");
  });
  await step("announcement to specific people only", async () => {
    await p.click("[data-act=bc-open][data-k=announce]"); await p.waitForSelector("#bc-aud");
    await p.selectOption("#bc-aud", "selected"); await p.waitForSelector("text=WhatsApp pribadi");
    await p.selectOption("#bc-aud", "custom"); await p.waitForSelector("#bc-list");
    if (!(await p.isDisabled("[data-act=bc-send]"))) throw new Error("send should be disabled with nobody picked");
    await p.fill("#bc-q", "wulan"); await p.waitForTimeout(200);
    if (await p.inputValue("#bc-q") !== "wulan") throw new Error("search lost focus/value");
    await p.check("#bc-list [data-bcm]"); await p.waitForSelector("text=1 orang dipilih");
    await p.waitForSelector("[data-act=bc-send]:has-text('Kirim email ke 1 orang')"); await shot("05b-custom");
    await p.click("[data-act=bc-send]"); await p.waitForSelector("text=3 email terkirim");
    const last = sent[sent.length - 1];
    if (last.audience !== "custom" || !last.member_ids || last.member_ids.length !== 1) throw new Error(JSON.stringify(last));
    await p.click("#modal [data-act=close]");
  });
  await step("admin sees password status and can reset login", async () => {
    await p.click(".tab:has-text('Anggota Roster')"); await p.click("tr[data-act=selm]:has-text('Wulan')"); await p.waitForSelector("text=Sudah memakai password.");
  });
  await step("admin generates the Google Form script", async () => {
    await p.click("#tbar [data-act=sheet]"); await p.click("#modal [data-act=gform]"); await p.click("[data-act=gform-gen]"); await p.waitForSelector("#gscode");
    if (!/TOKEN = "rw_[0-9a-f]{48}"/.test(await p.inputValue("#gscode"))) throw new Error("script missing token");
    await p.click("#modal [data-act=close]");
  });
  await step("admin appoints wulan as admin", async () => {
    await p.click("#hright [data-act=admins]"); await p.fill("#newadm", "wulan@contoh.id"); await p.click("[data-act=admin-add]"); await p.waitForTimeout(500);
    await p.waitForSelector("#modal >> text=wulan@contoh.id"); await p.click("#modal [data-act=close]");
  });
  await step("admin logs out", logout);
  await step("wulan logs in with password, sees announcement & card, writes report", async () => {
    await login("wulan@contoh.id", "wulanaman123");
    await p.waitForTimeout(800);
    if (await p.locator("[data-act=mode][data-v=anggota]").count()) await p.click("[data-act=mode][data-v=anggota]");
    await p.waitForSelector("text=Pengumuman anggota terpilih", { timeout: 4000 });
    await p.waitForTimeout(500); await p.locator("#m-top").screenshot({ path: `${OUT}/e2e-05b-mhero.png` }); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); await p.locator("#m-top").screenshot({ path: `${OUT}/e2e-05c-mhero-mobile.png` }); await p.setViewportSize({ width: 1440, height: 900 });
    if (await p.getAttribute("#m-wag a", "href") !== "https://chat.whatsapp.com/AbCdEf123456") throw new Error("join group button missing"); await p.waitForSelector("text=Selamat, Anda terpilih");
    if (await p.locator("#m-ann .ann >> text=Kepada seluruh personel yang telah terpilih").count()) throw new Error("preparation text must not be on the announcement card");
    await p.waitForSelector("text=MIS-3374-0012");
    if (await p.locator("#m-dep .ditem").count() && !(await p.locator("#m-dep .ditem .org").count())) throw new Error("asal PMI missing in Penugasan berlangsung");
    if (await p.locator("#m-dep .ditem .org").count() && !/^Asal PMI: \S/.test(await p.locator("#m-dep .ditem .org").first().innerText())) throw new Error("asal PMI text");
    await p.click("#m-card [data-act=card]"); await p.waitForSelector("#dlbtn"); await p.waitForTimeout(1200); await shot("06-idcard");
    const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 6000 }), p.click("#dlbtn")]);
    if (!/^kartu-id-WASH-.*\.png$/.test(dl.suggestedFilename())) throw new Error("download name: " + dl.suggestedFilename());
    await p.click("#modal [data-act=close]");
    const [dl2] = await Promise.all([p.waitForEvent("download", { timeout: 6000 }), p.click("#m-card [data-act=dlcard2]")]);
    if (!/\.png$/.test(dl2.suggestedFilename())) throw new Error("tile download: " + dl2.suggestedFilename());
    await p.waitForSelector("#m-map .mbub", { timeout: 6000 });
    if (await p.locator("#m-map [data-act=mapprov]").count()) throw new Error("member map rows should not be clickable");
    const last = await p.evaluate(() => { const cs = [...document.querySelectorAll("#cp > section, #cp > div")]; return cs[cs.length - 1] && cs[cs.length - 1].id; });
    if (last !== "m-map") throw new Error("map is not last on member home: " + last);
    await p.click("#m-top [data-act=edit-self]"); await p.waitForSelector("#modal #m-cv"); await p.click("#m-cv [data-act=cvo-open]"); await p.waitForSelector("#cvoform");
    await p.fill("#cvo-trainings", "Pelatihan Promosi Kebersihan Darurat 2023"); await p.fill("#cvo-field_history", "Promosi Kebersihan — Respon Banjir Demak 2024"); await p.fill("#cvo-education", "S1");
    await p.click("[data-act=cvo-save]"); await p.waitForSelector("text=CV online tersimpan");
    const cvd = await p.evaluate(() => window.__mockdb.members.find(m => m.email === "wulan@contoh.id").cv_data);
    if (!/Banjir Demak 2024/.test(cvd.field_history) || cvd.source !== "anggota") throw new Error("self cv not saved: " + JSON.stringify(cvd));
    await p.waitForSelector("#modal #m-cv"); await p.click("#m-cv [data-act=cvu-open]"); await p.setInputFiles("#cvufile", { name: "CV-Wulan.txt", mimeType: "text/plain", buffer: Buffer.from("Wulan\nPelatihan\nTOT WASH 2023") });
    await p.click("#cvubtn"); await p.waitForSelector(".cvulist");
    if (await p.locator("[data-cvu=name]").count() || await p.locator("[data-cvu=level]").count()) throw new Error("member must not see base fields");
    await p.click("[data-act=cvu-save]"); await p.waitForSelector("text=Profil Anda diperbarui dari CV");
    const cv2 = await p.evaluate(() => window.__mockdb.members.find(m => m.email === "wulan@contoh.id"));
    if (!/TOT WASH 2023/.test(cv2.cv_data.trainings) || cv2.name !== "Wulan Pratiwi") throw new Error("member cv upload: " + JSON.stringify(cv2.cv_data).slice(0, 160));
    await p.waitForSelector("#modal #m-cv"); await p.click("#m-cv [data-act=doc-open]"); await p.waitForSelector("#docform");
    await p.setInputFiles("#docfile", { name: "sertifikat-tot.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
    await p.selectOption("#dockind", "tot"); await p.fill("#doctitle", "Fasilitator WASH PMI"); await p.fill("#docissuer", "PMI Pusat"); await p.fill("#docyear", "2025");
    await p.click("[data-act=doc-save]"); await p.waitForSelector("text=Dokumen diunggah"); await p.waitForSelector("#m-cv .docrow >> text=Fasilitator WASH PMI");
    const docs = await p.evaluate(() => window.__mockdb.member_docs); if (docs.length !== 1 || !/^[0-9a-f-]{36}\//.test(docs[0].path)) throw new Error("doc row: " + JSON.stringify(docs));
    await p.click("#m-cv details.more summary"); await p.waitForSelector("#m-cv >> text=Fasilitator WASH PMI (PMI Pusat) 2025"); await p.waitForSelector("#m-cv .wbox >> text=Melatih/mengajar WASH");
    await shot("16-cv-online"); await p.click("#modal [data-act=close]");
    if (await p.locator("#m-top [data-act=cv-open]").count()) throw new Error("CV saya should be inside Ubah profil & CV"); if (!(await p.locator("#m-top .availgrp .pill").count()) || await p.locator("#m-top [data-act=avail]").count() !== await p.locator("#m-top .availgrp [data-act=avail]").count()) throw new Error("availability toggle not next to status"); await p.click("#m-top [data-act=edit-self]"); await p.waitForSelector("#modal #m-cv"); await p.fill("#mnik", "3201 0123 4567 8901"); await p.fill("#mpno", "x 1234567"); await p.fill("#mpiss", "2022-01-10"); await p.fill("#mpexp", "2027-01-10"); await p.click("[data-act=save-member]"); await p.waitForSelector("text=Profil Anda diperbarui"); await p.waitForTimeout(600); { const idn = await p.evaluate(() => window.__mockdb.members.find(m => m.email === "wulan@contoh.id").ident); if (idn.nik !== "3201012345678901" || idn.passport_no !== "X1234567" || idn.passport_exp !== "2027-01-10") throw new Error("ident not saved: " + JSON.stringify(idn)); } await p.click("#m-top [data-act=edit-self]"); await p.waitForSelector("#mpexp + .hint.warn"); await p.click("#m-cv [data-act=cv-open]"); await p.frameLocator("#cvframe").locator("h1:has-text('Wulan Pratiwi')").waitFor(); await p.frameLocator("#cvframe").locator("h2 >> text=Pengalaman mobilisasi").waitFor(); await p.frameLocator("#cvframe").locator("text=WASH-BJR-").first().waitFor(); await p.click("#modal [data-act=close]");
    await p.click("#m-rep [data-act=report]"); await p.fill("#rsum", "Promosi kebersihan di 3 posko pengungsian."); await p.fill("#rm-people", "1250");
    await p.evaluate(() => window.__mockdb.alerts.forEach(a => { if (a.announce_at) a.announce_at = new Date(Date.now() - 3 * 864e5).toISOString(); }));
    await p.click("[data-act=report-save]"); await p.waitForTimeout(600); await p.waitForSelector("#m-rep >> text=Terkirim");
    if (await p.locator("#m-ann").count() || await p.locator("#bnav [data-v=m-ann], #bnav >> text=Info").count()) throw new Error("announcement older than 2 days still shown on member home");
  });
  await step("wulan (now admin) switches to Mode Admin and reads the report", async () => {
    await p.click("[data-act=mode][data-v=admin]"); await p.waitForSelector("text=Mode admin", { timeout: 4000 });
    await p.click(".tab:has-text('Anggota Roster')"); await p.click("tr[data-act=selm]:has-text('Wulan')"); await p.waitForSelector(".isec >> text=Dokumen pendukung (1)");
    await p.click(".isec [data-act=doc-view]"); await p.waitForTimeout(300);
    if (!(await p.evaluate(() => window.__lastSigned))) throw new Error("admin could not open the document");
    await p.click("[data-act=mode][data-v=anggota]").catch(() => {});
    await p.click("[data-act=mode][data-v=admin]"); await p.waitForSelector("text=Mode admin", { timeout: 4000 });
    await p.click(".tab:has-text('Laporan')"); await p.waitForTimeout(300); await p.click("tr[data-act=selr]"); await p.waitForSelector("text=Promosi kebersihan di 3 posko");
  });
  await step("non-disaster alert: most relevant candidates on top", async () => {
    await p.evaluate(() => [["Biasa Saja", "Kualitas Air", "", "Bali", "Relawan (KSR/TSR)"], ["Fasil Ahli", "Promosi Kebersihan", "TOT PHAST, fasilitator pelatihan", "Jawa Tengah", "Team Leader"], ["Respon Cepat", "Promosi Kebersihan", "MTDB, Satgana, asesmen WASH", "Aceh", "Relawan (KSR/TSR)"]].forEach(([n, r, sk, pr, lv]) =>
      window.__mockdb.members.push({ id: crypto.randomUUID(), user_id: null, email: n.replace(/ /g, "").toLowerCase() + "@contoh.id", name: n, phone: "0813000", role: r, level: lv, province: pr, chapter: "", skills: sk, lang: "", mis: "", status: "tersedia", photo: "", source: "form", sheet_sig: null, has_password: false, created_at: new Date().toISOString() })));
    await p.click(".tab:has-text('Beranda')"); await p.click("#tbar [data-act=new-alert]");
    await p.selectOption("#akind", "non_bencana"); await p.waitForSelector("#aemergl >> text=Jenis kegiatan");
    await p.selectOption("#aemerg", "Pelatihan"); await p.fill("#atitle", "Pelatihan PHAST Jateng"); await p.selectOption("#arole", "Fasilitator"); await p.selectOption("#afocus", "Promosi Kebersihan");
    await p.fill("#aloc", "Semarang, Jawa Tengah"); await p.fill("#astart", t); await p.fill("#adead", t);
    await p.click("[data-act=save-alert]"); await p.waitForTimeout(800); if (await p.locator("#modal [data-act=close]").count()) await p.click("#modal [data-act=close]");
    const al = await p.evaluate(() => window.__mockdb.alerts.find(a => a.title === "Pelatihan PHAST Jateng"));
    if (!al || al.kind !== "non_bencana" || al.role !== "Fasilitator" || al.focus !== "Promosi Kebersihan") throw new Error("kind not saved: " + JSON.stringify(al && [al.kind, al.role, al.focus]));
    await p.goto(URL + "#seleksi-" + al.id); await p.waitForSelector("#pick label");
    await p.waitForSelector(".pill:has-text('Non bencana')");
    const names = await p.$$eval("#pick label b", xs => xs.map(x => x.textContent));
    if (names[0] !== "Fasil Ahli") throw new Error("order: " + names.join(", "));
    if (names.indexOf("Respon Cepat") > names.indexOf("Biasa Saja")) throw new Error("order2: " + names.join(", "));
    await p.click("[data-act=inv-top]"); await p.waitForSelector("#selcount:not(:has-text('0 dipilih'))");
    await p.click("[data-act=invite]"); await p.waitForTimeout(800);
    const first = await p.$eval(".clist .crow .cid b", x => x.textContent); if (first !== "Fasil Ahli") throw new Error("candidate table first: " + first);
    await shot("09-relevance");
  });
  await step("alert codes are numbered per type; recap per type and period", async () => {
    const codes = await p.evaluate(() => Object.fromEntries(window.__mockdb.alerts.map(a => [a.title, a.code])));
    const yr = new Date().toISOString().slice(0, 4);
    if (codes["Tanggap Darurat Banjir Demak"] !== `WASH-BJR-${yr}-001`) throw new Error("banjir code: " + codes["Tanggap Darurat Banjir Demak"]);
    if (codes["Pelatihan PHAST Jateng"] !== `WASH-PLT-${yr}-001`) throw new Error("pelatihan code: " + codes["Pelatihan PHAST Jateng"]);
    await p.click(".tab:has-text('Beranda')"); await p.click("#tbar [data-act=new-alert]");
    await p.selectOption("#akind", "non_bencana"); await p.selectOption("#aemerg", "Pelatihan"); await p.fill("#atitle", "Pelatihan PHAST Jatim"); await p.selectOption("#arole", "Fasilitator");
    await p.fill("#aloc", "Surabaya, Jawa Timur"); await p.fill("#astart", t); await p.fill("#adead", t);
    await p.click("[data-act=save-alert]"); await p.waitForTimeout(800); if (await p.locator("#modal [data-act=close]").count()) await p.click("#modal [data-act=close]");
    const c2 = await p.evaluate(() => window.__mockdb.alerts.find(a => a.title === "Pelatihan PHAST Jatim").code);
    if (c2 !== `WASH-PLT-${yr}-002`) throw new Error("second pelatihan code: " + c2);
    await p.click(".tab:has-text('Alert Penugasan')"); await p.click("[data-act=rc-open]"); await p.waitForSelector(".rcg");
    const plt = await p.$eval(".rcg[data-cat=PLT] .rcs b", x => x.textContent); if (plt !== "2×") throw new Error("PLT count: " + plt);
    await p.click(".rcg[data-cat=PLT] summary"); await p.waitForSelector(`.rcg[data-cat=PLT] >> text=WASH-PLT-${yr}-002`); await p.waitForSelector(".rcg[data-cat=PLT] >> text=Belum ada yang terpilih");
    if (!(await p.locator(".rcg[data-cat=BJR] >> text=Wulan Pratiwi").count())) { await p.click(".rcg[data-cat=BJR] summary"); await p.waitForSelector(".rcg[data-cat=BJR] >> text=Wulan Pratiwi"); }
    await p.click("[data-act=rc-range][data-f='2000-01-01']"); await p.waitForSelector(".rcg[data-cat=PLT][open]");
    await shot("14-recap");
    const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 6000 }), p.click("[data-act=rc-xlsx]")]);
    if (!/^rekap-penugasan-.*\.xlsx$/.test(dl.suggestedFilename())) throw new Error("recap file: " + dl.suggestedFilename());
    await p.click("#modal [data-act=close]");
  });
  await step("admin downloads the candidate list of an alert (.xlsx)", async () => {
    const al = await p.evaluate(() => window.__mockdb.alerts.find(x => x.title === "Tanggap Darurat Banjir Demak"));
    await p.goto(URL + "#seleksi-" + al.id); await p.waitForSelector("[data-act=cand-xlsx]");
    const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 6000 }), p.click(".card-h [data-act=cand-xlsx]")]);
    if (!/^kandidat-WASH-.*\.xlsx$/.test(dl.suggestedFilename())) throw new Error("name: " + dl.suggestedFilename());
    const XLSX = require(require("path").join(process.cwd(), "node_modules/xlsx"));
    const wb = XLSX.readFile(await dl.path());
    if (wb.SheetNames.join(",") !== "Pelamar,Semua kandidat,Info alert") throw new Error("sheets: " + wb.SheetNames);
    const ap = XLSX.utils.sheet_to_json(wb.Sheets["Pelamar"]), all = XLSX.utils.sheet_to_json(wb.Sheets["Semua kandidat"]);
    if (!ap.length || !ap.every(r => ["Mengajukan diri", "Bersedia", "Terpilih"].includes(r["Status kandidat"]))) throw new Error("pelamar: " + JSON.stringify(ap.map(r => r["Status kandidat"])));
    if (all.length < ap.length || !("Skor kecocokan" in all[0]) || !("Alasan kecocokan" in all[0])) throw new Error("all: " + JSON.stringify(all[0]));
  });
  await step("member summary, match reasons and recommendations", async () => {
    await p.click(".tab:has-text('Beranda')"); await p.waitForSelector("text=Rekomendasi anggota untuk alert terbuka");
    await p.evaluate(() => { const m = window.__mockdb.members.find(x => x.name === "Respon Cepat"); const c = document.createElement("canvas"); c.width = 360; c.height = 450; const x = c.getContext("2d"); x.fillStyle = "#c33"; x.fillRect(0, 0, 360, 450); m.photo = c.toDataURL("image/jpeg"); });
    await p.click(".tab:has-text('Anggota Roster')"); await p.click("tr[data-act=selm]:has-text('Respon Cepat')");
    await p.waitForSelector("text=Ringkasan profil"); await p.waitForSelector("text=Kecocokan dengan penugasan tersedia");
    await p.evaluate(() => { const m = window.__mockdb.members.find(x => x.name === "Respon Cepat"); m.level = "Pengurus PMI"; m.extra = { position: "Pengurus Bidang Penanggulangan Bencana", activity: "Guru SD dan penggerak posyandu di desa", contribution: "Melatih 30 kader posyandu tentang cuci tangan pakai sabun. Pernah ditugaskan di posko pengungsian gempa Cianjur 2022 untuk promosi kebersihan.", experience: "> 5 tahun", education: "S1", study: "Kesehatan Lingkungan", trainings: "MTDB 2019\nTOT WASH 2021" }; });
    await p.click("[data-act=org-edit]"); await p.click("[data-act=org-save]"); await p.waitForTimeout(800);
    await p.click("tr[data-act=selm]:has-text('Respon Cepat')");
    await p.waitForSelector("text=Pengurus Bidang Penanggulangan Bencana");
    await p.waitForTimeout(400); await p.locator("img.av[alt='Respon Cepat']").last().click(); await p.waitForSelector("#pzoom figcaption >> text=Respon Cepat"); await p.waitForTimeout(400); await shot("10z-photozoom"); await p.keyboard.press("Escape"); if (await p.locator("#pzoom").count()) throw new Error("zoom did not close"); await p.waitForSelector("text=Guru SD dan penggerak posyandu di desa");
    await p.waitForSelector(".memb >> text=Pengurus PMI"); await p.waitForSelector("text=Pengalaman kemanusiaan bersama PMI");
    await p.click(".more summary"); await p.waitForSelector("text=Melatih 30 kader posyandu"); await p.waitForSelector(".fh >> text=posko pengungsian gempa Cianjur 2022"); await p.waitForSelector(".wbox >> text=Respon layanan WASH · 1"); await p.waitForSelector(".wbox >> text=Melatih/mengajar WASH · 2"); await p.locator(".wbox").scrollIntoViewIfNeeded(); await shot("10c-wash");
    await p.click("[data-act=cv-open][data-m]"); await p.waitForSelector("#cvframe");
    const cvf = p.frameLocator("#cvframe"); await cvf.locator("h1:has-text('Respon Cepat')").waitFor();
    for (const t of ["Daftar Riwayat", "Pengalaman mobilisasi bersama PMI", "Kemampuan", "Pelatihan", "TOT WASH", "Pengurus Bidang Penanggulangan Bencana", "Informasi tambahan"]) await cvf.locator(`text=${t}`).first().waitFor({ timeout: 4000 });
    await p.waitForTimeout(500); await shot("10d-cv"); { const html = await p.evaluate(() => document.getElementById("cvframe").srcdoc); const q = await b.newPage(); await q.setViewportSize({ width: 820, height: 1160 }); await q.setContent(html, { waitUntil: "load" }).catch(() => {}); await q.waitForTimeout(800); await q.screenshot({ path: `${OUT}/e2e-10e-cvpage.png`, fullPage: true }); await q.close(); }
    const [cvd] = await Promise.all([p.waitForEvent("download", { timeout: 6000 }), p.click("[data-act=cv-doc]")]);
    if (!/^CV-Respon-Cepat\.doc$/.test(cvd.suggestedFilename())) throw new Error("cv file: " + cvd.suggestedFilename());
    await p.click("#modal [data-act=close]");
    await p.locator(".memb").scrollIntoViewIfNeeded(); await shot("10b-member-extra");
    await p.waitForSelector(".recrow >> text=Cocok karena");
    const row = p.locator(".recrow:has-text('Tanggap Darurat Banjir Demak')");
    await row.locator("[data-act=rec-inv]").click(); await p.waitForTimeout(700);
    const st = await p.evaluate(() => { const db = window.__mockdb, m = db.members.find(x => x.name === "Respon Cepat"), a = db.alerts.find(x => x.title === "Tanggap Darurat Banjir Demak"); const c = db.candidates.find(c => c.member_id === m.id && c.alert_id === a.id); return c && c.state; });
    if (st !== "diundang") throw new Error("not invited: " + st);
    await shot("10-member-summary");
  });
  await step("admin uploads a CV and maps it onto the profile", async () => {
    await p.click(".tab:has-text('Anggota Roster')"); await p.click("tr[data-act=selm]:has-text('Biasa Saja')"); await p.click("[data-act=cvu-open]");
    await p.setInputFiles("#cvufile", { name: "cv.txt", mimeType: "text/plain", buffer: Buffer.from("tanpa isi") });
    await p.click("#cvubtn"); await p.waitForSelector("#cvuerr >> text=Tidak ada teks yang terbaca");
    await p.setInputFiles("#cvufile", { name: "CV-Biasa.txt", mimeType: "text/plain", buffer: Buffer.from("Biasa Saja\nPelatihan\nTOT WASH 2023") });
    await p.click("#cvubtn"); await p.waitForSelector(".cvulist"); await shot("15-cv-review");
    if (await p.isChecked("[data-cvu=name]")) throw new Error("name should not be pre-checked");
    if (!(await p.isChecked("[data-cvu=trainings]"))) throw new Error("trainings should be pre-checked");
    await p.click("[data-act=cvu-save]"); await p.waitForSelector("text=Profil diperbarui dari CV");
    const row = await p.evaluate(() => window.__mockdb.members.find(m => m.email === "biasasaja@contoh.id"));
    if (row.name !== "Biasa Saja") throw new Error("name changed without consent");
    if (!/TOT WASH 2023/.test(row.cv_data.trainings) || row.chapter !== "PMI Kab. Badung" || row.mis !== "5103001") throw new Error("cv data not saved: " + JSON.stringify(row.cv_data).slice(0, 200));
    await p.waitForSelector("text=Dilengkapi dari CV"); await p.waitForSelector(".fh >> text=Operator WTU — Respon Gempa Lombok");
    await p.waitForSelector(".wbox >> text=Melatih/mengajar WASH");
    await shot("15b-cv-summary");
  });
  await step("ranking of most-assigned members with history", async () => {
    await p.evaluate(() => { const db = window.__mockdb, m = db.members.find(x => x.name === "Fasil Ahli"), d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
      [["WASH-2025-010", "Pelatihan PHAST Kab. Kudus", "non_bencana", "Fasilitator", -120], ["WASH-2025-004", "Tanggap Darurat Gempa Cianjur", "bencana", "Promosi Kebersihan", -300]].forEach(([code, title, kind, role, off]) => {
        const id = crypto.randomUUID(); db.alerts.push({ id, kind, focus: "", code, title, emergency: kind === "bencana" ? "Gempa Bumi" : "Pelatihan", role, location: "Jawa Tengah", start_date: d(off), dur: 7, deadline: d(off - 3), slots: 1, description: "", status: "ditutup", announce_at: null, announce_note: "", created_at: new Date().toISOString() });
        db.candidates.push({ alert_id: id, member_id: m.id, state: "terpilih", self_response: false, invited_at: null, answered_at: null, email_at: null, wa_at: null, card_no: code + "-01", selected_at: new Date().toISOString(), name: m.name, thumb: null }); }); });
    await p.click("[data-act=org-edit]"); await p.click("[data-act=org-save]"); await p.waitForTimeout(800); // a write reloads data
    await p.click(".tab:has-text('Beranda')"); await p.waitForSelector("#sec-rank");
    const first = await p.$eval("#sec-rank .rank .rname b", x => x.textContent); if (first !== "Fasil Ahli") throw new Error("rank first: " + first);
    await p.click("#sec-rank .rank summary"); await p.waitForSelector("#sec-rank >> text=Tanggap Darurat Gempa Cianjur"); await p.waitForSelector("#sec-rank >> text=Belum lapor");
    await p.locator("#sec-rank").scrollIntoViewIfNeeded(); await shot("11-ranking");
    await p.click(".tab:has-text('Anggota Roster')"); await p.click("[data-act=fsort][data-v=tugas]"); await p.waitForTimeout(300);
    const top = await p.$eval("#rlist tbody tr b", x => x.textContent); if (!/Fasil Ahli/.test(top)) throw new Error("roster sort: " + top);
    await p.click("tr[data-act=selm]:has-text('Fasil Ahli')"); await p.waitForSelector("text=Riwayat penugasan (2×, 14 hari)");
  });
  await step("member distribution map on admin home", async () => {
    await p.click(".tab:has-text('Beranda')"); await p.waitForSelector("#sec-map .rmap .mbub");
    const bubbles = await p.$$eval("#sec-map .mbub", xs => xs.map(x => x.textContent));
    if (bubbles.length < 3) throw new Error("bubbles: " + bubbles.join(","));
    const firstProv = await p.$eval("#sec-map .mrow b", x => x.textContent); if (!["Bali", "Jawa Tengah"].includes(firstProv)) throw new Error("top prov: " + firstProv);
    await p.click("[data-act=mapf][data-v=pengurus]"); await p.waitForTimeout(300);
    const nP = await p.$$eval("#sec-map .mbub", xs => xs.length); if (nP !== 1) throw new Error("pengurus bubbles: " + nP);
    await p.click("[data-act=mapf][data-v=all]"); await p.waitForTimeout(300);
    await p.locator("#sec-map").scrollIntoViewIfNeeded(); await shot("12-map");
    await p.click("[data-act=mapprov][data-v='Bali']"); await p.waitForSelector("text=Provinsi: Bali · 2 anggota");
    const rows = await p.$$eval("#rlist tbody tr", xs => xs.length); if (rows !== 2) throw new Error("bali rows: " + rows);
    await p.click("[data-act=fprovnorm-clear]"); await p.waitForTimeout(300);
  });
  await step("admin creates and downloads a custom ID card", async () => {
    await p.click(".tab:has-text('Kartu ID')"); await p.click("[data-act=cc-new]"); await p.waitForSelector("#ccform");
    const opt = await p.$eval("#ccmem", s => [...s.options].find(o => /Biasa Saja/.test(o.textContent)).value);
    await p.selectOption("#ccmem", opt); await p.waitForTimeout(200);
    if (await p.inputValue("#ccname") !== "Biasa Saja") throw new Error("name not prefilled");
    await p.click("[data-act=cc-save]"); await p.waitForSelector("#ccerr >> text=Isi kegiatan");
    await p.fill("#ccrole", "Pendamping lapangan"); await p.fill("#cctitle", "Pelatihan WASH Darurat Garut"); await p.fill("#ccloc", "Garut, Jawa Barat");
    await p.waitForSelector("#ccprev img"); await shot("13-custom-form");
    await p.click("[data-act=cc-save]"); await p.waitForSelector("text=Kartu custom tersimpan");
    await p.waitForSelector(".tile >> text=CUS-"); await p.waitForSelector("#ccimg img");
    const saved = await p.evaluate(() => window.__mockdb.settings.find(x => x.key === "custom_cards"));
    if (!saved || saved.value.list.length !== 1 || saved.value.list[0].name !== "Biasa Saja") throw new Error("not saved");
    const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 6000 }), p.click("[data-act=cc-dl]")]);
    if (!/^kartu-id-CUS-\d{4}-001\.png$/.test(dl.suggestedFilename())) throw new Error("download: " + dl.suggestedFilename());
    await shot("13b-custom");
  });
  await step("profile origin: Partner National Societies / IFRC / Markas Pusat", async () => {
    await p.click("#tbar [data-act=new-member]"); await p.fill("#mname", "Sam PNS"); await p.fill("#mphone", "081399990000");
    await p.selectOption("#mchapk", "pns"); await p.waitForSelector("#mchapl >> text=Nama perhimpunan"); await p.fill("#mchap", "American Red Cross");
    await p.click("[data-act=save-member]"); await p.waitForTimeout(800);
    const m = await p.evaluate(() => window.__mockdb.members.find(x => x.name === "Sam PNS"));
    if (!m || m.chapter !== "Partner National Society – American Red Cross") throw new Error("chapter: " + (m && m.chapter));
    await p.click(".tab:has-text('Anggota Roster')"); await p.click("tr[data-act=selm]:has-text('Sam PNS')"); await p.click("[data-act=edit-member]");
    if (await p.inputValue("#mchapk") !== "pns" || await p.inputValue("#mchap") !== "American Red Cross") throw new Error("not parsed back");
    await p.selectOption("#mchapk", "pusat"); await p.fill("#mchap", ""); await p.click("[data-act=save-member]"); await p.waitForTimeout(800);
    const m2 = await p.evaluate(() => window.__mockdb.members.find(x => x.name === "Sam PNS"));
    if (m2.chapter !== "Markas Pusat PMI") throw new Error("chapter2: " + m2.chapter);
  });
  await p.setViewportSize({ width: 390, height: 844 }); await logout(); await shot("08-phone-login");
  console.log(errs.length ? "\nERRORS:\n" + errs.join("\n") : "\nno errors");
  await b.close();
})();
