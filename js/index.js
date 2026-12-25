const roll = document.getElementById("roll-d20");
const result = roll.nextElementSibling;
roll.addEventListener("click", () => {
  result.textContent = 1 + Math.floor(Math.random() * 20);
});

