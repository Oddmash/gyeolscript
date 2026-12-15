const commands = {
  pnpm: ["pnpm add -D", "pnpm exec gyeolscript --version"],
  npm: ["npm install -D", "npm exec -- gyeolscript --version"],
  yarn: ["yarn add -D", "yarn gyeolscript --version"],
};
const code = document.querySelector("#install-command");
const packageSpec = code.dataset.package;
const feedback = document.querySelector("#feedback");
const copy = document.querySelector("#copy");

for (const option of document.querySelectorAll('[name="manager"]')) {
  if (option.checked) render(option.value);
  option.addEventListener("change", () => render(option.value));
}

function render(manager) {
  const [install, verify] = commands[manager];
  code.textContent = `${install} ${packageSpec}\n${verify}`;
  feedback.textContent = "";
}

document.querySelector(".options").hidden = false;
copy.hidden = false;
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(code.textContent);
    feedback.textContent = "Commands copied.";
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
    feedback.textContent = "Copy the selected commands.";
  }
});

const wildlife = document.querySelector(".wildlife");
let heroInView = false;

// Keep each encounter on its original timeline while the hero is offscreen or the tab is hidden.
function updateWildlife() {
  const watching = heroInView && !document.hidden;
  if (watching) wildlife.classList.add("has-started");
  wildlife.classList.toggle("is-watching", watching);
}

const heroObserver = new IntersectionObserver(([entry]) => {
  heroInView = entry.isIntersecting && entry.intersectionRatio >= 0.25;
  updateWildlife();
}, { threshold: 0.25 });
heroObserver.observe(document.querySelector(".hero"));
document.addEventListener("visibilitychange", updateWildlife);
