export const NOSTALGIA_PALETTE = [
  "#7F7F7F",
  "#634194",
  "#FFFD61",
  "#ED8433"
];

const STORAGE_KEY = "pacman-nostalgia-mode";

export function getNostalgiaMode() {
  try {
    const savedSetting = localStorage.getItem(STORAGE_KEY);
    if (savedSetting !== null) return savedSetting === "true";
    return new URLSearchParams(location.search).get("nostalgia") === "1";
  } catch {
    return new URLSearchParams(location.search).get("nostalgia") === "1";
  }
}

export function bindNostalgiaToggle(onChange) {
  const button = document.querySelector("#nostalgia-toggle");
  let enabled = getNostalgiaMode();

  function update(nextEnabled, persist = false) {
    enabled = nextEnabled;
    document.body.classList.toggle("nostalgia-mode", enabled);
    button?.setAttribute("aria-pressed", String(enabled));

    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, String(enabled));
      } catch {
        // Keep the control usable if browser storage is unavailable.
      }
    }

    onChange(enabled);
  }

  button?.addEventListener("click", () => update(!enabled, true));
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) update(event.newValue === "true");
  });

  update(enabled);
}