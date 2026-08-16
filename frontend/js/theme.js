(function () {
  const THEMES = ["light", "dark", "cielo"];
  const STORAGE_KEY = "akashi-theme";

  function apply(theme) {
    const root = document.documentElement;
    if (!THEMES.includes(theme)) theme = "light";

    if (theme === "light") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", theme);
    }
    root.style.colorScheme = theme;

    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (_) {}

    document.querySelectorAll("[data-theme-option]").forEach(function (el) {
      el.classList.toggle("active", el.dataset.themeOption === theme);
    });
  }

  function init() {
    let initial = null;
    try {
      initial = localStorage.getItem(STORAGE_KEY);
    } catch (_) {}

    if (!initial && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      initial = "dark";
    }
    apply(initial);

    document.querySelectorAll("[data-theme-option]").forEach(function (el) {
      el.addEventListener("click", function () {
        apply(el.dataset.themeOption);
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
