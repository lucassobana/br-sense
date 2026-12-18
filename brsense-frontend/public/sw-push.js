// Service Worker Push Notification Handler para BR Sense

self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = {
        title: 'BR Sense',
        body: event.data.text(),
      };
    }
  }

  const title = data.title || 'BR Sense - Alerta Agrícola';
  const options = {
    body: data.body || 'Nova atualização do monitoramento em campo.',
    icon: data.icon || '/BRSense_logo.png',
    badge: data.badge || '/BRSense_logo.png',
    tag: data.data?.type ? `brsense-${data.data.type}` : 'brsense-alert',
    renotify: true,
    vibrate: [200, 100, 200],
    data: data.data || { url: '/dashboard' },
    actions: [
      {
        action: 'open',
        title: 'Abrir no App',
      },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.url || '/dashboard';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        // Se já existe uma janela aberta do BR Sense, foca nela e navega
        for (const client of clientList) {
          if ('focus' in client) {
            if (client.url.includes(self.location.origin)) {
              client.navigate(targetUrl);
              return client.focus();
            }
          }
        }
        // Se não houver janela aberta, abre uma nova
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
