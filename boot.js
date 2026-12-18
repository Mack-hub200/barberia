try { if (Number(localStorage.getItem("barberia_sesion")) > Date.now()) document.documentElement.classList.add("sesion-activa"); } catch (e) {}
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
}
