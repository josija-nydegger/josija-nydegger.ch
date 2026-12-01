// Gemeinsames Verhalten aller Tool-Seiten, eingebunden von src/layouts/Tool.astro (gebündelt unter /_astro/):
// Hell/Dunkel/System, "URL kopieren", Rechenweg beim Drucken offen, App (Service Worker, Installation zählen).
// Ohne JavaScript bleiben Farbschema-Schalter und "URL kopieren" ausgeblendet.

const root = document.documentElement;
const slug = root.dataset.tool || '';

// ---------- Hell / Dunkel / System: wie in src/layouts/Base.astro, gleicher Speicherschlüssel "theme" ----------
{
  const group = document.querySelector<HTMLElement>('.theme');
  if (group) {
    const buttons = group.querySelectorAll<HTMLButtonElement>('button');
    const apply = (theme: string | undefined) => {
      if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
      else { delete root.dataset.theme; theme = 'system'; }
      try {
        if (theme === 'system') localStorage.removeItem('theme');
        else localStorage.setItem('theme', theme);
      } catch (e) { /* ohne Speicher gilt die Wahl nur bis zum Neuladen */ }
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === theme)));
    };
    buttons.forEach(b => b.addEventListener('click', () => apply(b.dataset.theme)));
    apply(root.dataset.theme);
    group.hidden = false;
  }
}

// ---------- "URL kopieren": Link mit den aktuellen Eingaben (#…), auch in der App ohne Adresszeile ----------
// Das Tool hält die Adresse selbst aktuell (history.replaceState bei jeder Eingabe).
{
  const b = document.getElementById('copy-url');
  if (b && navigator.clipboard) {
    const label = b.textContent;
    let timer = 0;
    b.hidden = false;
    b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        b.textContent = 'Link kopiert';
      } catch (e) {
        b.textContent = 'Kopieren nicht möglich';
      }
      clearTimeout(timer);
      timer = window.setTimeout(() => { b.textContent = label; }, 1600);
    });
  }
}

// ---------- Drucken / PDF: Rechenweg (<details class="steps">) offen ----------
window.addEventListener('beforeprint', () => {
  document.querySelectorAll<HTMLDetailsElement>('details.steps').forEach(d => { d.open = true; });
});

// ---------- App (PWA) ----------
// Besucherstatistik (Umami): zählen, wie oft ein Tool als App installiert wird (nur der Name des Tools)
window.addEventListener('appinstalled', () => {
  (window as { umami?: { track: (name: string, data?: object) => void } }).umami?.track('App installiert', { tool: slug });
});
// Offline-Betrieb: Service Worker nur für dieses Tool (Scope /tools/<slug>/), nicht in "npm run dev"
if (import.meta.env.PROD && slug && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const scope = '/tools/' + slug + '/';
    navigator.serviceWorker.register(scope + 'sw.js', { scope }).catch(() => { /* ohne Offline-Betrieb weiter */ });
  });
}
