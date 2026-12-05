const CATALOG_FORMAT = "achievement-alert/catalog";
const CATALOG_VERSION = 1;

const exportCatalogButton = document.getElementById(
    "export-catalog"
);

const importCatalogButton = document.getElementById(
    "import-catalog"
);

const catalogFileInput = document.getElementById(
    "catalog-file"
);

const importMode = document.getElementById(
    "import-mode"
);

function exportCatalog() {
    const data = {
        format: CATALOG_FORMAT,

        version: CATALOG_VERSION,

        exportedAt: new Date().toISOString(),

        achievements: customAchievements
    };

    const json = JSON.stringify(data, null, 4);

    const blob = new Blob(
        [json],
        { type: "application/json" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    const date = new Date()
        .toISOString()
        .slice(0, 10);

    link.href = url;

    link.download =
        `achievement-alert-catalog-${date}.json`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);

    showEditorMessage("Коллекция экспортирована");
}

exportCatalogButton.addEventListener(
    "click",
    exportCatalog
);

function parseCatalogFile(text) {
    let data;

    try {
        data = JSON.parse(text);

    } catch {
        throw new Error("Некорректный JSON-файл");
    }

    if (
        data?.format !== CATALOG_FORMAT ||
        data?.version !== CATALOG_VERSION ||
        !Array.isArray(data.achievements)
    ) {
        throw new Error(
            "Неподдерживаемый формат или версия каталога"
        );
    }

    const seen = new Set();

    return data.achievements.map((item, index) => {
        if (!isValidAchievement(item)) {
            throw new Error(
                `Некорректное достижение №${index + 1}`
            );
        }

        if (seen.has(item.id)) {
            throw new Error(
                `Повторяющийся ID в файле: ${item.id}`
            );
        }

        seen.add(item.id);

        const {
            id,
            title,
            description,
            icon,
            rarity,
            reward
        } = item;

        return {
            id,
            title: title.trim(),
            description: description.trim(),
            icon: icon.trim(),
            rarity,
            reward
        };
    });
}

function mergeCatalog(current, incoming) {
    const ids = new Set(
        current.map(item => item.id)
    );

    const added = incoming.filter(
        item => !ids.has(item.id)
    );

    return {
        items: [...current, ...added],
        added: added.length,
        skipped: incoming.length - added.length
    };
}

importCatalogButton.addEventListener("click", () => {
    catalogFileInput.click();
});

catalogFileInput.addEventListener("change", async () => {
    const file = catalogFileInput.files[0];

    if (!file) {
        return;
    }

    const mode = importMode.value;

    try {
        if (file.size > 2 * 1024 * 1024) {
            throw new Error("Файл превышает 2 МБ");
        }

        const text = await file.text();

        const incoming = parseCatalogFile(text);

        let result;

        if (mode === "replace") {
            const confirmed = confirm(
                `Заменить текущую коллекцию ` +
                `(${customAchievements.length} достижений) ` +
                `на новую (${incoming.length})?\n` +
                `Текущая форма редактирования будет сброшена.`
            );

            if (!confirmed) {
                showEditorMessage("Импорт отменён");
                return;
            }

            result = {
                items: incoming,
                added: incoming.length,
                skipped: 0
            };

        } else {
            result = mergeCatalog(
                customAchievements,
                incoming
            );
        }

        if (!saveCatalog(result.items)) {
            throw new Error(
                "Не удалось сохранить новую коллекцию. " +
                "Исходные данные не изменены."
            );
        }

        customAchievements = result.items;

        if (mode === "replace") {
            resetEditor();
        }

        renderCatalog();

        showEditorMessage(
            mode === "replace"
                ? `Коллекция восстановлена: ${incoming.length}`
                : `Добавлено: ${result.added}. ` +
                  `Пропущено: ${result.skipped}`
        );

    } catch (error) {
        console.warn("Import failed:", error);

        showEditorMessage(error.message, true);

    } finally {
        catalogFileInput.value = "";
    }
});

