let audioContext = null;
let audioReady = Promise.resolve(false);

function prepareAudio() {
    try {
        if (!audioContext) {
            audioContext = new AudioContext();
        }

        audioReady = audioContext.state === "running"
            ? Promise.resolve(true)
            : audioContext.resume().then(
                () => true,
                () => false
            );

    } catch (error) {
        console.warn("Audio initialization failed:", error);
        audioReady = Promise.resolve(false);
    }
}

function playTone(frequency, start, duration, type) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = type;

    oscillator.frequency.setValueAtTime(
        frequency,
        start
    );

    const end = start + duration;

    const peak = Math.max(
        0.0001,
        0.12 * (widgetSettings.volume / 100)
    );

    gain.gain.setValueAtTime(0.0001, start);

    gain.gain.exponentialRampToValueAtTime(
        peak,
        start + 0.015
    );

    gain.gain.exponentialRampToValueAtTime(
        0.0001,
        end
    );

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    oscillator.start(start);
    oscillator.stop(end + 0.01);

    oscillator.addEventListener("ended", () => {
        oscillator.disconnect();
        gain.disconnect();
    }, { once: true });
}

const soundProfiles = {
    common: {
        notes: [523.25, 659.25],
        wave: "sine",
        interval: 0.12,
        duration: 0.2
    },

    rare: {
        notes: [392.00, 523.25, 659.25],
        wave: "triangle",
        interval: 0.12,
        duration: 0.25
    },

    epic: {
        notes: [440.00, 523.25, 659.25, 880.00],
        wave: "sine",
        interval: 0.14,
        duration: 0.4
    },

    legendary: {
        notes: [392.00, 493.88, 587.33, 783.99, 987.77],
        wave: "triangle",
        interval: 0.15,
        duration: 0.5
    }
};

async function playAchievementSound(rarity) {
    const requestedAt = performance.now();

    try {
        const ready = await audioReady;

        if (
            !ready ||
            audioContext?.state !== "running" ||
            performance.now() - requestedAt > 1000 ||
            widgetSettings.volume <= 0
        ) {
            return;
        }

        const profile =
            soundProfiles[rarity] ?? soundProfiles.common;

        const start = audioContext.currentTime + 0.03;

        profile.notes.forEach((frequency, index) => {
            playTone(
                frequency,
                start + index * profile.interval,
                profile.duration,
                profile.wave
            );
        });

    } catch (error) {
        console.warn("Sound playback failed:", error);
    }
}