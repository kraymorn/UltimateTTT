# Ultimate Tic-Tac-Toe

Игра «Ультимативные крестики-нолики» на React: 9 секторов по 3×3, побеждает тот, кто первым выигрывает любой сектор.

## Режимы

- **Локальная игра** — два игрока на одном устройстве
- **Против ИИ** — игра с Claude (Anthropic API). Без API-ключа ИИ ходит случайно
- **Мультиплеер** — создание комнаты по коду; синхронизация через localStorage (один браузер/вкладки)

## Запуск

```bash
npm install
npm run dev
```

Откройте в браузере адрес из вывода (обычно http://localhost:5173).

## ИИ (Claude)

Создайте файл `.env` в корне проекта:

```
VITE_ANTHROPIC_API_KEY=sk-ant-ваш-ключ
```

Ключ можно получить в [Anthropic Console](https://console.anthropic.com/). Без ключа режим «Против ИИ» работает со случайными ходами.

## Сборка

```bash
npm run build
npm run preview
```

## Автор

Telegram: [@kraymorn](https://t.me/kraymorn)
