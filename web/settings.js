const STORAGE_KEY = "achievement-alert-settings";

const defaultSettings = {
    volume: 50,
    duration: 4,
    particles: 100,
    position: "top-right",
    theme: "default"
};

function normalizeSettings(data) {
    const settings = {
        ...defaultSettings,
        ...data
    };

    const positions = [
        "top-right",
        "top-left",
        "bottom-right",
        "bottom-left"
    ];

    const clamp = (value, fallback, min, max) => {
        return Number.isFinite(value)
            ? Math.min(max, Math.max(min, value))
            : fallback;
    };

    return {
        volume: clamp(settings.volume, 50, 0, 100),
        duration: clamp(settings.duration, 4, 3, 10),
        particles: clamp(settings.particles, 100, 0, 200),

        position: positions.includes(settings.position)
            ? settings.position
            : "top-right",
        
        theme: [
            "default",
            "classic-rpg",
            "cyberpunk"
        ].includes(settings.theme)
            ? settings.theme
            : "default"
    };
}

function loadSettings() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(STORAGE_KEY)
        );

        return normalizeSettings(saved);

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