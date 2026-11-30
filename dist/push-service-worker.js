self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "Bannoidia";
  const options = {
    body: payload.body || "Bạn có thông báo mới.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: payload.data || {},
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const orderId = event.notification.data?.orderId;
  const targetPath =
    event.notification.data?.url || "/seller/Orderlist";
  const targetUrl = new URL(targetPath, self.location.origin);
  if (targetUrl.origin !== self.location.origin) return;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(
      async (clients) => {
        const client = clients.find(
          (existingClient) => existingClient.url.startsWith(self.location.origin),
        );
        if (client) {
          await client.navigate(targetUrl.href);
          await client.focus();
          return;
        }
        await self.clients.openWindow(targetUrl.href);
      },
    ),
  );
});
