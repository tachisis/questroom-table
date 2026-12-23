# Questroom Table

Общий онлайн-стол для настольных ролевых игр, первая из них — Questroom: мастер и игроки заходят под своими профилями и видят одно состояние стола. Подробно — в [спецификации](docs/spec.md).

Стек: Vite + Svelte 5 + TypeScript на фронте, Supabase (Auth, база, Realtime) на бэке, хостинг — GitHub Pages.

## Supabase

Владелец: [tachisis](https://github.com/tachisis). Доступ к проектам, ключи и пароли выдаёт владелец.

Два готовых проекта, оба уже настроены: таблица `profiles` и пользователи Auth, по одному на профиль.

| Проект | Для чего | Ключи в файле |
| --- | --- | --- |
| `questroom-prod` | рабочий сайт и `npm run dev` | `.env` |
| `questroom-test` | `npm test` и `npm run dev:test` | `.env.test.local` |

Ключи и пароли в репозитории не хранятся. URL и publishable key лежат в панели Supabase: Project Settings → API. Пароль мастера меняется там же, в Authentication → Users. Игроков, их имена, иконки, порядок и пароли ведёт мастер на сайте, в разделе «Игроки» ([docs/players.md](docs/players.md)); после миграций игрок назван своим `id`, пока имя не заполнили. Схема базы — SQL-миграции в [supabase/migrations/](supabase/migrations/), начиная с таблицы `profiles`.

### Миграции

Миграции применяет Supabase CLI (стоит в `devDependencies`). Сначала на `questroom-test`, проверить, потом на `questroom-prod`.

```sh
npx supabase login                         # один раз на компьютер
npx supabase link --project-ref <ref>      # выбрать проект; спросит пароль базы
npx supabase db push --remote --dry-run    # показать, какие миграции не применены
npx supabase db push --remote              # применить их по порядку
```

`<ref>` — Project Settings → General → Project ID. `db push` смотрит в таблицу `supabase_migrations.schema_migrations`, что уже применено. SQL, запущенный руками в SQL Editor, туда не записывается: такую миграцию нужно отметить `npx supabase migration repair --remote --status applied <версия>`, иначе `db push` запустит её снова.

Для раздела `#/characters` нужна миграция `20261221000100_character_catalog.sql`. После её применения на тестовом проекте запустите [SQL-проверку каталога](supabase/tests/character-catalog.sql) в SQL Editor целиком. Она проверяет права мастера и игроков, взаимные связи, портреты и отзыв доступа к тайне. Тестовые записи откатываются транзакцией.

Телефону нужны миграции `20261222000100_phone.sql` и `20261222000150_phone_saved_contacts.sql`; права проверяет [supabase/tests/phone.sql](supabase/tests/phone.sql) так же, в откатываемой транзакции. На проде `20261222000200_phone_close_direct_insert.sql` применяется только после деплоя нового сайта: `db push` применил бы все сразу, а старая форма мастера ещё пишет в таблицу напрямую.

`20261222000300_require_profile.sql` применяется до деплоя: без неё новый сайт не покажет, кто в сети. Проверка прав — [supabase/tests/require-profile.sql](supabase/tests/require-profile.sql), тоже в откатываемой транзакции.

`20261222000600_npc_reveal.sql`, `20261222000700_photo_for_everyone.sql` и `20261222000800_stat_changes.sql` тоже применяются до деплоя; прежняя версия сайта с ними работает. После первой все NPC скрыты от игроков, пока мастер их не откроет. Права проверяет [supabase/tests/scene-for-players.sql](supabase/tests/scene-for-players.sql).

`20261223000100_roll_labels.sql` (подписи, запросы и скрытые броски) применяется до деплоя. Проверка прав — [supabase/tests/rolls.sql](supabase/tests/rolls.sql), тоже в откатываемой транзакции.

`20261223000200_map_tokens.sql` (фишки, засада и указатель на карте) применяется до деплоя, прежняя версия сайта с ней работает. Проверка прав — [supabase/tests/map.sql](supabase/tests/map.sql), тоже в откатываемой транзакции. `20261223000210_scene_npcs_signal.sql` — тоже до деплоя, а `20261223000220_scene_npcs_unpublish.sql` — **после** него; открытые вкладки потом нужно перезагрузить.

Если часть новых миграций идёт только после деплоя, `db push` не подходит: он применит все сразу. Выполни нужный файл целиком в SQL Editor, отметь его `npx supabase migration repair --remote --status applied 20261223000210`, а `db push` запусти уже после деплоя.

`20261223000300_location_materials.sql` («Материалы», копии сцен) и `20261223000400_world_and_rules.sql` (мир и правила) применяются до деплоя; прежняя версия сайта с ними работает. Права проверяют [supabase/tests/materials.sql](supabase/tests/materials.sql) и [supabase/tests/world-and-rules.sql](supabase/tests/world-and-rules.sql). `20261223000500_locations_unpublish.sql` — **после** деплоя, как `20261223000220`; открытые вкладки потом нужно перезагрузить.

`20261223000600_archived_players.sql` (права игроков, убранных из игры) применяется до деплоя: новый сайт читает новую колонку и без неё не покажет список игроков. Прежняя версия сайта с ней работает. Права проверяет [supabase/tests/archived-players.sql](supabase/tests/archived-players.sql), тоже в откатываемой транзакции.

`20261223000700_manage_players.sql` (раздел «Игроки») применяется до деплоя: новый сайт читает новую колонку. Прежняя версия сайта с ней работает. После миграции и до деплоя выложи функцию, см. ниже. Права проверяет [supabase/tests/players.sql](supabase/tests/players.sql), тоже в откатываемой транзакции.

Перед миграцией рабочей базы сделай копию: `npm run backup` ([docs/backup.md](docs/backup.md)).

Новая миграция: `npx supabase migration new <имя>` создаст пустой файл с текущим временем в имени.

### Edge Function

Игроков создаёт и блокирует функция [supabase/functions/manage-players](supabase/functions/manage-players/index.ts): для этого нужен секретный ключ, которому в браузере не место. Ключи она получает от Supabase сама, задавать их не нужно.

```sh
npx supabase functions deploy manage-players --project-ref <ref>
```

Порядок: миграция, функция, деплой сайта. `npm run test:local` запускает функцию вместе с локальной базой.

## Запуск локально

Нужен Node.js 22 (как в CI).

1. Установить зависимости. Заодно включится pre-commit-хук: Prettier форматирует файлы в коммите, Stylelint проверяет CSS.

   ```sh
   npm install
   ```

2. Создать в корне файл `.env` с ключами `questroom-prod`. Файл в `.gitignore`, в репозиторий не попадает. Все переменные с описанием — в [.env.example](.env.example).

   ```sh
   VITE_SUPABASE_URL=https://<project>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
   ```

3. Запустить:

   ```sh
   npm run dev
   ```

   Сайт откроется на http://localhost:5173/questroom-table/. На окне меньше 1280 × 720 игрок увидит вид для смартфона, а мастер войти не сможет.

## Команды

| Команда | Что делает |
| --- | --- |
| `npm run dev` | дев-сервер с рабочим Supabase из `.env` |
| `npm run dev:test` | дев-сервер с тестовым Supabase из `.env.test.local` |
| `npm run test:local` | Playwright-тесты на временной локальной базе в Docker, см. «Тесты» |
| `npm test` | Playwright-тесты на `questroom-test` (сами поднимают `dev:test` на порту 5174) |
| `npm run build` | сборка в `dist/` |
| `npm run preview` | посмотреть собранный `dist/` |
| `npm run storybook` | Storybook с общими компонентами на http://localhost:6006 |
| `npm run build-storybook` | собрать Storybook в `storybook-static/` |
| `npm run format` / `format:check` | отформатировать / проверить Prettier |
| `npm run lint:css` / `lint:css:fix` | проверить / исправить CSS в `.css` и `.svelte` (Stylelint, правила проекта — в `stylelint/`) |
| `npm run check` | проверить типы TypeScript в `.ts` и `.svelte` (`svelte-check`) |
| `npm run check:secrets` | после сборки проверить, что в `dist/` нет секретных ключей и тестовых паролей |
| `npm run backup` | копия рабочей базы и файлов в `~/Backups/questroom-table`, нужны Docker и `npx supabase login` ([docs/backup.md](docs/backup.md)) |
| `npm run gen:types` | заново сгенерировать типы базы в `src/lib/supabase/database.types.ts` |

### Типы базы

`src/lib/supabase/database.types.ts` генерирует Supabase CLI из схемы проекта `questroom-test`. После новой миграции, применённой к тестовому проекту, типы нужно перегенерировать:

```sh
export SUPABASE_PROJECT_ID=<ref тестового проекта>   # Project Settings → General → Project ID
npx supabase login                                   # один раз
npm run gen:types
```

Файл руками не правим, Prettier его не трогает (`.prettierignore`).

## Тесты

Рабочую базу тесты не трогают. Обычный способ — временная локальная база.

### На локальной базе

Нужен запущенный Docker (на Mac — Docker Desktop). Ключи, пароли и файлы `.env` не нужны.

```sh
npx playwright install chromium                       # один раз поставить браузер
npm run test:local                                    # все тесты
npm run test:local -- tests/phone.spec.ts             # только выбранные файлы, можно несколько
npm run test:local -- tests/phone.spec.ts -g "часть названия теста"
```

Команда запускает в Docker пустой Supabase, применяет все миграции из текущей ветки, заводит по пользователю на каждый профиль и запускает тесты, а после них удаляет базу. Ctrl+C тоже удаляет её. Первый запуск дольше: скачиваются образы Supabase. На `questroom-test` и на прод она не ходит, даже если их адреса заданы в `.env.test.local` или в переменных окружения.

- Всё после `--` передаётся Playwright. С любыми параметрами тесты идут по одному, а тесты стола не тянут за собой остальные.
- Миграцию проверяйте здесь до `questroom-test`. Проверку на `questroom-test` это не заменяет: у настоящего проекта могут отличаться права и настройки.
- Одновременно на компьютере идёт один такой прогон. База занимает порты 54421 и 54422, сайт — 5174.

### На questroom-test

1. Создать `.env.test.local` с ключами `questroom-test` и паролями его пользователей. Файл игнорируется через `*.local`:

   ```sh
   VITE_SUPABASE_URL=https://<test-project>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>

   # Пароли мастера и одного игрока. Без VITE_: в сборку не попадают, их читают только тесты.
   # <ID> — id игрока из таблицы profiles заглавными буквами.
   TEST_PASSWORD_MASTER=…
   TEST_PASSWORD_<ID>=…
   ```

2. Один раз поставить браузер и запустить:

   ```sh
   npx playwright install chromium
   npm test
   ```

   Перед тестами Playwright через интерфейс входит мастером и игроком, чей пароль задан, и сохраняет локальные сессии в `.auth/`. Если паролей игроков несколько, берётся первый по `id`. В тестовом проекте нужны мастер и не меньше трёх игроков.

## Как устроен проект

```
index.html               точка входа, шрифты Google Fonts
src/
  main.ts                монтирует App
  App.svelte             запускает auth и hash-роутер, выбирает экран по сессии и адресу
  app.css                токены дизайн-системы, фон и общие слои
  game/                  всё, что относится к одной игре
    game.ts              название, новости бегущей строки, названия показателей, подписи к броскам
    background.webp      фон сцены
    favicon.svg          иконка вкладки
  lib/
    stores/
      auth.svelte.ts     сессия, вход, выход и фоновая проверка профиля
      profiles.svelte.ts список участников: имена, иконки и порядок для всех экранов
      presence.svelte.ts участники в сети через Presence
      phone.svelte.ts    телефон персонажа: непрочитанные, переписка, отправка
      reloader.ts        перечитка по сигналу без устаревших ответов
      table-state.svelte.ts состояние сцены и строка стола через Realtime
      table-map.svelte.ts   фишки на карте и указатель «смотрите сюда»
      game-table.svelte.ts  данные стола: сцена, карты, фото, NPC, персонажи, заметки, броски
    router/
      router.svelte.ts   адрес раздела после #
    supabase/
      client.ts          клиент Supabase (таймаут запросов 10 с → «нет связи»)
      errors.ts          AppError и toAppError: ошибки Supabase → понятный экрану kind
      database.types.ts  типы базы, генерирует `npm run gen:types`, руками не правим
    repositories/
      profiles.ts        чтение списка участников из таблицы profiles
      table-state.ts     чтение единственной строки table_state
      characters.ts      досье, доступ к тайнам и обновления каталога
      scene-editor.ts    данные и операции редактора сцен, локаций и NPC
      locations.ts       локации, их карты и доступ игроков
      world.ts           статьи о мире и правила
      table-map.ts       фишки и указатель на карте
      players.ts         игроки для мастера: список, правка, вызов функции manage-players
      game-table.ts      чтение и действия игрового стола: сцена, показатели, броски, панель мастера
    viewport/
      viewport.svelte.ts проверка минимального размера окна
    layout/
      OuterLayout.svelte раскладка входа: анимированная сцена и бегущая строка
      InnerLayout.svelte раскладка внутренних страниц: статичный фон, шапка и бегущая строка (или своя нижняя плашка раздела)
      InnerHeader.svelte общая шапка внутренних страниц
      CompactLayout.svelte раскладка смартфона игрока
      ConnectionLostOverlay.svelte панель «Нет связи с сервером»
      SmallWindowNotice.svelte заглушка мастера для окна меньше минимального размера
    ui/
      DialogPanel.svelte панель-диалог поверх сцены
      PrimaryButton.svelte основная кнопка
      SecondaryButton.svelte вторичная кнопка 32 px (обычная, удаление, подтверждение) или ссылка
      CheckboxField.svelte чекбокс с подписью и счётчиком
      OnlinePlayers.svelte онлайн-список участников
      ImageUpload.svelte выбор файла, drag-and-drop и превью изображения
      ImageDropTile.svelte плитка загрузки среди миниатюр
      NewsTicker.svelte  бегущая строка «Срочные новости» и часы
      Icon.svelte        общий набор иконок 24 × 24 (контур или заливка)
      IconButton.svelte  кнопка-иконка: квадрат 32 px или круг 44 px
      ConfirmButton.svelte  вторичная кнопка со вторым нажатием для подтверждения
      FieldLabel.svelte, BlockTitle.svelte  метка поля и заголовок блока
      TextInput.svelte, TextArea.svelte, SelectField.svelte, SearchField.svelte  поля ввода
      StatusMessage.svelte, NoticeBox.svelte  строка сообщения и плашка-предупреждение
      BottomTabs.svelte  нижняя панель вкладок телефона и смартфона
      TabButton.svelte   вкладка-переключатель со счётчиком
      Pill.svelte, PillList.svelte  пилюли NPC и связей
      CornerFrame.svelte неоновые уголки рамки
      StatDots.svelte    шкала показателя 1–10 точками
      CharacterCard.svelte, CharacterPortrait.svelte  карточка и портрет персонажа
      *.stories.svelte   истории Storybook рядом с компонентом
    features/
      compact/
        chat-history-entry.ts     запись в истории браузера: «Назад» закрывает переписку, а не сайт
        CompactPlayerScreen.svelte вид игрока для смартфона: переписка, показатели, бросок
      login/
        LoginScreen.svelte экран входа: выбор профиля и пароль
      table/
        TableScreen.svelte        игровой стол: три колонки, карта или фото, бросок
        TableCharacterPane.svelte карточка персонажа, показатели и заметки
        TableWaitingView.svelte   экран ожидания и запуск сцены
        TableOpenLocation.svelte  вопрос после сцены: открыть ли её локацию в «Материалах»
        TablePhotoStrip.svelte    лента фото сцены
        TableNpcStrip.svelte      портреты NPC сцены
        stat-changes.ts, stat-reason.svelte.ts  что изменилось в показателях и причина от мастера
        TableMap.svelte           карта: приближение, указатель, фишки и лента «Не на карте»
        TableMapToken.svelte      фишка персонажа или NPC
        map-view.svelte.ts        масштаб и положение карты у этого участника
        TableMasterPanel.svelte   панель мастера
        TableRollsPane.svelte     бросок d20 и журнал
        TableSceneLine.svelte     строка сцены внизу стола
        own-roll.svelte.ts        свой бросок: подпись, куб, запись; общий со смартфоном
        TableOwnDie.svelte        свой куб поверх стола или смартфона
        TableDie.svelte           слой 3D-кубика поверх центра стола
        d20-die.ts                3D-кубик d20: Three.js и физика cannon-es
        dice.ts                   честный d20 без анимации (запасной вариант)
        note-draft.svelte.ts      автосохранение текстовых полей
        table-assets.svelte.ts    картинки из приватного Storage
        table.css                 общие стили стола
      characters/
        CharactersScreen.svelte каталог, поиск, досье и формы мастера
      materials/
        MaterialsScreen.svelte    вкладки «Локации», «Мир» и «Правила»
        MaterialsLocations.svelte, MaterialsArticles.svelte, MaterialsRules.svelte  вкладки: список, просмотр, формы
        RulesText.svelte          правила с оглавлением
        RulesDialog.svelte        они же поверх стола, кнопка «?»
        leave-guard.svelte.ts     вопрос о несохранённых правках
      players/
        PlayersScreen.svelte      раздел «Игроки»: карточки, убранные из игры
        PlayersCard.svelte        карточка игрока
        PlayersForm.svelte        новый игрок и правка профиля
        PlayersCreated.svelte, PlayersRemoved.svelte  панели после добавления и убранного игрока
        player-form.ts            проверка имени, пароль, чтение SVG и тексты ошибок
      scene-editor/
        SceneEditorScreen.svelte экран редактора сцен
        SceneEditorNavigator.svelte вкладки, поиск, фильтр и список записей
        SceneEditorSceneForm.svelte  сцена: карта, NPC, фото, строка сцены, заметки
        SceneEditorLocationForm.svelte локация и её карты
        SceneEditorNpcForm.svelte    карточка NPC: портрет, показатели, заметки
        SceneEditorHistoryView.svelte завершённая сцена в режиме чтения
        SceneEditorSummary.svelte    сводка, сохранение и действия
        SceneEditorTableBar.svelte   нижняя плашка: что сейчас на столе
        scene-photo-copy.svelte.ts   копирование фото в копию сцены по одному, с повтором
        table-status.svelte.ts       состояние стола для шапки и нижней плашки
        format.ts                    склонения, даты и названия статусов
        types.ts                     общие типы раздела
        image-processing.ts          подготовка изображений под лимиты Storage
        validation.ts                проверка характеристик NPC
        scene-editor.css             общие стили раздела: панели, поля, блоки, плитки
.storybook/              настройки Storybook и обёртки историй с базовыми стилями (StoryFrame, широкая WideStoryFrame)
supabase/
  config.jsonc           настройки Supabase CLI
  migrations/            SQL-миграции по порядку, применяются `npx supabase db push --remote`
  functions/manage-players/  Edge Function: пользователи Auth и пароли игроков
  tests/                 SQL-проверки прав в откатываемых транзакциях
scripts/check-secrets.ts проверка собранного dist/ на секреты
scripts/backup.ts        копия рабочей базы и файлов вне репозитория
scripts/test-local.ts    тесты на временной локальной базе
stylelint/               правила Stylelint проекта; подключены в stylelint.config.mjs
tests/                   Playwright: вход, Presence, запуск сцены, телефон и toAppError
.auth/                   storageState тестовых профилей (игнорируется Git)
.env.example             все переменные окружения с описанием, без значений
docs/                    спецификации, дизайн-система, журнал решений
```

**Вход.** Пароли в коде не хранятся. Имена, иконки, порядок и логины участников экран берёт из таблицы `profiles`, стор `auth.svelte.ts` выполняет вход с логином выбранного профиля. Сохранённая сессия сразу открывает адресованный раздел; серверная проверка идёт в фоне. «Выйти» выполняет локальный `signOut`, сбрасывает адрес к `#/table` и возвращает на экран входа.

**Адреса разделов.** Разделы используют hash-маршруты, например `#/table`; неизвестный адрес заменяется столом. GitHub Pages не требует настройки для маршрутов после `#`.

**Синхронизация стола.** Стор Presence показывает участников по активности каналов. Стор `table-state.svelte.ts` перечитывает строку `table_state` при событиях и подключении к каналу; событие служит сигналом чтения, не локальным патчем. Стор `game-table.svelte.ts` так же перечитывает сцену, персонажей, заметки и броски по событиям их таблиц. Тесты стола (`tests/table-online.*.spec.ts`) идут в проекте Playwright `write`: по одному и после остальных, потому что делят строку `table_state` и Presence-канал. Если упал проект `read`, `write` не запускается. Элементы тесты ищут по data-атрибутам (`data-testid`).

**Слои.** Компоненты не ходят в Supabase сами: запросы к таблицам, RPC и Storage — функции в `repositories/`, ошибки приводятся к `AppError`. Подробности — в [архитектуре](docs/architecture.md).

**Стили.** Стили компонента лежат в его `.svelte`-файле. Цвета, шрифты и скругления берутся только из токенов `app.css` (`var(--…)`). Подробности — в [дизайн-системе](docs/design-system.md). Stylelint следит за устройством CSS: `@media` в конце файла и без повторов, `:hover` только внутри `@media (hover: hover)`, дочерние селекторы вложены в блок родителя.

**Проверка PR.** Каждый PR запускает [.github/workflows/check.yml](.github/workflows/check.yml): Prettier → Stylelint → проверка типов.

**Тесты на PR.** [.github/workflows/e2e.yml](.github/workflows/e2e.yml) запускает `npm test` на `questroom-test` для каждого PR, кроме тех, где меняются только документы. Вручную: Actions → E2E → Run workflow.

- Нужны секреты репозитория (Settings → Secrets and variables → Actions → Secrets), значения те же, что в `.env.test.local`: `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY`, `TEST_PASSWORD_MASTER` и пароль одного игрока; имя его секрета записано в `e2e.yml`. Сменили пароль тестового профиля в Supabase — обновите и секрет.
- База одна на всех, поэтому прогоны идут по очереди. Локальный `npm test` в эту очередь не встаёт и может помешать прогону на GitHub.
- Если на `questroom-test` идёт сцена, тесты стола падают с «Another scene is already active»: завершите её и перезапустите прогон.
- Упавший тест повторяется один раз; прошедший со второй попытки отмечен в логе как `flaky`.
- Отчёты и скриншоты не сохраняются: репозиторий публичный, а в них могут попасть пароли и сессии. Причину падения смотрите в логе прогона.

**Деплой.** Каждый пуш в `main` запускает [.github/workflows/deploy.yml](.github/workflows/deploy.yml): проверка Prettier → Stylelint → проверка типов → сборка → проверка `dist/` на секреты → GitHub Pages. Ключи `questroom-prod` для сборки лежат в переменных репозитория (Settings → Secrets and variables → Actions → Variables): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. Сайт собирается под путь `/questroom-table/` (`base` в [vite.config.ts](vite.config.ts)).

## Другая игра

Сайт обслуживает одну игру. Чтобы запустить на нём другую, нужны свой репозиторий с этим кодом и свой проект Supabase. В коде меняются только `src/game/` (название, новости, названия показателей, фон, иконка вкладки), при желании цвета в `src/app.css` и путь сайта `base` в `vite.config.ts`. Игроки, персонажи и локации — данные в базе. Чистая установка базы ещё не готова: старые миграции заводят игроков первой игры ([docs/players.md](docs/players.md), раздел 10, шаг 5).

## Документация

- [docs/spec.md](docs/spec.md) — что строим, роли, этапы
- [docs/login.md](docs/login.md) — экран входа: состояния и ошибки
- [docs/layout.md](docs/layout.md) — общий лэйаут внутренних страниц: шапка с навигацией и нижняя плашка
- [docs/game-table.md](docs/game-table.md) — игровой стол
- [docs/map.md](docs/map.md) — карта на столе: приближение, указатель, фишки, засада, данные и права
- [docs/rolls.md](docs/rolls.md) — броски: подписи, запрос от мастера, скрытый бросок, падение куба, данные и права
- [docs/phone.md](docs/phone.md) — телефон персонажа: переписка, телефонная книжка, уведомления, данные и права
- [docs/smartphone.md](docs/smartphone.md) — вид игрока для смартфона: переписка, показатели, бросок
- [docs/players.md](docs/players.md) — раздел «Игроки»: как мастер добавляет и убирает игроков, данные и права; код ещё не написан
- [docs/characters.md](docs/characters.md) — вкладка «Персонажи»: карточки, досье, формы, данные и права, план миграций
- [docs/materials.md](docs/materials.md) — вкладка «Материалы»: локации, доступ игроков, данные и права
- [docs/world-and-rules.md](docs/world-and-rules.md) — вкладки «Мир» и «Правила», правила поверх стола, данные и права
- [docs/documents-and-items.md](docs/documents-and-items.md) — документы и предметы в «Материалах»: будущие фичи, сейчас не делаем
- [docs/design-system.md](docs/design-system.md) — дизайн-система
- [docs/architecture.md](docs/architecture.md) — слои фронтенда, репозитории, `AppError`
- [docs/security.md](docs/security.md) — RLS, гранты, Storage, Realtime, секреты: чек-лист по SQL
- [docs/backup.md](docs/backup.md) — копия рабочей базы и файлов: как сделать, проверить и восстановить
- [docs/decisions.md](docs/decisions.md) — журнал решений
- [AGENTS.md](AGENTS.md) — правила для людей и ИИ-агентов: стиль кода, имена, форматирование
