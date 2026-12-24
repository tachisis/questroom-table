# Архитектура фронтенда

Как устроен код в `src/lib` и где проходят границы между слоями. Поведение экранов описано в их спецификациях, безопасность данных — в [security.md](security.md).

## Слои

| Папка | Что лежит | Что можно импортировать |
| --- | --- | --- |
| `supabase/` | `client.ts` — единственный `createClient<Database>` с таймаутом запросов 10 с; `errors.ts` — `AppError` и `toAppError`; `database.types.ts` — сгенерированные типы базы | `@supabase/supabase-js` |
| `repositories/` | чистые функции над таблицами, RPC и Storage: `profiles.ts` (`listProfiles`), `table-state.ts` (`getTableState`), `scene-editor.ts`, `characters.ts`, `locations.ts` (локации и карты для «Материалов», редактора и стола), `world.ts` (статьи и правила), `game-table.ts` (стол), `table-map.ts` (фишки и указатель), `players.ts` (игроки для мастера и вызов Edge Function `manage-players`) | типы и ошибки из `supabase/` |
| `ui/` | презентационные компоненты: `DialogPanel`, `PrimaryButton`, `NewsTicker`, `GameLogo`, `OnlinePlayers`, `ImageUpload`, `ImageDropTile`, `SecondaryButton`, `ConfirmButton`, `CheckboxField`, `Icon`, `ProfileIcon`, `IconButton`, `FieldLabel`, `BlockTitle`, `TextInput`, `TextArea`, `SelectField`, `SearchField`, `StatusMessage`, `NoticeBox`, `TabButton`, `PlayerPicker`, `Pill`, `CornerFrame`, `StatDots`, `BottomTabs`, `CharacterCard`, `CharacterPortrait`, `SavedMark`, `HorizontalScroller`; у каждого история Storybook | только другие `ui/`; данные — через props и колбэки |
| `layout/` | раскладки страниц: `OuterLayout`, `InnerLayout`, `InnerHeader`, `CompactLayout` (смартфон игрока), `ConnectionLostOverlay`, `SmallWindowNotice` | `ui/`, `viewport/` |
| `features/` | контейнеры экранов: `login/LoginScreen`, `table/TableScreen`, `characters/CharactersScreen`, `materials/MaterialsScreen`, `scene-editor/SceneEditorScreen`, `players/PlayersScreen`, `compact/CompactPlayerScreen` (собран из частей стола и телефона), `map-editor/MapEditor` (окно поверх «Материалов» и редактора сцен). Связывают клиент, репозитории и компоненты | всё выше |
| `stores/` | реактивное состояние сессии, списка участников, Presence, стола и телефона: `auth.svelte.ts`, `profiles.svelte.ts`, `presence.svelte.ts`, `table-state.svelte.ts`, `game-table.svelte.ts`, `table-map.svelte.ts`, `phone.svelte.ts`, `handouts.svelte.ts` (находки: один список на все разделы, его запускает `App`); данные вкладки «Материалов» — класс `MaterialsFeed` (`materials-feed.svelte.ts`); общая перечитка — `reloader.ts` | `supabase/`, `repositories/` |
| `router/` | реактивный адрес раздела в `router.svelte.ts` | — |
| `viewport/` | размер окна | — |

Edge Function — `supabase/functions/<имя>/index.ts`. Она нужна только там, где без секретного ключа не обойтись; всё остальное делают функции базы с проверкой роли. Секретный ключ за пределы функции не выходит.

Вне `src/lib` лежит `src/game/` — данные одной игры: название, новости, названия показателей (`game.ts`), адрес сайта, фон и иконка вкладки. Из `game.ts` может читать любой слой, сам он импортирует только типы: его читает и `vite.config.ts` для заголовка вкладки и адреса.

Зависимости идут сверху вниз по таблице: `features/` знают про `repositories/`, `repositories/` — про `supabase/`, а `ui/` не знает ни про то, ни про другое. Папку `components/` не заводим: общий компонент — это `ui/`.

## Правила

