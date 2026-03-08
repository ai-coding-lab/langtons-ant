# Langton's Ant Playground - アーキテクチャドキュメント

## ディレクトリ構成

```text
langtons-ant/
├── PROMPT.md
├── README.md
├── CONVERSATION.md
├── Dockerfile
├── docker-compose.yml
├── .gitignore
├── doc/
│   └── architecture.md
└── src/
    ├── index.html
    ├── styles.css
    ├── app.js
    └── summary.html
```

## 使用ライブラリ一覧

| ライブラリ | バージョン | 用途 |
|-----------|-----------|------|
| なし（バニラJS） | - | 外部依存なしでシミュレーションを実装 |

## コンテナレベルのデータフロー

```mermaid
flowchart LR
    subgraph Host["ホスト"]
        Browser["Browser"]
    end

    subgraph Docker["Docker"]
        Nginx["nginx:alpine\nPort 80"]
        Static["/usr/share/nginx/html\nindex.html, styles.css, app.js"]
    end

    Browser -->|HTTP :8888| Nginx
    Nginx --> Static
    Static -->|HTML/CSS/JS| Browser
```

## モジュールレベルのデータフロー

```mermaid
flowchart TB
    subgraph UI["UI Layer"]
        Inputs["設定入力\n(サイズ/アリ数/ルール/速度)"]
        Buttons["制御ボタン\n開始/停止/スキップ"]
        HUD["Step/FPS/向き表示"]
        Canvas["Canvas"]
    end

    subgraph Engine["Simulation Engine"]
        Config["Config"]
        Grid["Uint8Array Grid"]
        Ants["Ant List"]
        Rules["Rule Parser"]
        Loop["Animation Loop"]
    end

    Inputs --> Config
    Inputs --> Rules
    Rules --> Grid
    Rules --> Ants

    Buttons --> Loop
    Config --> Loop
    Loop --> Grid
    Loop --> Ants

    Grid --> Canvas
    Ants --> Canvas
    Loop --> HUD
```

## 状態遷移（実行制御）

```mermaid
stateDiagram-v2
    [*] --> Running: 初期化 + 300 cycleウォームアップ

    Running --> Paused: 一時停止
    Paused --> Running: 開始

    Running --> Running: +10000 / 1ステップ
    Paused --> Paused: +10000 / 1ステップ

    Running --> Paused: リセット
    Paused --> Paused: リセット
```

## 主要設定値

| 設定 | 範囲 | 既定値 |
|------|------|--------|
| グリッドサイズ | 32 - 512 | 128 |
| アリ数 | 1 - 16 | 1 |
| 速度 | 1 - 1200 cycle/s | 180 |
| ルール文字列 | L/R 最大16文字 | RL |
