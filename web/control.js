const controls = {
    volume: document.getElementById("setting-volume"),
    duration: document.getElementById("setting-duration"),
    particles: document.getElementById("setting-particles"),
    position: document.getElementById("setting-position"),
    theme: document.getElementById("setting-theme")
};

const resetButton = document.getElementById("reset-settings");

function renderSettings() {
    controls.volume.value = widgetSettings.volume;
    controls.duration.value = widgetSettings.duration;
    controls.particles.value = widgetSettings.particles;
    controls.position.value = widgetSettings.position;
    controls.theme.value = widgetSettings.theme;

    document.getElementById("volume-value").textContent =
        `${widgetSettings.volume}%`;

    document.getElementById("duration-value").textContent =
        `${widgetSettings.duration} сек.`;

    document.getElementById("particles-value").textContent =
        `${widgetSettings.particles}%`;
}

function publishSettings() {
    saveSettings();

    connection.send({
        type: "settings",
        settings: widgetSettings
    });
}

Object.entries(controls).forEach(([key, control]) => {
    const isSelect = control.tagName === "SELECT";

    const eventName = isSelect ? "change" : "input";

    control.addEventListener(eventName, () => {
        widgetSettings[key] = isSelect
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

const statusElement = document.getElementById(
    "connection-status"
);

function updateConnectionStatus(state) {
    const labels = {
        connected: "Подключено к серверу",
        connecting: "Подключение...",
        disconnected: "Соединение потеряно"
    };

    statusElement.dataset.state = state;
    statusElement.textContent = labels[state];

    buttons.forEach((button) => {
        button.disabled = state !== "connected";
    });
}

const connection = createConnection("control", {
    onStatus: updateConnectionStatus,

    onOpen: (send) => {
        send({
            type: "settings",
            settings: widgetSettings
        });

        window.dispatchEvent(
            new Event("history-updated")
        );
    },

    onMessage: (message) => {
        if (message.type === "history_updated") {
            window.dispatchEvent(
                new Event("history-updated")
            );
        }

        if (message.type === "history_error") {
            window.dispatchEvent(
                new CustomEvent("history-error", {
                    detail: message.message
                })
            );
        }
    }
});

buttons.forEach((button) => {
    button.addEventListener("click", () => {
        connection.send({
            type: "unlock",
            id: button.dataset.achievement,
            settings: widgetSettings
        });
    });
});

renderSettings();