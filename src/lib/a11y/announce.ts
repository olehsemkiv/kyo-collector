const REGION_ID = "app-live-region";

/**
 * Оголошення для скрінрідерів через одну постійну live region у `body` (не розмонтовується разом
 * з компонентом, що викликав оголошення). Текст ставиться з невеликою затримкою, щоб повтор того самого
 * повідомлення теж озвучувався.
 */
export function announce(message: string): void {
  if (typeof document === "undefined") return;
  let el = document.getElementById(REGION_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = REGION_ID;
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.className = "sr-only";
    document.body.appendChild(el);
  }
  const region = el;
  region.textContent = "";
  setTimeout(() => {
    region.textContent = message;
  }, 50);
}
