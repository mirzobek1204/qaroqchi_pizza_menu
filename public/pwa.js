(() => {
  const offlineNotice = () => {
    const admin = document.querySelector("#network");
    if (admin) {
      admin.hidden = navigator.onLine;
      return;
    }
    const message = document.querySelector("#message");
    if (!message) return;
    const banner = document.querySelector(".offline-banner");
    if (navigator.onLine) {
      banner?.remove();
      return;
    }
    if (!banner)
      message.insertAdjacentHTML(
        "beforebegin",
        '<div class="warn offline-banner">Internet aloqasi yo‘q. Buyurtma yuborish uchun internetni yoqing.</div>',
      );
  };
  window.addEventListener("online", offlineNotice);
  window.addEventListener("offline", offlineNotice);
  window.addEventListener("load", offlineNotice);
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {});
  });
})();
