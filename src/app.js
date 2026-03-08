(() => {
    const canvas = document.getElementById("simCanvas");
    const canvasWrap = document.getElementById("canvasWrap");
    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

    const stepCountEl = document.getElementById("stepCount");
    const antCountStatEl = document.getElementById("antCountStat");
    const antDirectionEl = document.getElementById("antDirection");
    const phaseValueEl = document.getElementById("phaseValue");
    const statusTextEl = document.getElementById("statusText");

    const gridSizeInput = document.getElementById("gridSize");
    const antCountInput = document.getElementById("antCount");
    const ruleStringInput = document.getElementById("ruleString");
    const visualModeInput = document.getElementById("visualMode");
    const speedInput = document.getElementById("speed");
    const speedLabelEl = document.getElementById("speedLabel");

    const toggleBtn = document.getElementById("toggleBtn");
    const stepBtn = document.getElementById("stepBtn");
    const skipBtn = document.getElementById("skipBtn");
    const jumpBtn = document.getElementById("jumpBtn");
    const resetBtn = document.getElementById("resetBtn");
    const applyBtn = document.getElementById("applyBtn");
    const presetButtons = document.querySelectorAll("[data-preset]");

    if (!ctx) {
        statusTextEl.textContent = "Canvas 2Dを初期化できませんでした";
        return;
    }

    const DIRECTION_GLYPHS = ["↑", "→", "↓", "←"];
    const DX = [0, 1, 0, -1];
    const DY = [-1, 0, 1, 0];
    const PRESETS = {
        classic: {
            label: "Highway Reveal",
            gridSize: 220,
            antCount: 1,
            ruleString: "RL",
            speed: 1800,
            visualMode: "classic",
            warmupCycles: 10500
        },
        storm: {
            label: "Neon Storm",
            gridSize: 180,
            antCount: 8,
            ruleString: "RLLR",
            speed: 2600,
            visualMode: "neon",
            warmupCycles: 4200
        },
        galaxy: {
            label: "Galaxy Heat",
            gridSize: 256,
            antCount: 5,
            ruleString: "RRLLLRLLR",
            speed: 2400,
            visualMode: "heat",
            warmupCycles: 3200
        }
    };

    const app = {
        gridSize: 128,
        antCount: 1,
        ruleString: "RL",
        visualMode: "classic",
        speed: 180,
        running: true,
        steps: 0,
        grid: null,
        visits: null,
        maxVisit: 1,
        ants: [],
        turns: [],
        palette: [],
        imageData: null,
        lastTimestamp: 0,
        accumulator: 0
    };

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function sanitizeRule(rule) {
        const cleaned = String(rule).toUpperCase().replace(/[^LR]/g, "");
        return cleaned.length > 0 ? cleaned : "RL";
    }

    function hslToRgb(h, s, l) {
        const sat = s / 100;
        const light = l / 100;
        const chroma = (1 - Math.abs(2 * light - 1)) * sat;
        const segment = h / 60;
        const x = chroma * (1 - Math.abs((segment % 2) - 1));
        let r1 = 0;
        let g1 = 0;
        let b1 = 0;

        if (segment >= 0 && segment < 1) {
            r1 = chroma;
            g1 = x;
        } else if (segment < 2) {
            r1 = x;
            g1 = chroma;
        } else if (segment < 3) {
            g1 = chroma;
            b1 = x;
        } else if (segment < 4) {
            g1 = x;
            b1 = chroma;
        } else if (segment < 5) {
            r1 = x;
            b1 = chroma;
        } else {
            r1 = chroma;
            b1 = x;
        }

        const m = light - chroma / 2;
        return [
            Math.round((r1 + m) * 255),
            Math.round((g1 + m) * 255),
            Math.round((b1 + m) * 255)
        ];
    }

    function createPalette(stateCount, mode) {
        const colors = [];

        for (let i = 0; i < stateCount; i += 1) {
            if (mode === "neon") {
                if (i === 0) {
                    colors.push([8, 10, 18]);
                    continue;
                }

                const t = i / Math.max(1, stateCount - 1);
                const hue = (300 + 210 * t) % 360;
                colors.push(hslToRgb(hue, 92, 54));
                continue;
            }

            if (i === 0) {
                colors.push([244, 247, 255]);
                continue;
            }

            const t = i / Math.max(1, stateCount - 1);
            const hue = (210 + 220 * t) % 360;
            const light = 22 + Math.round(36 * t);
            colors.push(hslToRgb(hue, 82, light));
        }

        return colors;
    }

    function createAnts(count, size) {
        const ants = [];
        const center = Math.floor(size / 2);
        const radius = Math.max(1, Math.floor(size * 0.03));

        for (let i = 0; i < count; i += 1) {
            const angle = (Math.PI * 2 * i) / count;
            const x = (center + Math.round(Math.cos(angle) * radius) + size) % size;
            const y = (center + Math.round(Math.sin(angle) * radius) + size) % size;
            ants.push({
                x,
                y,
                dir: i % 4,
                color: hslToRgb((i * 360) / count, 90, 62)
            });
        }

        return ants;
    }

    function setStatus(message) {
        statusTextEl.textContent = message;
    }

    function pulseStage() {
        canvasWrap.classList.add("flash");
        window.setTimeout(() => {
            canvasWrap.classList.remove("flash");
        }, 230);
    }

    function syncInputs() {
        gridSizeInput.value = String(app.gridSize);
        antCountInput.value = String(app.antCount);
        ruleStringInput.value = app.ruleString;
        speedInput.value = String(app.speed);
        visualModeInput.value = app.visualMode;
        speedLabelEl.textContent = String(app.speed);
    }

    function inferPhase() {
        if (app.ruleString === "RL" && app.antCount === 1) {
            if (app.steps < 350) {
                return "Seed";
            }
            if (app.steps < 1800) {
                return "Chaos";
            }
            if (app.steps < 10000) {
                return "Turbulence";
            }
            return "Highway";
        }

        if (app.antCount > 1) {
            return "Swarm";
        }

        return "Variant";
    }

    function heatColor(intensity) {
        if (intensity < 0.25) {
            return hslToRgb(224 - intensity * 120, 92, 18 + intensity * 24);
        }
        if (intensity < 0.6) {
            return hslToRgb(186 - intensity * 50, 86, 36 + intensity * 30);
        }
        return hslToRgb(50 + intensity * 50, 95, 56);
    }

    function rebuildSimulation(warmupCycles) {
        app.gridSize = clamp(Number.parseInt(gridSizeInput.value, 10) || 128, 32, 512);
        app.antCount = clamp(Number.parseInt(antCountInput.value, 10) || 1, 1, 16);
        app.ruleString = sanitizeRule(ruleStringInput.value);
        app.visualMode = ["classic", "neon", "heat"].includes(visualModeInput.value)
            ? visualModeInput.value
            : "classic";
        app.speed = clamp(Number.parseInt(speedInput.value, 10) || 180, 1, 6000);

        syncInputs();

        app.steps = 0;
        app.accumulator = 0;
        app.maxVisit = 1;
        app.grid = new Uint8Array(app.gridSize * app.gridSize);
        app.visits = new Uint32Array(app.gridSize * app.gridSize);
        app.turns = Array.from(app.ruleString, (token) => (token === "R" ? 1 : -1));
        app.palette = createPalette(app.ruleString.length, app.visualMode);
        app.ants = createAnts(app.antCount, app.gridSize);

        canvas.width = app.gridSize;
        canvas.height = app.gridSize;
        app.imageData = ctx.createImageData(app.gridSize, app.gridSize);

        if (warmupCycles > 0) {
            runCycles(warmupCycles);
            setStatus(`初期デモとして${warmupCycles.toLocaleString("ja-JP")} cycle先まで再生済み`);
        } else {
            setStatus("シミュレーションを初期化しました");
        }

        pulseStage();
        render();
    }

    function simulateCycle() {
        const size = app.gridSize;

        for (const ant of app.ants) {
            const index = ant.y * size + ant.x;
            const visits = app.visits[index] + 1;
            app.visits[index] = visits;
            if (visits > app.maxVisit) {
                app.maxVisit = visits;
            }

            const currentState = app.grid[index];
            ant.dir = (ant.dir + app.turns[currentState] + 4) % 4;
            app.grid[index] = (currentState + 1) % app.turns.length;
            ant.x = (ant.x + DX[ant.dir] + size) % size;
            ant.y = (ant.y + DY[ant.dir] + size) % size;
            app.steps += 1;
        }
    }

    function runCycles(cycleCount) {
        for (let i = 0; i < cycleCount; i += 1) {
            simulateCycle();
        }
    }

    function renderGrid() {
        const data = app.imageData.data;
        const grid = app.grid;

        if (app.visualMode === "heat") {
            const normalizer = Math.log1p(app.maxVisit);
            for (let i = 0; i < grid.length; i += 1) {
                const intensity = Math.log1p(app.visits[i]) / normalizer;
                const color = heatColor(intensity);
                const offset = i * 4;
                data[offset] = color[0];
                data[offset + 1] = color[1];
                data[offset + 2] = color[2];
                data[offset + 3] = 255;
            }
            return;
        }

        for (let i = 0; i < grid.length; i += 1) {
            const color = app.palette[grid[i]];
            const offset = i * 4;

            if (app.visualMode === "neon") {
                const glow = Math.min(70, app.visits[i] * 2);
                data[offset] = Math.min(255, color[0] + glow);
                data[offset + 1] = Math.min(255, color[1] + glow * 0.7);
                data[offset + 2] = Math.min(255, color[2] + glow);
                data[offset + 3] = 255;
            } else {
                data[offset] = color[0];
                data[offset + 1] = color[1];
                data[offset + 2] = color[2];
                data[offset + 3] = 255;
            }
        }
    }

    function render() {
        renderGrid();

        const data = app.imageData.data;
        for (const ant of app.ants) {
            const offset = (ant.y * app.gridSize + ant.x) * 4;
            data[offset] = ant.color[0];
            data[offset + 1] = ant.color[1];
            data[offset + 2] = ant.color[2];
            data[offset + 3] = 255;
        }

        ctx.putImageData(app.imageData, 0, 0);

        stepCountEl.textContent = app.steps.toLocaleString("ja-JP");
        antCountStatEl.textContent = String(app.antCount);
        phaseValueEl.textContent = inferPhase();

        if (app.ants.length > 0) {
            const first = app.ants[0];
            antDirectionEl.textContent = `${DIRECTION_GLYPHS[first.dir]} (${first.x},${first.y})`;
        } else {
            antDirectionEl.textContent = "-";
        }
    }

    function frame(timestamp) {
        if (app.lastTimestamp === 0) {
            app.lastTimestamp = timestamp;
        }

        const deltaSeconds = (timestamp - app.lastTimestamp) / 1000;
        app.lastTimestamp = timestamp;

        if (app.running) {
            app.accumulator += deltaSeconds * app.speed;
            const cycles = Math.min(15000, Math.floor(app.accumulator));

            if (cycles > 0) {
                app.accumulator -= cycles;
                runCycles(cycles);
            }
        }

        render();
        window.requestAnimationFrame(frame);
    }

    function setRunning(nextRunning) {
        app.running = nextRunning;
        toggleBtn.textContent = app.running ? "一時停止" : "開始";
        setStatus(app.running ? "再生中" : "停止中");
    }

    function applyPreset(key) {
        const preset = PRESETS[key];
        if (!preset) {
            return;
        }

        gridSizeInput.value = String(preset.gridSize);
        antCountInput.value = String(preset.antCount);
        ruleStringInput.value = preset.ruleString;
        speedInput.value = String(preset.speed);
        visualModeInput.value = preset.visualMode;
        rebuildSimulation(preset.warmupCycles);
        setRunning(true);
        setStatus(`${preset.label} を適用`);
    }

    toggleBtn.addEventListener("click", () => {
        setRunning(!app.running);
    });

    stepBtn.addEventListener("click", () => {
        runCycles(1);
        render();
        setStatus("1 cycle進めました");
    });

    skipBtn.addEventListener("click", () => {
        runCycles(10000);
        render();
        pulseStage();
        setStatus("10000 cycleスキップしました");
    });

    jumpBtn.addEventListener("click", () => {
        if (app.ruleString !== "RL" || app.antCount !== 1) {
            setStatus("高速道路ジャンプは RL + 1 ant のときに最も分かりやすく観察できます");
            return;
        }

        const target = 12000;
        const delta = Math.max(0, target - app.steps);
        if (delta > 0) {
            runCycles(delta);
            render();
            pulseStage();
        }
        setStatus("高速道路が現れる付近までジャンプしました");
    });

    resetBtn.addEventListener("click", () => {
        rebuildSimulation(0);
        setRunning(false);
    });

    applyBtn.addEventListener("click", () => {
        rebuildSimulation(300);
        setRunning(true);
    });

    speedInput.addEventListener("input", () => {
        app.speed = clamp(Number.parseInt(speedInput.value, 10) || app.speed, 1, 6000);
        speedLabelEl.textContent = String(app.speed);
    });

    visualModeInput.addEventListener("change", () => {
        app.visualMode = visualModeInput.value;
        app.palette = createPalette(app.ruleString.length, app.visualMode);
        render();
    });

    ruleStringInput.addEventListener("blur", () => {
        ruleStringInput.value = sanitizeRule(ruleStringInput.value);
    });

    presetButtons.forEach((button) => {
        button.addEventListener("click", () => {
            applyPreset(button.dataset.preset);
        });
    });

    [gridSizeInput, antCountInput, ruleStringInput].forEach((input) => {
        input.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                rebuildSimulation(300);
                setRunning(true);
            }
        });
    });

    applyPreset("storm");
    window.requestAnimationFrame(frame);
})();
