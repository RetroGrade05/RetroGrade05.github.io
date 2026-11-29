// Click-to-zoom for gallery images.
const box = document.querySelector(".lightbox");
if (box) {
  const big = box.querySelector("img");
  const close = () => { box.hidden = true; big.src = ""; };
  document.querySelectorAll("img[data-zoom]").forEach((img) => {
    img.addEventListener("click", () => { big.src = img.src; big.alt = img.alt; box.hidden = false; });
  });
  box.addEventListener("click", close);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
}
