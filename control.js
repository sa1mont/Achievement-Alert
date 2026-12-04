const channel = new BroadcastChannel("achievement-alert");

const controls = {
    volume: document.getElementById("setting-volume"),
    duration: document.getElementById("setting-duration"),
    particles: document.getElementById("setting-particles"),
    position: document.getElementById("setting-position")
};

const resetButton = document.getElementById("reset-settings");

function renderSettings() {
    controls.volume.value = widgetSettings.volume;
    controls.duration.value = widgetSettings.duration;
    controls.particles.value = widgetSettings.particles;
    controls.position.value = widgetSettings.position;

    document.getElementById("volume-value").textContent =
        `${widgetSettings.volume}%`;

    document.getElementById("duration-value").textContent =
        `${widgetSettings.duration} сек.`;

    document.getElementById("particles-value").textContent =
        `${widgetSettings.particles}%`;
}

function publishSettings() {
    saveSettings();

    channel.postMessage({
        type: "settings",
        settings: widgetSettings
    });
}

Object.entries(controls).forEach(([key, control]) => {
    const eventName = key === "position"
        ? "change"
        : "input";

    control.addEventListener(eventName, () => {
        widgetSettings[key] = key === "position"
            ? control.value
            : Number(control.value);

        renderSettings();
        publishSettings();
    });
});

resetButton.addEventListener("click", () => {
    widgetSettings = { ...defaultSettings };

    renderSettings();
    publishSettings();
});

const buttons = document.querySelectorAll(
    "[data-achievement]"
);

buttons.forEach((button) => {
    button.addEventListener("click", () => {
        channel.postMessage({
            type: "unlock",
            id: button.dataset.achievement,
            settings: widgetSettings
        });
    });
});

renderSettings();

