# Menury

Домашнее PWA «Что готовим?»: помогает вспомнить, что вы обычно готовите на завтрак, обед и ужин, и подкидывает идею.

- Vite + React + TypeScript, `vite-plugin-pwa` (работает офлайн, ставится на iPhone через Safari → «На экран Домой»).
- Данные — только на телефоне (IndexedDB через Dexie). Резервная копия — экспорт/импорт JSON в «Настройках».
- Хостинг — GitHub Pages, публикация через GitHub Actions при пуше в `main`.

## Команды

```sh
npm install
npm run dev        # http://localhost:5173/menury/
npm test           # тесты логики: подбор идеи, подписи, импорт
npm run build      # сборка в dist/
```

## Файл со списком блюд

Импорт понимает экспорт Menury и упрощённый формат, который удобно написать руками:

```json
{
  "dishes": [
    { "name": "Сырники", "section": "often", "meals": ["breakfast"], "cookTime": "fast" },
    { "name": "Борщ", "section": "often", "meals": ["lunch", "dinner"], "cookTime": "long" },
    { "name": "Пицца", "section": "treats" },
    { "name": "Брускетты", "section": "snacks", "cookTime": "fast" }
  ]
}
```

- `section`: `often` (часто готовим), `snacks` (закуски), `treats` (гадости), `try` (попробовать). По умолчанию `often`.
- `meals`: `breakfast`, `lunch`, `dinner` — для `often` и `try`.
- `cookTime`: `fast` (до 20 мин), `hour` (до часа), `long` (дольше).
- Необязательно: `cover: { "art": 0–14 | null, "color": 0–7 }`, `note`, `link`, `lastCookedAt: "YYYY-MM-DD"` или `daysSinceCooked`.

Экспорт Menury (версия 2) также содержит журнал для статистики — каждое «Принято!»:

```json
"history": [
  { "date": "2026-12-17", "tab": "dinner", "dishId": "…", "dishName": "Борщ" }
]
```

- `tab`: `breakfast`, `lunch`, `dinner`, `treats`. На один день и вкладку — одна запись.
- При «Добавить новое» записи добавляются только для дней и вкладок, которых ещё нет в приложении; при «Заменить всё» журнал заменяется целиком.
