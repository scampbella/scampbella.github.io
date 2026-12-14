// Run before first paint so following a link keeps the selected palette.
const root = document.documentElement;
try {
    root.classList.toggle("dark", localStorage.getItem("theme") === "dark");
} catch {
    // Storage can be disabled. The switch still works on this page.
}

document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.querySelector(".theme");
    toggle.setAttribute("aria-pressed", root.classList.contains("dark"));
    toggle.addEventListener("click", () => {
        const dark = root.classList.toggle("dark");
        toggle.setAttribute("aria-pressed", dark);
        try {
            localStorage.setItem("theme", dark ? "dark" : "light");
        } catch {
            // Use the in-memory selection until navigation.
        }
    });
});
