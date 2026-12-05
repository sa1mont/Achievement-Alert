const achievements = {
    first_commit: {
        title: "Первый коммит",
        description: "Начать разработку проекта",
        icon: "🏅",
        rarity: "common",
        reward: 50
    },

    bug_hunter: {
        title: "Охотник за багами",
        description: "Исправить сложную ошибку",
        icon: "🎯",
        rarity: "rare",
        reward: 150
    },

    creator: {
        title: "Создатель",
        description: "Завершить собственный проект",
        icon: "💎",
        rarity: "epic",
        reward: 500
    },

    master: {
        title: "Мастер своего дела",
        description: "Достичь великой цели",
        icon: "👑",
        rarity: "legendary",
        reward: 1000
    }
};

const achievement = document.getElementById("achievement");

const particleLayer = achievement.querySelector(
    ".achievement-particles"
);

const particleConfig = {
    common: 0,
    rare: 0,
    epic: 18,
    legendary: 36
};

function random(min, max) {
    return Math.random() * (max - min) + min;
}

function createParticles(rarity) {
    particleLayer.replaceChildren();

    if (window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches) {
        return;
    }

    const count = Math.round(
        (particleConfig[rarity] ?? 0) *
        widgetSettings.particles / 100
    );

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < count; i++) {
        const particle = document.createElement("span");

        particle.className = "achievement-particle";

        const angle = random(0, Math.PI * 2);

        const dx = Math.cos(angle) * random(70, 210);
        const dy = Math.sin(angle) * random(25, 100);

        particle.style.setProperty("--dx", `${dx}px`);
        particle.style.setProperty("--dy", `${dy}px`);

        particle.style.setProperty(
            "--size", `${random(2, 6)}px`
        );

        particle.style.setProperty(
            "--duration", `${random(750, 1300)}ms`
        );

        particle.style.setProperty(
            "--delay", `${random(650, 950)}ms`
        );

        fragment.appendChild(particle);
    }

    particleLayer.appendChild(fragment);
}

const elements = {
    icon: achievement.querySelector(".achievement-icon"),
    label: achievement.querySelector(".achievement-label"),
    title: achievement.querySelector(".achievement-title"),
    description: achievement.querySelector(".achievement-description"),
    reward: achievement.querySelector(".achievement-reward")
};

function renderAchievement(data) {
    achievement.dataset.rarity = data.rarity;

    elements.icon.textContent = data.icon;

    elements.label.textContent =
        `${data.rarity.toUpperCase()} ACHIEVEMENT`;

    elements.title.textContent = data.title;

    elements.description.textContent = data.description;

    elements.reward.textContent = `+${data.reward} XP`;
}

const queue = [];

let isPlaying = false;

function unlockAchievement(id) {
    const data = achievements[id];

    if (!data) {
        console.warn(`Achievement not found: ${id}`);
        return;
    }

    enqueueAchievement(data);
}

function enqueueAchievement(data) {
    queue.push(data);

    playNextAchievement();
}

function playNextAchievement() {
    if (isPlaying || queue.length === 0) {
        return;
    }

    isPlaying = true;

    const data = queue.shift();

    renderAchievement(data);

    achievement.dataset.theme = widgetSettings.theme;

    achievement.hidden = false;

    achievement.classList.remove(
        "is-entering",
        "is-leaving"
    );

    void achievement.offsetWidth;

    achievement.classList.add("is-entering");

    createParticles(data.rarity);

    prepareAudio();

    playAchievementSound(data.rarity);

    setTimeout(
        hideAchievement,
        widgetSettings.duration * 1000
    );
}

function hideAchievement() {
    achievement.classList.remove("is-entering");
    achievement.classList.add("is-leaving");
}

achievement.addEventListener("animationend", (event) => {
    if (
        event.target !== achievement ||
        event.animationName !== "achievement-exit"
    ) {
        return;
    }

    achievement.hidden = true;

    particleLayer.replaceChildren();

    achievement.classList.remove("is-leaving");

    isPlaying = false;

    playNextAchievement();

});

achievement.dataset.position =
    widgetSettings.position;

const connection = createConnection("overlay", {
    onMessage: (message) => {
        if (!message || typeof message !== "object") {
            return;
        }

        if (
            message.type === "settings" ||
            message.type === "unlock"
        ) {
            widgetSettings = normalizeSettings(
                message.settings
            );

            achievement.dataset.position =
                widgetSettings.position;
        }

        if (message.type === "unlock") {
            if (message.achievement) {
                enqueueAchievement(message.achievement);

            } else if (Object.hasOwn(achievements, message.id)) {
                unlockAchievement(message.id);
            }
        }
    }
});

document.addEventListener("click", prepareAudio);