const speedInput = document.getElementById("speed");
const speedValue = document.getElementById("speed-value");
const status = document.getElementById("status");

function showSpeed() {
  speedValue.value = `${speedInput.value}×`;
}

chrome.storage.sync.get({ speed: 2 }, (settings) => {
  const speed = Number(settings.speed);
  speedInput.value = Number.isFinite(speed) && speed >= 1.25 && speed <= 8 ? speed : 2;
  showSpeed();
});

speedInput.addEventListener("input", showSpeed);
speedInput.addEventListener("change", () => {
  chrome.storage.sync.set({ speed: Number(speedInput.value) }, () => {
    status.textContent = chrome.runtime.lastError ? "Couldn't save. Please try again." : "Saved";
  });
});
