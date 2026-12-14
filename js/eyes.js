const eyes = document.querySelectorAll(".eyes span");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function look(event) {
    if (reducedMotion.matches) return;
    for (const eye of eyes) {
        const box = eye.getBoundingClientRect();
        const x = event.clientX - box.x - box.width / 2;
        const y = event.clientY - box.y - box.height / 2;
        // Ease the gaze toward the center when the pointer is close.
        const distance = Math.hypot(x, y) + 32;
        eye.style.setProperty("--gaze", `translate(${7 * x / distance}px, ${9 * y / distance}px)`);
    }
}

document.addEventListener("pointermove", look);
document.addEventListener("pointerdown", look);
document.documentElement.addEventListener("pointerleave", event => {
    if (event.pointerType === "mouse") {
        for (const eye of eyes) eye.style.removeProperty("--gaze");
    }
});
