export const notificationService = {
  requestPermission: async () => {
    if (!("Notification" in window)) {
      console.log("This browser does not support desktop notification");
      return;
    }
    if (Notification.permission !== "denied") {
      await Notification.requestPermission();
    }
  },

  showNotification: (title: string, body: string, icon?: string) => {
    if (Notification.permission === "granted" && document.hidden) {
      new Notification(title, {
        body,
        icon: icon || '/favicon.ico',
      });
    }
  }
};
