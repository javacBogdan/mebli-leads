# Визуальная система Mebli

Обновление: 28.10.2026. Референсы пользователя использованы для направления: тёплые натуральные материалы, крупные заголовки и предметная фотография. Макеты не копируются.

## Читаемость и взаимодействие

- Основной текст 16 px, поля 16 px, подписи 14 px, основные кнопки 15 px и высотой от 49 px. Заголовки — Manrope с кириллицей, основной текст — Noto Sans. Шрифты поставляются локально с лицензиями OFL.
- Навигация 16 px с контрастным выделением текущего раздела. Рабочие таблицы 13–14 px; вторичные подписи обычно 12–13 px. Размеры больше не уменьшаются до 7–9 px для рабочих данных.
- Цветовая система: тёплый светлый фон, графитовые основные действия, оттенки дерева и приглушённый оливковый для смысловых статусов.
- В клиентской форме видны текущий шаг и пройденные шаги; возврат не стирает введённые значения. Тип мебели и уровень комплектации выбираются крупными карточками, материал — нативными радиокнопками с клавиатурным управлением.
- Изображения описывают мебельный контекст. Заказы, суммы, статистика и история продолжают использовать существующие данные приложения.
- На телефоне рабочий список заказов становится карточками; фильтр показывает все статусы. Декоративный баннер кабинета скрывается, чтобы заявки были ближе к началу экрана. В клиентской форме интерьерные изображения сохраняются.

## Проверка

Production-сборка TypeScript/Vite проходит. В браузере проверены кабинет, конфигуратор, сравнение вариантов, настройки и публичная форма. На ширинах 1440 и 390 px горизонтального переполнения документа нет; на узком экране таблица заказов превращается в карточки. Проверено сохранение выбранной комплектации при возврате к предыдущему шагу. Замеренные поля настроек: шрифт 16 px, высота 52 px.

Проверенные основные пары цветов: текст/фон 12,14:1, вторичный текст/светлая карточка 5,23:1, основная кнопка 13,78:1. Это проверка основных токенов, а не заявление о полном аудите доступности.

Ориентиры при переработке: [видимые подписи и группировка полей NN/g](https://www.nngroup.com/articles/web-form-design/), [минимальный контраст текста W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum), [работа с натуральным дубом в подаче Reform](https://www.reformcph.com/en/kitchens/collections/plain/plain-natural-oak). Эти ссылки использованы для исследования; чужие изображения не скачивались и не включались в проект.

## Оригинальные интерьерные ассеты

Режим: встроенный **imagegen**, две независимые генерации. Исходные PNG сохранены в каталоге Codex generated_images; рабочие изображения скопированы и оптимизированы в WebP внутри проекта, без изменения оригиналов.

- `frontend/public/images/kitchen.webp` — 1536×1024, примерно 222 КБ.
- `frontend/public/images/wardrobe.webp` — 1536×1024, примерно 225 КБ.

Изображения являются визуальными концепциями интерьеров и не представляются как выполненные заказы конкретной мастерской.

### Kitchen prompt

Generate a premium architectural interior photograph for a bespoke furniture studio web application. A real-feeling contemporary European kitchen, full wall of pale natural oak cabinets with clean vertical grain, ivory limestone island and matte warm white upper cabinetry, discreet dark bronze fittings, small ceramic vase with olive branches, two sculptural oak stools. Warm afternoon sunlight from tall windows on the right, beautiful soft architectural shadows on plaster and light oak floor, rich tactile materials, understated lived-in styling. Wide editorial composition, 3:2 landscape, eye level, perspective straight and believable, furniture is the focus. Muted sand, camel, ivory, warm dark brown palette. Photorealistic high-end interior photography, quiet confident design. NO text, no logos, no collage, no graphic interface, no people. This is an original furniture interior asset, not a copy of any provided site.

### Wardrobe prompt

Generate a premium architectural interior photograph for a bespoke furniture studio. A beautifully crafted full-height built-in wardrobe in a warm minimalist bedroom dressing area, natural oak vertical panels and mushroom beige matte doors, elegant slim dark bronze handles, one tasteful open niche with warm illumination and neatly hung cream linen clothing, soft ivory bench with walnut legs, large full-length mirror, plaster walls, beautiful natural window sunlight and tactile shadows, calm warm beige and brown palette. Photograph shows the full cabinet elevation and a little surrounding room, realistic proportions and joinery, landscape 3:2 composition, high-end architectural editorial photography. NO text, no logos, no collage, no interface, no people. Original interior asset.
