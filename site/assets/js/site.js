// Basho Projects — small site behaviours

// Contact-form enquiries and guest-list sign-ups are emailed via FormSubmit
// (formsubmit.co) to FORM_TO, with a copy to FORM_CC. Left empty, forms open WhatsApp instead.
const FORM_TO = "laskarbebop@gmail.com";
const FORM_CC = "thomasbebopjakarta@gmail.com";
// Web3Forms access keys (web3forms.com), one per inbox. When set, these are used
// instead of FormSubmit; each key delivers to the email it was created for.
// Every submission is sent through each form, so each lead reaches every inbox below.
const WEB3FORMS_KEYS = [
  "406b0a11-d901-44cc-8a6e-754614f54aaa", // form "bashoprojects.com" → thomasbebopjkt@gmail.com
  "d9019d5d-1b7f-4b34-87a4-36c5b986a880", // form "bashoprojects.com (copy 2)" → bashoprojects@gmail.com
  "67722454-1a51-4e12-8f64-fe20f199fb14", // form "bashoprojects.com (laskar)" → laskarbebop@gmail.com
];
const FORM_ENDPOINT = WEB3FORMS_KEYS.length || FORM_TO ? "on" : "";
const WHATSAPP_NUMBER = document.body.dataset.wa || "628214401216"; // venue pages set data-wa; elsewhere The Bluebell

// GA4 events, one per WhatsApp number and one per email form. Mark these as key events in GA4.
// Every WhatsApp contact also sends whatsapp_click with a venue parameter.
const WA_VENUES = {
  "628214401216": "bluebell",
  "6285286147342": "briq",
  "628132229293": "bebop",
};
function track(name, params) {
  if (typeof gtag === "function") gtag("event", name, params || {});
}
function trackWhatsApp(number, params) {
  const venue = WA_VENUES[number];
  if (!venue) return;
  track(`whatsapp_${venue}`, params);
  track("whatsapp_click", { ...params, venue });
}
function openWhatsApp(text) {
  trackWhatsApp(WHATSAPP_NUMBER, { method: "form_fallback" });
  window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
}

async function sendForm(fields, subject) {
  if (WEB3FORMS_KEYS.length) {
    const results = await Promise.all(WEB3FORMS_KEYS.map((access_key) =>
      fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ ...fields, access_key, subject, from_name: "bashoprojects.com", page: location.href }),
      }).then((r) => r.json()).catch(() => ({ success: false }))));
    if (!results.some((r) => r.success)) throw new Error("Web3Forms failed");
    return;
  }
  return sendFormSubmit(fields, subject);
}

async function sendFormSubmit(fields, subject) {
  const FORM_ENDPOINT = `https://formsubmit.co/ajax/${FORM_TO}`;
  const res = await fetch(FORM_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      ...fields,
      _subject: subject,
      _cc: FORM_CC,
      _template: "table",
      _captcha: "false",
      page: location.href,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || String(json.success) !== "true") throw new Error(json.message || res.statusText);
}

