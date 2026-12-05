const CATALOG_KEY = "achievement-alert-custom-v1";

const editorForm = document.getElementById(
    "achievement-editor"
);

const editorStatus = document.getElementById(
    "editor-status"
);

const catalogList = document.getElementById(
    "custom-achievements"
);

const saveAchievementButton = document.getElementById(
    "save-achievement"
);

const cancelEditButton = document.getElementById(
    "cancel-edit"
);

let editingId = null;

function isValidAchievement(item) {
    return (
        item != null &&
        typeof item.id === "string" &&
        item.id.startsWith("custom_") &&
        item.id.length <= 100 &&

        typeof item.title === "string" &&
        item.title.trim().length > 0 &&
        item.title.length <= 80 &&

        typeof item.description === "string" &&
        item.description.length <= 160 &&

        typeof item.icon === "string" &&
        item.icon.trim().length > 0 &&
        item.icon.length <= 24 &&

        ["common", "rare", "epic", "legendary"]
            .includes(item.rarity) &&

        Number.isInteger(item.reward) &&
        item.reward >= 0 &&
        item.reward <= 100000
    );
}

function loadCatalog() {
    try {
        const data = JSON.parse(
            localStorage.getItem(CATALOG_KEY) ?? "[]"
        );

        return Array.isArray(data)
            ? data.filter(isValidAchievement)
            : [];

    } catch (error) {
        console.warn("Catalog load failed:", error);
        return [];
    }
}

let customAchievements = loadCatalog();

function saveCatalog(items = customAchievements) {
    try {
        localStorage.setItem(
            CATALOG_KEY,
            JSON.stringify(items)
        );

        return true;

    } catch (error) {
        console.warn("Catalog save failed:", error);
        return false;
    }
}

function showEditorMessage(message, error = false) {
    editorStatus.textContent = message;
    editorStatus.dataset.error = String(error);
}

function resetEditor() {
    editorForm.reset();

    editingId = null;

    saveAchievementButton.textContent =
        "Создать достижение";

    cancelEditButton.hidden = true;
}

editorForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const formData = new FormData(editorForm);

    const achievement = {
        id: editingId ?? `custom_${crypto.randomUUID()}`,

        title: String(formData.get("title")).trim(),

        description: String(
            formData.get("description")
        ).trim(),

        icon: String(formData.get("icon")).trim(),

        rarity: formData.get("rarity"),

        reward: Number(formData.get("reward"))
    };

    if (!isValidAchievement(achievement)) {
        showEditorMessage("Некорректные данные", true);
        return;
    }

    if (editingId) {
        customAchievements = customAchievements.map(
            item => item.id === editingId
                ? achievement
                : item
        );

    } else {
        customAchievements.push(achievement);
    }

    const saved = saveCatalog();

    resetEditor();
    renderCatalog();

    showEditorMessage(
        saved
            ? "Достижение сохранено"
            : "Не удалось сохранить в LocalStorage",
        !saved
    );
});

function editAchievement(item) {
    editingId = item.id;

    const fields = [
        "title",
        "description",
        "icon",
        "rarity",
        "reward"
    ];

    fields.forEach(field => {
        editorForm.elements.namedItem(field).value =
            item[field];
    });

    saveAchievementButton.textContent =
        "Сохранить изменения";

    cancelEditButton.hidden = false;

    editorForm.elements.namedItem("title").focus();
}

cancelEditButton.addEventListener("click", resetEditor);

function deleteAchievement(item) {
    if (!confirm(`Удалить "${item.title}"?`)) {
        return;
    }

    customAchievements = customAchievements.filter(
        achievement => achievement.id !== item.id
    );

    if (editingId === item.id) {
        resetEditor();
    }

    const saved = saveCatalog();

    renderCatalog();

    showEditorMessage(
        saved
            ? "Достижение удалено"
            : "Не удалось сохранить изменения",
        !saved
    );
}

function showAchievement(item) {
    const sent = connection.send({
        type: "unlock",

        id: item.id,

        achievement: {
            title: item.title,
            description: item.description,
            icon: item.icon,
            rarity: item.rarity,
            reward: item.reward
        },

        settings: widgetSettings
    });

    showEditorMessage(
        sent
            ? "Событие отправлено"
            : "Нет подключения к серверу",
        !sent
    );
}

function createEditorButton(label, handler) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = label;

    button.addEventListener("click", handler);

    return button;
}

function renderCatalog() {
    catalogList.replaceChildren();

    if (customAchievements.length === 0) {
        const empty = document.createElement("p");

        empty.textContent = "Нет собственных достижений";

        catalogList.appendChild(empty);
        return;
    }

    customAchievements.forEach(item => {
        const card = document.createElement("article");

        card.className = "custom-achievement";
        card.dataset.rarity = item.rarity;

        const title = document.createElement("strong");

        title.textContent =
            `${item.icon} ${item.title}`;

        const description = document.createElement("p");

        description.textContent = item.description;

        const metadata = document.createElement("p");

        metadata.textContent =
            `${item.rarity.toUpperCase()} · +${item.reward} XP`;

        const actions = document.createElement("div");

        actions.className = "editor-actions";

        actions.append(
            createEditorButton(
                "Показать",
                () => showAchievement(item)
            ),

            createEditorButton(
                "Изменить",
                () => editAchievement(item)
            ),

            createEditorButton(
                "Удалить",
                () => deleteAchievement(item)
            )
        );

        card.append(
            title,
            description,
            metadata,
            actions
        );

        catalogList.appendChild(card);
    });
}

renderCatalog();