- **Компоненты не вызывают `.from()`, `.rpc()`, `.functions` и `.storage` напрямую.** Запрос к таблице, функции или бакету — функция в `repositories/`, экран вызывает её.
- **Репозиторий** принимает клиент первым аргументом (`SupabaseClient<Database>`), возвращает `Promise<T>` с готовыми данными и при ошибке бросает `AppError`. Пишем только те функции, которые нужны экрану сейчас.
- **`ui/` без Supabase и сторов.** Поэтому компоненты из `ui/` можно показать в Storybook без сервера.
- `ui/ImageUpload.svelte` и `ui/ImageDropTile.svelte` только принимают файл; обработку, ограничения, загрузку в Storage и обновление записей выполняет feature через `repositories/`.
- **Таблиц, колонок и функций, которых нет в `supabase/migrations/`, не придумываем.** Типы берём из `database.types.ts`; узкие типы (например, `scenes.status` как `'ready' | 'active' | 'completed'`) задаёт репозиторий, сверив значения с SQL.
- `stores/auth.svelte.ts` владеет сессией, входом, выходом и единственной подпиской `onAuthStateChange`; экран входа вызывает методы стора, а раскладка читает его состояние.
- **Список участников** — `stores/profiles.svelte.ts`: имена, иконки и порядок из таблицы `profiles`. Его загружает `auth.svelte.ts` на экране входа, сразу после входа, при проверке сессии и по сигналу `profile_list_refresh` (`initProfileList`), прошлый список лежит в `localStorage`. `players`, `playerIds` и `participants` — только те, кто в игре; `find` и `nameOf` находят и убранных: их имена нужны журналу и перепискам. Список может прийти позже экрана и быть любой длины, поэтому экраны читают его через `$derived`, а не копируют при создании. Имён и ключей игроков в коде нет. По тому же сигналу проверяется, жива ли сессия: мастер мог сменить пароль.
- Подписки Realtime — функции `initX()` в `stores/`, без побочных эффектов при импорте. Контейнер экрана вызывает их в `$effect` и возвращает cleanup-функцию стора из эффекта; компоненты `ui/` каналы не открывают.
- Канал с `postgres_changes` подключаем только после `realtime.setAuth()`: сохранённая сессия открывает раздел раньше, чем сокет получает токен. Канал, открытый без токена, сервер считает гостевым: с `filter` отказывает, без него молча не присылает события закрытых RLS таблиц, и так до перезагрузки. Так подключаются список участников (`initProfileList`), стол (`initTableState`, `initGameTable`, `initTableMap`), телефон (`initPhone`), «Материалы» (`MaterialsFeed`) и каталог персонажей (`watchCharacters` в `repositories/characters.ts`, его вызывает сам экран).
- Событие Realtime — сигнал перечитать данные через репозиторий, а не патчить локальный объект. По RLS событие может не прийти, если строка после изменения стала невидимой подписчику; повторное чтение вернёт разрешённый сервером снимок.
- Результат чтения применяется, только если его `updated_at` не старше текущего состояния и запрос всё ещё последний запущенный. Так поздний ответ предыдущего перечитывания не перезапишет новый. Если перечитывание не удалось, экран показывает ошибку и стор повторяет запрос через 5 с.
- При `SUBSCRIBED` после разрыва канал перечитывает всё состояние: события за время отключения потеряны. Для Presence SDK повторно синхронизирует полный список участников.
- Подписки добавляются вместе с экраном, который показывает эти данные. Presence, телефон (`phone.svelte.ts`, сигнал `phone_refresh`) и список участников подключает `App`: они нужны во всех внутренних разделах. Стол подписан на `table_state` (`table-state.svelte.ts`) и таблицы сцены, персонажей, заметок и бросков (`game-table.svelte.ts`), карта — на `map_tokens` и приватный канал указателя (`table-map.svelte.ts`). Масштаб карты — состояние экрана (`features/table/map-view.svelte.ts`), в стор он не попадает. Картинки стола грузятся авторизованным `download` в object URL (`features/table/table-assets.svelte.ts`), текстовые поля сохраняются через `features/table/note-draft.svelte.ts`.
- Действия мастера и заметки используют оптимистичное обновление: интерфейс меняется сразу, при `AppError` состояние откатывается и экран показывает ошибку.
- `router/router.svelte.ts` читает хэш, следит за `hashchange` и нормализует пустые и неизвестные адреса на `#/table` через `replaceState`. Маршруты могут иметь признак `masterOnly`.
- `initAuth()` и `initRouter()` не имеют побочных эффектов при импорте. Их вызывают из `$effect` в `App.svelte`; возвращаемые функции очистки отписывают обработчики и подписки.
- Сохранённая сессия открывает раздел сразу, по наличию ключа `AUTH_STORAGE_KEY` в `localStorage` (`supabase/client.ts`): `getSession` с истёкшим токеном и без сети до 30 с повторяет обновление токена. Затем `getSession` и серверная проверка `verifySession()` идут в фоне. Если локальный `profileId` ещё не сохранён, шапка отображается без имени до проверки.
- `layout/` не знает про сторы и `AppError`: `App.svelte` передаёт раскладке готовые значения (`connectionLost`, `activeRoute`).

## Ошибки: `AppError`

`toAppError(error, status?)` превращает любую ошибку Supabase или исключение в `AppError` с полем `kind`. Экран решает, что показать, по `kind`, а не по кодам и статусам. `status` передаёт репозиторий: у ошибки PostgREST статуса нет, он лежит в ответе.

Правила проверяются по порядку, срабатывает первое:

| `kind` | Когда | Что значит для участника |
| --- | --- | --- |
| `network` | `isAuthRetryableFetchError`; статус 0 (запрос не дошёл, в том числе таймаут 10 с) | нет связи, повтор может помочь |
| `invalid-credentials` | код `invalid_credentials` | неверный пароль |
| `rate-limit` | статус 429 | слишком много попыток |
| `forbidden` | код Postgres `42501` или статус 401/403: нет гранта, RLS не пустила, токена нет или он истёк | доступа нет |
| `not-found` | код PostgREST `PGRST116`: `.single()` не нашёл строку; код Auth `user_banned`: игрока убрали из игры | записи нет; при входе — игрока больше нет в игре |
| `network` | статус 5xx | сервер лежит — для участника то же, что нет связи |
| `server` | прочие 4xx | сервер ответил ошибкой, повтор не поможет: «Сообщи мастеру» |
| `unknown` | всё остальное, в том числе исключения в нашем коде | — |

Если в `toAppError` передать `AppError`, она вернётся как есть. Исходная ошибка лежит в `cause`, её пишем в консоль.

Правила проверяет `tests/errors.spec.ts` без браузера.
