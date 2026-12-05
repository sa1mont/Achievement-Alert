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

function getParticleParameters(theme) {
    switch (theme) {
        case "classic-rpg":
            return {
                dx: random(-160, 160),
                dy: -random(25, 65),

                size: random(8, 13),
                duration: random(1000, 1600),
                delay: random(650, 850)
            };

        case "cyberpunk":
            return {
                dx: random(80, 190) *
                    (Math.random() < 0.5 ? -1 : 1),

                dy: random(-25, 25),

                size: random(5, 9),
                duration: random(400, 800),
                delay: random(450, 700)
            };

        default:
            const angle = random(0, Math.PI * 2);

            return {
                dx: Math.cos(angle) * random(70, 210),
                dy: Math.sin(angle) * random(25, 100),

                size: random(4, 9),
                duration: random(750, 1300),
                delay: random(800, 1000)
            };
    }
}

function createParticles(rarity) {
    particleLayer.replaceChildren();

    if (window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches) {
        return;
    }

    const theme = achievement.dataset.theme ?? "default";

    const count = Math.round(
        (particleConfig[rarity] ?? 0) *
        widgetSettings.particles / 100
    );

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < count; i++) {
        const particle = document.createElement("span");

        particle.className = "achievement-particle";

        const params = getParticleParameters(theme);

        particle.style.setProperty("--dx", `${params.dx}px`);
        particle.style.setProperty("--dy", `${params.dy}px`);
        particle.style.setProperty("--size", `${params.size}px`);

        particle.style.setProperty(
            "--duration", `${params.duration}ms`
        );

        particle.style.setProperty(
            "--delay", `${params.delay}ms`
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