(() => {
  const offlineNotice = () => {
    const admin = document.querySelector("#network");
    if (admin) {
      admin.hidden = navigator.onLine;
      return;
    }
    const message = document.querySelector("#message");
    if (message && !navigator.onLine)
      message.innerHTML =
        '<div class="warn offline-banner">Internet aloqasi yo‘q. Menyu ko‘rinishi mumkin, buyurtma yuborish uchun internetni yoqing.</div>';
  };
  window.addEventListener("online", offlineNotice);
  window.addEventListener("offline", offlineNotice);
  window.addEventListener("load", offlineNotice);
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  });
})();
