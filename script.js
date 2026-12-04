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

    achievement.hidden = false;

    achievement.classList.remove(
        "is-entering",
        "is-leaving"
    );

    void achievement.offsetWidth;

    achievement.classList.add("is-entering");

    setTimeout(hideAchievement, 4000);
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

    achievement.classList.remove("is-leaving");

    isPlaying = false;

    playNextAchievement();
});

const buttons = document.querySelectorAll("[data-achievement]");

buttons.forEach((button) => {
    button.addEventListener("click", () => {
        const id = button.dataset.achievement;

        unlockAchievement(id);
    });
});