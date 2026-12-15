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
