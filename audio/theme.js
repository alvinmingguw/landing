(function () {
  "use strict";
  window.installStudioTheme = function (button, { onTheme, onReaction } = {}) {
    if (!button || button.dataset.themeReady) return;
    button.dataset.themeReady = "true";
    const root = document.documentElement;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let desired = root.classList.contains("dark"), revision = 0, transition, animation, veil;
    const sync = (dark) => {
      root.classList.toggle("dark", dark);
      button.setAttribute("aria-pressed", String(dark));
      onTheme?.(dark);
    };
    sync(desired);
    button.addEventListener("click", () => {
      const id = ++revision;
      const target = desired = !desired;
      animation?.cancel();
      transition?.skipTransition();
      veil?.remove();
      transition = animation = veil = null;
      try { localStorage.setItem("sm-theme", target ? "dark" : "light"); } catch {}
      const apply = () => { if (revision === id) sync(target); };
      const react = () => { if (revision === id && !reduced.matches) onReaction?.(target); };
      if (reduced.matches) { apply(); return; }
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
      const circle = (r) => "circle(" + r + "px at " + x + "px " + y + "px)";
      const easing = "cubic-bezier(.69,.01,.23,1)";
      if (typeof document.startViewTransition === "function" && typeof root.animate === "function") {
        try {
          const current = transition = document.startViewTransition(apply);
          current.ready.then(() => {
            if (id !== revision) return;
            animation = root.animate({clipPath:[circle(1),circle(radius)]},{
              duration:1120,easing, pseudoElement:"::view-transition-new(root)"
            });
          }).catch(apply);
          current.finished.then(react, apply);
          return;
        } catch {}
      }
      // Older engines still get a circular, click-through accent wash.
      apply();
      if (typeof root.animate === "function") {
        const sheet = veil = document.createElement("div");
        sheet.className = "theme-wash";
        sheet.setAttribute("aria-hidden", "true");
        document.body.append(sheet);
        animation = sheet.animate([{clipPath:circle(1),opacity:.60},{clipPath:circle(radius),opacity:0}],{duration:920,easing});
        animation.finished.then(() => { sheet.remove(); react(); }, () => sheet.remove());
      } else react();
    });
  };
})();
