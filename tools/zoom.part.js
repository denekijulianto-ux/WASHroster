/* ---------- Admin: klik foto anggota untuk melihat versi besar ---------- */
function photoZoomOn() { return !!(S.isAdmin && !memberView()); }
function closeZoom() { const z = document.getElementById("pzoom"); if (z) z.remove(); document.removeEventListener("keydown", zoomKey, true); }
function zoomKey(e) { if (e.key === "Escape") { e.stopImmediatePropagation(); closeZoom(); } }
function openZoom(src, name) {
  closeZoom();
  const z = document.createElement("div"); z.id = "pzoom"; z.setAttribute("role", "dialog"); z.setAttribute("aria-modal", "true"); z.setAttribute("aria-label", "Foto " + (name || "anggota"));
  z.innerHTML = `<figure><img src="${esc(src)}" alt="Foto ${esc(name || "anggota")}"><figcaption>${esc(name || "")}</figcaption></figure><button type="button" class="pzx" aria-label="Tutup">${I.x}</button>`;
  z.addEventListener("click", e => { if (e.target.tagName !== "IMG") closeZoom(); });
  document.body.appendChild(z); document.addEventListener("keydown", zoomKey, true); z.querySelector(".pzx").focus();
}
document.addEventListener("click", e => {
  if (!photoZoomOn()) return;
  const im = e.target.closest && e.target.closest("img.av"); if (!im || im.closest("#mphoto") || !im.getAttribute("src")) return;
  e.preventDefault(); e.stopImmediatePropagation(); openZoom(im.getAttribute("src"), im.getAttribute("alt") || "");
}, true);
(function () {
  const st = document.createElement("style");
  st.textContent = `body.adm img.av{cursor:zoom-in}
#pzoom{position:fixed;inset:0;z-index:9999;background:rgba(10,16,28,.82);display:grid;place-items:center;padding:20px;animation:pzin .15s ease-out}
#pzoom figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:10px;max-width:100%}
#pzoom img{max-width:min(92vw,520px);max-height:80vh;width:auto;height:auto;border-radius:14px;box-shadow:0 20px 60px -10px rgba(0,0,0,.6);background:#fff;cursor:zoom-out}
#pzoom figcaption{color:#fff;font-weight:700;font-size:1rem;text-align:center}
#pzoom .pzx{position:absolute;top:14px;right:14px;width:42px;height:42px;border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;display:grid;place-items:center;cursor:pointer}
#pzoom .pzx svg{width:20px;height:20px}
@keyframes pzin{from{opacity:0}to{opacity:1}}`;
  document.head.appendChild(st);
})();
