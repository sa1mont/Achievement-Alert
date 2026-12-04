const STORAGE_KEY = "achievement-alert-settings";

const defaultSettings = {
    volume: 50,
    duration: 4,
    particles: 100,
    position: "top-right"
};

function loadSettings() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(STORAGE_KEY)
        );

        return {
            ...defaultSettings,
            ...saved
        };

    } catch (error) {
        console.warn("Failed to load settings:", error);

        return { ...defaultSettings };
    }
}

let widgetSettings = loadSettings();

function saveSettings() {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(widgetSettings)
        );
    } catch (error) {
        console.warn("Failed to save settings:", error);
    }
}

const controls = {
    volume: document.getElementById("setting-volume"),
    duration: document.getElementById("setting-duration"),
    particles: document.getElementById("setting-particles"),
    position: document.getElementById("setting-position")
};

const settingsCard = document.getElementById("achievement");

const resetButton = document.getElementById("reset-settings");

function applySettings() {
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

    settingsCard.dataset.position = widgetSettings.position;
}

Object.entries(controls).forEach(([key, control]) => {
    const eventName =
        key === "position" ? "change" : "input";

    control.addEventListener(eventName, () => {
        widgetSettings[key] = key === "position"
            ? control.value
            : Number(control.value);

        applySettings();
        saveSettings();
    });
});

resetButton.addEventListener("click", () => {
    widgetSettings = { ...defaultSettings };

    applySettings();
    saveSettings();
});

applySettings();