document.addEventListener("DOMContentLoaded", () => {
  const body = document.body;
  const header = document.querySelector(".site-header");

  // Any click on a WhatsApp link, wherever it is on the page
  document.addEventListener("click", (e) => {
    const link = e.target.closest && e.target.closest('a[href^="https://wa.me/"]');
    if (!link) return;
    trackWhatsApp(link.href.replace("https://wa.me/", "").split(/[/?]/)[0], {
      method: "link",
      placement: link.closest(".site-footer") ? "footer" : "page",
      link_text: link.innerText.replace(/\s+/g, " ").trim(),
    });
  });

  // Mobile menu
  const toggle = document.querySelector(".menu-toggle");
  if (toggle) {
    toggle.addEventListener("click", () => {
      const open = body.classList.toggle("menu-open");
      toggle.setAttribute("aria-expanded", open);
    });
    document.querySelectorAll(".nav a").forEach((a) =>
      a.addEventListener("click", () => body.classList.remove("menu-open"))
    );
  }

  // Projects dropdown on touch / keyboard
  document.querySelectorAll(".nav-drop > button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const open = btn.parentElement.classList.toggle("open");
      btn.setAttribute("aria-expanded", open);
    });
  });

  // Header shadow on scroll
  const onScroll = () => header && header.classList.toggle("is-scrolled", window.scrollY > 10);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  // Reveal on scroll
  const items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach((el) => io.observe(el));
  }
  // Never leave content hidden if the observer is slow or unsupported
  setTimeout(() => items.forEach((el) => el.classList.add("is-in")), "IntersectionObserver" in window ? 2500 : 0);

  // Contact forms
  document.querySelectorAll("form[data-contact]").forEach((form) => {
    const status = form.querySelector(".form-status");
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      const kind = data.get("enquiry_type") || "Enquiry";
      const toWhatsApp = () => {
        const text =
          `Hello Basho Projects — ${kind}\n\n${data.get("message")}\n\n` +
          `${data.get("first_name")} ${data.get("last_name")}\n${data.get("email")}`;
        openWhatsApp(text);
      };
      if (FORM_ENDPOINT) {
        status.textContent = "Sending…";
        try {
          const fields = Object.fromEntries(data.entries());
          fields.name = `${fields.first_name || ""} ${fields.last_name || ""}`.trim();
          await sendForm(fields, `${kind}: ${fields.name} — bashoprojects.com`);
          track("email_contact", { enquiry_type: kind });
          form.reset();
          status.textContent = "Thank you. We'll be in touch shortly.";
        } catch (err) {
          // Never lose an enquiry: fall back to WhatsApp with the message filled in
          status.textContent = "Our inbox didn't answer, so we've opened WhatsApp with your message.";
          toWhatsApp();
        }
        return;
      }
      toWhatsApp();
      status.textContent = "Opening WhatsApp…";
    });
  });

  // Footer year
  document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));

  // "Open now" badges. data-hours is JSON: { "0": [[18, 26]], ... } keyed by
  // weekday (0 = Sunday), hours in 24h Jakarta time; 26 means 02:00 next day.
  document.querySelectorAll("[data-hours]").forEach((el) => {
    let spec;
    try { spec = JSON.parse(el.dataset.hours); } catch (e) { return; }
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23",
    }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
    const now = Number(get("hour")) + Number(get("minute")) / 60;
    const fmt = (h) => `${String(Math.floor(h % 24)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;
    const today = spec[day] || [];
    const yesterday = spec[(day + 6) % 7] || [];
    const lateFromYesterday = yesterday.find(([, c]) => c > 24 && now < c - 24);
    const openToday = today.find(([o, c]) => now >= o && now < c);
    if (lateFromYesterday || openToday) {
      const close = (lateFromYesterday || openToday)[1];
      el.textContent = el.dataset.late && close >= 26 ? "Open now · till late" : `Open now · until ${fmt(close)}`;
      el.classList.add("is-open");
    } else {
      const next = today.find(([o]) => o > now);
      el.textContent = next ? `Opens today at ${fmt(next[0])}` : "Closed now · see hours below";
    }
  });

  // Promos with an 'until' date disappear the day after it passes (Jakarta time)
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  document.querySelectorAll(".promo[data-until]").forEach((p) => {
    if (p.dataset.until < today) p.hidden = true;
  });
  document.querySelectorAll(".vx-now").forEach((sec) => {
    if (!sec.querySelector(".promo:not([hidden])")) sec.hidden = true;
  });

  // WiFi landing: the venue's captive portal sends guests to e.g. /bebop/?wifi
  const params = new URLSearchParams(location.search);
  const fromWifi = params.has("wifi") || params.get("utm_source") === "wifi";
  const venueName = document.querySelector(".vx-name")?.innerText.replace(/\s+/g, " ").trim();
  if (fromWifi && venueName && header) {
    const bar = document.createElement("div");
    bar.className = "wifi-hello is-on";
    bar.innerHTML = `Welcome to <b>${venueName}</b> — you’re on our WiFi.<a href="#now-on">See what’s on ↓</a>`;
    header.insertAdjacentElement("afterend", bar);
  }

  // Newsletter popup: shows once per visitor after a short delay or when they
  // scroll most of the way down. Dismissal is remembered in this browser.
  // WiFi guests see it sooner, since they're in the room right now.
  const nl = document.querySelector(".nl");
  if (nl) {
    const KEY = "basho-nl-dismissed";
    const seen = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
    const remember = () => { try { localStorage.setItem(KEY, Date.now()); } catch (e) {} };
    const open = () => { if (!seen() && !nl.classList.contains("is-open")) nl.classList.add("is-open"); };
    const close = () => { nl.classList.remove("is-open"); remember(); };
    if (fromWifi && venueName) {
      const t = nl.querySelector("#nl-title");
      if (t) t.innerHTML = `Enjoying ${venueName}? <span class="serif">Stay in the loop.</span>`;
    }
    if (!seen()) {
      setTimeout(open, fromWifi ? 4000 : 14000);
      window.addEventListener("scroll", function onDeep() {
        if (window.scrollY > document.body.scrollHeight * 0.55) { open(); window.removeEventListener("scroll", onDeep); }
      }, { passive: true });
    }
    nl.querySelector(".nl__close").addEventListener("click", close);
    document.addEventListener("keydown", (e) => e.key === "Escape" && nl.classList.contains("is-open") && close());
  }

  document.querySelectorAll("form[data-newsletter]").forEach((form) => {
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const email = new FormData(form).get("email");
      const note = form.parentElement.querySelector(".nl__note") || form.nextElementSibling;
      if (FORM_ENDPOINT) {
        try {
          const source = fromWifi && venueName ? `WiFi at ${venueName}` : location.pathname;
          await sendForm({ email, list: "Guest list (newsletter)", source }, `New guest-list sign-up (${source}): ${email}`);
          track("email_newsletter", { source });
          form.reset();
          if (note) note.textContent = "You're on the list. See you at the bar.";
        } catch (err) {
          const text = `Hi Basho, please add me to the guest list: ${email}`;
          openWhatsApp(text);
          if (note) note.textContent = "Our inbox didn't answer, so we've opened WhatsApp to confirm.";
        }
      } else {
        const text = `Hi Basho, please add me to the guest list: ${email}`;
        openWhatsApp(text);
        if (note) note.textContent = "Opening WhatsApp to confirm…";
      }
      try { localStorage.setItem("basho-nl-dismissed", Date.now()); } catch (e) {}
    });
  });
});
