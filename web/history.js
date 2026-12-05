const historyFilter = document.getElementById(
    "history-rarity"
);

const historyList = document.getElementById(
    "history-list"
);

const historyStatus = document.getElementById(
    "history-status"
);

let historyRequestId = 0;

async function loadHistory() {
    const requestId = ++historyRequestId;

    const params = new URLSearchParams({
        limit: "100"
    });

    if (historyFilter.value) {
        params.set("rarity", historyFilter.value);
    }

    try {
        const response = await fetch(
            `/api/history?${params}`
        );

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (requestId !== historyRequestId) {
            return;
        }

        renderHistory(data);

    } catch (error) {
        if (requestId !== historyRequestId) {
            return;
        }

        historyStatus.textContent =
            "Не удалось загрузить историю";

        console.warn(error);
    }
}

function renderHistory(data) {
    document.getElementById("history-count")
        .textContent = data.stats.total_count;

    document.getElementById("history-xp")
        .textContent = data.stats.total_xp;

    document.getElementById("history-legendary")
        .textContent = data.stats.legendary_count;

    historyList.replaceChildren();

    data.items.forEach(item => {
        const card = document.createElement("article");

        card.className = "history-item";
        card.dataset.rarity = item.rarity;

        const title = document.createElement("strong");

        title.textContent =
            `${item.icon} ${item.title}`;

        const description = document.createElement("p");

        description.textContent = item.description;

        const metadata = document.createElement("p");

        const date = new Date(item.created_at)
            .toLocaleString("ru-RU");

        metadata.textContent =
            `${item.rarity.toUpperCase()} · ` +
            `+${item.reward} XP · ${date}`;

        card.append(
            title,
            description,
            metadata
        );

        historyList.appendChild(card);
    });

    historyStatus.textContent =
        `Показано: ${data.items.length} ` +
        `из ${data.stats.total_count}`;
}

historyFilter.addEventListener(
    "change",
    loadHistory
);

document.getElementById("refresh-history")
    .addEventListener("click", loadHistory);

window.addEventListener(
    "history-updated",
    loadHistory
);

window.addEventListener("history-error", (event) => {
    historyStatus.textContent = event.detail;
});

loadHistory();

