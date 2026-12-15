import { api } from "./api";

/**
 * Converte a chave pública VAPID (base64url) para Uint8Array para uso no pushManager.subscribe.
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushNotificationSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function getPushPermissionState(): NotificationPermission | "unsupported" {
  if (!isPushNotificationSupported()) return "unsupported";
  return Notification.permission;
}

export async function getVapidPublicKey(): Promise<string> {
  const response = await api.get<{ vapidPublicKey: string }>("/api/notifications/vapid-public-key");
  return response.data.vapidPublicKey;
}

export async function getNotificationStatus(): Promise<{
  isSubscribed: boolean;
  activeDevices: number;
  vapidPublicKey: string;
}> {
  const response = await api.get<{
    isSubscribed: boolean;
    activeDevices: number;
    vapidPublicKey: string;
  }>("/api/notifications/status");
  return response.data;
}

async function getOrRegisterServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!("serviceWorker" in navigator)) {
    throw new Error("Service Worker não é suportado neste navegador.");
  }

  let registration = await navigator.serviceWorker.getRegistration();

  if (!registration) {
    try {
      registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    } catch (e) {
      console.warn("Falha ao registrar /sw.js, tentando /sw-push.js:", e);
      registration = await navigator.serviceWorker.register("/sw-push.js", { scope: "/" });
    }
  }

  const activeWorker = registration.active || registration.installing || registration.waiting;
  if (activeWorker && activeWorker.state !== "activated") {
    await new Promise<void>((resolve) => {
      const stateListener = () => {
        if (activeWorker.state === "activated") {
          activeWorker.removeEventListener("statechange", stateListener);
          resolve();
        }
      };
      activeWorker.addEventListener("statechange", stateListener);
      setTimeout(resolve, 3000);
    });
  }

  const readyPromise = navigator.serviceWorker.ready;
  const timeoutPromise = new Promise<ServiceWorkerRegistration>((resolve) =>
    setTimeout(() => {
      console.warn("Aviso: tempo de espera para navigator.serviceWorker.ready esgotado. Continuando com o registro atual.");
      resolve(registration!);
    }, 4000)
  );

  return await Promise.race([readyPromise, timeoutPromise]);
}

export async function subscribeToPush(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    if (!isPushNotificationSupported()) {
      return {
        success: false,
        error:
          "Seu navegador atual não permite avisos. No iPhone, toque em Compartilhar no Safari e escolha 'Adicionar à Tela de Início'.",
      };
    }

    // 1. Solicita permissão do usuário
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        success: false,
        error:
          permission === "denied"
            ? "Os avisos estão bloqueados nas configurações do navegador."
            : "Permissão para avisos não foi aceita.",
      };
    }

    // 2. Garante que o Service Worker está registrado e pronto
    const registration = await getOrRegisterServiceWorker();

    // 3. Obtém a chave pública VAPID do backend
    const vapidKey = await getVapidPublicKey();
    if (!vapidKey) {
      return { success: false, error: "Chave pública VAPID não configurada no servidor." };
    }

    // 4. Verifica se já existe inscrição local e a reutiliza ou recria
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const convertedVapidKey = urlBase64ToUint8Array(vapidKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedVapidKey.buffer as ArrayBuffer,
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return { success: false, error: "Falha ao extrair dados de criptografia da inscrição Push." };
    }

    // 5. Envia os dados da inscrição para o backend
    await api.post("/api/notifications/subscribe", {
      endpoint: subJson.endpoint,
      keys: {
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth,
      },
      userAgent: navigator.userAgent,
    });

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Erro ao registrar Push Subscription:", err);
    return { success: false, error: message };
  }
}

export async function unsubscribeFromPush(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    if (!isPushNotificationSupported()) {
      return { success: true };
    }

    const registration = await getOrRegisterServiceWorker();
    const subscription = await registration.pushManager.getSubscription();

    if (subscription) {
      // Notifica o backend para deletar
      try {
        await api.post("/api/notifications/unsubscribe", {
          endpoint: subscription.endpoint,
        });
      } catch (backendErr) {
        console.warn("Aviso ao remover inscrição do backend:", backendErr);
      }

      await subscription.unsubscribe();
    }

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

export async function sendTestNotification(): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const response = await api.post<{
      status: string;
      sentDevices: number;
      message: string;
    }>("/api/notifications/test");
    return { success: true, message: response.data.message };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: message };
  }
}

export interface NotificationPreferences {
  notifyMoisture: boolean;
  notifyRain: boolean;
  notifyNdvi: boolean;
}

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const response = await api.get<NotificationPreferences>("/api/notifications/preferences");
  return response.data;
}

export async function updateNotificationPreferences(
  prefs: Partial<NotificationPreferences>
): Promise<NotificationPreferences> {
  const response = await api.put<NotificationPreferences>("/api/notifications/preferences", prefs);
  return response.data;
}
