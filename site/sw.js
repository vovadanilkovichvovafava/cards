// Пуш-уведомления о заказе: показываем и по нажатию открываем ссылку (чат в Telegram или сайт)
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Aniverse Flip", {
    body: d.body || "",
    icon: "/assets/brand/push-icon.png",
    badge: "/assets/brand/push-badge.png",
    data: { url: d.url || "/" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.openWindow(url));
});
