# Безопасность данных

23 декабря 2026 · статус сверен с SQL в [supabase/migrations/](../supabase/migrations/) и с обеими базами

Чек-лист того, что защищает данные стола. Источник правды — миграции в `supabase/migrations/`. Схема целиком — в `20261223000800_initial_schema.sql`; `questroom-prod` и `questroom-test` соответствуют ей и миграциям после неё, функция `manage-players` выложена на обоих. После новых миграций прогнать запросы из раздела «Проверка на живом проекте» на обоих проектах.

Обозначения: ✅ — выполнено по SQL; ⚠️ — известный недочёт; — — нет политики, операция запрещена.

## Чек-лист

- ✅ RLS включён на всех таблицах.
- ✅ У каждой таблицы есть политика на каждую разрешённую операцию; где политики нет, RLS запрещает операцию.
- ✅ Гранты минимальные. `select`, `insert`, `update`, `delete` есть только там, где их выдают миграции. У `anon` прав на таблицы нет, кроме чтения `id`, `name`, `icon`, `icon_svg`, `position`, `email` и `archived_at` в `profiles`: это колоночный грант, в `role_table_grants` его не видно. Права `TRUNCATE`, `TRIGGER`, `REFERENCES` и `MAINTAIN`, которые Supabase выдаёт по умолчанию, отозваны у обеих ролей в начале миграции, в том числе для будущих таблиц. `MAINTAIN` в `role_table_grants` тоже не видно, его показывает второй запрос на гранты ниже.
- ✅ `scenes.status` и `table_state` клиент напрямую не меняет: `status` нет в колоночных грантах `insert`/`update` на `scenes`, на `table_state` у `authenticated` только `select`. Меняются они функциями `start_scene`, `complete_active_scene`, `restore_scene`, `delete_scene`.
- ✅ Функции `security definer` задают `search_path`. RPC `start_scene`, `complete_active_scene`, `restore_scene`, `delete_scene` отозваны у `anon`, выданы `authenticated` и сами проверяют `is_master()` (ошибка `42501`).
- ✅ Storage: шесть приватных бакетов, закрыты политиками (см. ниже). Клиент читает файлы авторизованным запросом, без public URL и signed URL ([decisions.md](decisions.md), 2026-12-15).
- ✅ Realtime: приватные таблицы в публикации защищены RLS (см. ниже).
- ✅ Секреты не попадают в бандл: в браузер идут только `VITE_SUPABASE_URL` и publishable key. `npm run check:secrets` после сборки ищет в `dist/` `sb_secret_…`, JWT с ролью `service_role` и, если есть `.env.test.local`, тестовые пароли длиной от 8 символов (короткие случайно совпадают с кодом, скрипт о них предупреждает). CI запускает его после `npm run build`.
- ✅ Регистрации нет: на обоих проектах выключена настройка «Allow new users to sign up» (Authentication → Providers). Миграции её не задают, поэтому в новом проекте её выключают вручную. Пользователя мастера заводит владелец проекта (`supabase/create-master.sql`), игроков — функция `manage-players`, `profiles.id` ограничен check-ом по формату, прямой записи в `profiles` нет ни у кого.

## Таблицы

Кто может выполнить операцию. «Мастер» — `is_master()`, «все» — любой вошедший с профилем, кроме убранных из игры (`current_profile_id()` не пустой), «активная сцена» — сцена со `status = 'active'`.

| Таблица | select | insert | update | delete | Realtime |
| --- | --- | --- | --- | --- | --- |
| `profiles` | любой, и до входа, — активные; все — и убранных из игры; только `id`, `name`, `icon`, `icon_svg`, `position`, `email`, `archived_at` | — (RPC мастера) | — (RPC мастера) | — | нет |
| `profile_list_refresh` | любой вошедший, намеренно: данных в ней нет, а убранный игрок должен получить сигнал | — | — (триггер) | — | да |
| `characters` | все | мастер | мастер | — | да |
| `character_notes` | владелец или мастер | владелец, не мастер | владелец, не мастер | владелец, не мастер | да, приватная |
| `locations` | мастер; игрок — открытые ему и локацию активной сцены | мастер | мастер | мастер; локацию готовой или активной сцены удалить нельзя (FK) | нет |
| `location_materials` | мастер; игрок — открытые | — (триггер) | мастер: `is_open_to_players`; описание — RPC `save_location` | — (каскад) | нет |
| `location_master_notes` | мастер | — (RPC `save_location`) | — (та же RPC) | — (каскад) | нет |
| `materials_refresh` | все | — | — (триггеры) | — | да |
| `world_articles` | мастер; игрок — открытые | мастер | мастер | мастер | нет |
| `handouts` | мастер; игрок — открытые ему, свои и те, что ему показывает владелец (`can_see_handout`) | — (RPC `save_handout`, мастер) | — (та же RPC) | — (RPC `delete_handout`, мастер) | нет |
| `handout_access` | мастер; игрок — свои строки | — (RPC мастера) | — (RPC `mark_handout_seen`) | — (RPC мастера) | нет |
| `handout_owners` | мастер; игрок — свои строки и вещи, которые ему показывают | — (RPC мастера; владелец — `transfer_handout`) | — (RPC `mark_handout_seen`) | — (те же RPC) | нет |
| `handout_shows` | мастер; игрок — показы своих вещей и показы ему | — (RPC `show_own_handout`, владелец) | — (RPC `mark_handout_seen`) | — (RPC владельца и мастера) | нет |
| `handout_master_notes` | мастер | — (RPC `save_handout`) | — (та же RPC) | — (каскад) | нет |
| `rule_sections` | все | мастер | мастер; порядок — RPC `move_rule_section` | мастер | нет |
| `scenes` | мастер; игрок — только активную | мастер, статус `ready`; без колонки `status` | мастер, сцена `ready`/`active`; без колонок `status`, `shown_photo_id`, `shown_location_photo_id`, `shown_photo_at`, `shown_handout_id`, `shown_handout_at` | мастер, кроме активной | да |
| `scene_master_notes` | мастер | мастер, сцена `ready`/`active` | мастер, сцена `ready`/`active` | мастер, сцена `ready`/`active` | да, приватная |
| `table_state` | все | — (RPC) | — (RPC) | — | да |
| `scene_history_snapshots` | мастер | — (RPC) | — | — | да, приватная |
| `location_maps` | мастер; игрок — выбранную карту активной сцены, если мастер её не скрыл, и открытые карты открытых локаций | мастер | мастер, если локация не в активной сцене; доступ игроков — RPC `set_location_map_access` в любой момент | мастер; карту активной сцены не даёт удалить триггер | нет |
| `location_photos` | мастер; игрок — открытые фото локации активной сцены и открытых локаций | мастер, без колонки `is_open_to_players` | мастер, только `caption`, `sort_order`; доступ игроков — RPC `set_location_photo_access` | мастер; фото локации активной сцены не даёт удалить триггер | нет |
| `location_map_drawings` | мастер | — (RPC `save_drawn_map`, мастер) | — (та же RPC) | — (каскад) | нет |
| `npcs` | мастер; игрок — только функциями | мастер | мастер | мастер; NPC готовой или активной сцены удалить нельзя (FK и триггер) | да |
| `npc_notes` | мастер | мастер | мастер | мастер | да, приватная |
| `scene_photos` | мастер; игрок — не скрытые фото активной сцены | мастер, сцена `ready`/`active` | мастер, сцена `ready`/`active`; колонки `storage_path`, `caption`, `hidden`, `sort_order` | мастер, сцена `ready`; фото активной сцены — триггер | да |
| `scene_npcs` | мастер; игрок — связи активной сцены, кроме NPC в засаде | мастер, сцена `ready`/`active` | — (грант отозван) | мастер, сцена `ready`/`active` | нет, сигнал — `scenes.updated_at` |
| `scene_npc_ambush` | мастер | — (RPC `set_npc_ambush`, мастер) | — | — (RPC, триггер) | нет, намеренно |
| `map_tokens` | мастер; игрок — выбранную карту активной сцены, если она не скрыта, без NPC в засаде | — (RPC `place_map_token`: игрок — свою фишку) | — (та же RPC) | мастер | да |
| `rolls` | все | свой профиль: `record_roll` (RPC) или напрямую только `profile_id` и `value` | — | — (старые удаляет триггер) | да |
| `roll_requests` | мастер; игрок — свой запрос | — (RPC `request_rolls`, мастер) | — | мастер; свой закрывает `record_roll` | да |
| `hidden_rolls` | мастер | мастер, только `value` и `label` | — | — (RPC `reveal_hidden_roll`, старые удаляет триггер) | нет, намеренно |
| `stat_changes` | владелец или мастер | — (триггер) | — | — (старые удаляет триггер) | да, приватная |
| `character_dossiers` | мастер; игрок — досье игроков и открытых NPC | — (RPC) | — (RPC) | — (каскад) | нет |
| `character_relations` | — (RPC) | — (RPC) | — | — (RPC) | нет |
| `character_secrets` | мастер; игрок — «все» и назначенные ему, только из доступных досье, без колонки `position` | — (RPC) | — | — (RPC) | нет |
| `character_secret_readers` | мастер | — (RPC) | — | — (RPC) | нет |
| `character_refresh` | своя строка | — | — (RPC и триггеры) | — | да |
| `phone_messages` | мастер; игрок — только функциями | — (RPC) | — (RPC) | — (RPC) | нет |
| `phone_contacts` | мастер; игрок — только функциями | — (RPC) | — (RPC) | — | нет |
| `phone_refresh` | своя строка | — (триггеры) | — (триггеры) | — | да |

## Права в новых миграциях

- Миграция отзывает права на новые таблицы, функции и представления у `public`, `anon` и `authenticated`, а потом выдаёт нужные. Права по умолчанию у баз могут отличаться, полагаться на них нельзя.
- SQL-тест раздела проверяет права ролей через `has_function_privilege` и `has_table_privilege`. После применения на живом проекте выполняется та же проверка.
- Находки проверяет `supabase/tests/handouts.sql`.

## Убранный игрок

Игрок убран из игры, когда заполнен `profiles.archived_at` ([players.md](players.md)). Токен, выданный раньше, живёт до часа, поэтому доступ закрывает база: `current_profile_id()` возвращает `null`, и на неё опираются политики, RPC и чтение файлов. Из таблиц, функций и файлов убранный получает только то же, что гость до входа, и строку `profile_list_refresh`. Права на уже открытый канал Realtime проверяет при входе в него и при обновлении токена, поэтому сайт, узнав об убирании, сразу выходит и закрывает каналы. Участники видят имена убранных: они нужны журналу и старым перепискам. Всё это проверяет `supabase/tests/archived-players.sql`: он перебирает все таблицы `public` на чтение и запись, поэтому новую таблицу нужно добавить в его проверочные данные, а новую функцию `security definer`, открытую вошедшим, — в его список.

## Управление игроками

- Игроков добавляет, меняет, убирает и возвращает только мастер: `create_player`, `update_player`, `archive_player`, `restore_player`, `player_auth_user` и `end_player_sessions` сами проверяют `is_master()` (ошибка `42501`) и не выданы `anon`. Вспомогательные функции не выданы никому. Это проверяет `supabase/tests/players.sql`.
- Пользователей Auth и пароли меняет Edge Function `manage-players`. Секретный ключ есть только в её окружении на сервере Supabase. Сначала функция спрашивает базу `is_master()` от имени вызвавшего и только потом берёт секретный ключ. Токен проверяет сама база, поэтому проверка на шлюзе выключена (`verify_jwt: false`).
- До пользователя мастера эти действия не дотягиваются: для него `player_auth_user` возвращает `null`.
- Пароль не короче 12 символов, это проверяет функция, а не только форма. Ни в базу, ни в логи пароль не пишется.
- После смены пароля и после убирания сессии игрока завершаются. Уже выданный токен живёт до часа: убранному доступ закрывает база, а при смене пароля открытый сайт выходит сам, по сигналу.
- Своя иконка — чужой SVG, который видят все, даже до входа. В разметку страницы он не вставляется: только CSS-маска из полностью закодированного `data:`-адреса (`ownIconMask`). Так скрипты в нём не выполняются, а внешние ресурсы не загружаются.

## Storage

| Бакет | Публичный | Лимит | Типы |
| --- | --- | --- | --- |
| `scene-photos` | нет | 50 КБ | JPEG, PNG, WebP |
| `location-maps` | нет | 70 КБ | JPEG, PNG, WebP |
| `location-photos` | нет | 50 КБ | JPEG, PNG, WebP |
| `portraits` | нет | 50 КБ | JPEG, PNG, WebP |
| `world-images` | нет | 70 КБ | JPEG, PNG, WebP |
| `handout-images` | нет | 70 КБ | JPEG, PNG, WebP |

- Ограничивающие (`restrictive`) политики на `storage.objects` для `select`, `insert`, `delete` пускают к этим бакетам только `authenticated` и только если `can_read_questroom_asset`, `can_insert_questroom_asset`, `can_delete_questroom_asset` вернули `true`. Так широкая политика Storage, если она когда-то появится, бакеты не откроет.
- `update` на этих бакетах запрещён ограничивающей политикой: файлы не перезаписываются, новый файл грузится по новому пути ([decisions.md](decisions.md), 2026-12-15).
- Игрок не может скачать закрытую карту (`is_open_to_players = false`), даже если она выбрана в активной сцене; проверка выполняется и в RLS `location_maps`, и в `can_read_questroom_asset`.
- Портрет NPC загружается по пути `npcs/{npc_id}-{upload_id}.{ext}`. Политика удаления распознаёт UUID в начале имени и не позволяет удалить текущий портрет NPC, участвующего в готовой или активной сцене, и любой портрет, на который ссылается снимок истории (`is_history_portrait`); мастер читает такие портреты, даже если NPC их уже сменил.
- Читать файлы этих бакетов может только вошедший с профилем: это отдельная ограничивающая политика `questroom_assets_select_participants`.
- Функции `can_*_questroom_asset` выданы и `anon`, но сразу возвращают `false`, если роль не `authenticated`.

## Каталог персонажей

Клиент пишет досье, связи, тайны и получателей только функциями мастера `save_character_dossier` и `save_scene_editor_npc`: прав на запись в эти таблицы у ролей нет. Общие поля досье (`character_dossiers`) игрок читает у игроков и открытых NPC; скрытый NPC не выдаёт себя ни карточкой, ни ID в чужих связях (`can_read_dossier`). Тайны читаются по тем же правилам и политикой RLS, и функцией `read_character_secrets`: мастер — всё, игрок — записи «все» и назначенные ему; колонка `position` не выдаётся. Список получателей (`character_secret_readers`) читает только мастер. Каталог читается через `list_character_dossiers` без игровых показателей и заметок. Профиль определяется по сессии. Удалить карточку игрока (`characters`) нельзя: политика удаления снята, право `delete` отозвано. Портрет персонажа игрока читают все участники, портрет NPC — если NPC открыт, стоит на столе или есть в телефонной книжке этого игрока.

Строки `npcs` читает только мастер: RLS не скрывает отдельные колонки, а в строке есть имя и показатели. NPC активной сцены игрок получает функцией `list_scene_npcs`: ID, портрет, признак `revealed` и имя, если NPC открыт. Это проверяет `supabase/tests/scene-for-players.sql`.

## Показ фото и изменения показателей

- Фото всем показывает функция `show_scene_photo`: только мастер, только фото активной сцены; фото её локации — `show_location_photo` с теми же условиями. Колонки показа клиенту на запись не выданы.
- `stat_changes` пишет только триггер на `characters`. Функции `set_player_stat` и `adjust_player_stat` работают с правами вызывающего, поэтому игроку изменить показатель не даёт RLS. Причина может быть личной: её видят только сам игрок и мастер.

## Карта

- Фишку двигает функция `place_map_token`: игрок только свою и только на карте, которая сейчас на столе и не скрыта. Координаты вне картинки база не принимает.
- NPC в засаде закрыт от игрока в четырёх местах: `map_tokens`, `scene_npcs`, `list_scene_npcs` и портрет в Storage. Это проверяет `supabase/tests/map.sql`.

## Материалы

- Файл фона, карты и картинки статьи игрок получает, только если ему видна строка, в которой записан этот путь. Закрыл мастер локацию или статью — следующий запрос файла получает отказ; изображение, которое уже показал браузер, отозвать нельзя.
- Доступ у карты один, на столе и в «Материалах» (`can_see_location_map`). Запуск сцены открывает её локацию, но не карту.
- Описание лежит отдельно от `locations`: строку локации активной сцены игрок читает, а RLS не скрывает отдельные колонки.
- `materials_refresh` сообщает только «перечитай»: ни ID, ни текста в нём нет.
- Копию сцены создаёт `copy_scene`: только мастер, не из активной сцены.
- Всё это проверяют `supabase/tests/materials.sql` и `supabase/tests/world-and-rules.sql`.

## Телефон

Игрок не читает `phone_messages` и `phone_contacts` напрямую: по `npc_id` каталог персонажей выдал бы неизвестного отправителя. Функции отдают игроку только `phone_contacts.id` и четыре цифры номера, а имя и портрет — если NPC в его книжке. Имя, под которым игрок сам сохранил номер (`save_phone_contact`), о настоящем NPC ничего не говорит; настоящее имя рядом с ним получает только мастер. Профиль определяется по сессии; чужой телефон, книжку и отправку от имени NPC или анонима функции разрешают только мастеру (`42501`). Удалить можно только сообщение анонима или NPC и только мастеру. В Realtime идёт `phone_refresh` без текста и ID сообщений. Всё это проверяет `supabase/tests/phone.sql`.

## Realtime

В публикации `supabase_realtime`: `character_refresh` и `phone_refresh` (только свой сигнал), `materials_refresh`, `profile_list_refresh`, `characters`, `scenes`, `scene_master_notes`, `table_state`, `scene_history_snapshots`, `npcs`, `npc_notes`, `scene_photos`, `map_tokens`, `rolls`, `roll_requests`, `character_notes`, `stat_changes`. Не в публикации: `hidden_rolls` (события удаления выдали бы скрытый бросок мастера), `scene_npc_ambush` (выдали бы засаду), `scene_npcs` (о её изменении сообщает `scenes.updated_at`), `locations`, `location_maps`, `location_materials`, `location_master_notes`, `world_articles`, `rule_sections` (о них сообщает `materials_refresh`), `profiles`, `phone_messages`, `phone_contacts`, `character_dossiers`, `character_relations`, `character_secrets`, `character_secret_readers`.

- `postgres_changes` проверяет `select`-политику для каждого подписчика: игрок не получит изменения `scene_master_notes`, `npc_notes`, `scene_history_snapshots`, `npcs`, чужих `character_notes` и `stat_changes` и строк, которые ему не видны.
- ⚠️ События `DELETE` Realtime по RLS не фильтрует и шлёт всем подписчикам таблицы, но только первичный ключ строки. Для приватных таблиц это `scene_id`, `npc_id`, `profile_id` или `id` без содержимого. Утечки текста нет; если это станет важно — убрать приватные таблицы из публикации и уведомлять мастера иначе.
- ✅ Кто в сети: канал `questroom-table-presence` приватный. Политики на `realtime.messages` пускают в него только вошедших с профилем и только с Presence, рассылать в нём сообщения нельзя. Ключ присутствия выбирает браузер, сервер его с профилем не сверяет. Остальные каналы публичные: через них идут только `postgres_changes`, которые проверяет RLS таблиц. Поэтому «Allow public access» в настройках Realtime остаётся включённым.
- ✅ Указатель на карте: канал `questroom-table-map` приватный, участник с профилем может только слушать. Рассылает функция `point_at_map`, автора она берёт из сессии.
- Если строка после изменения стала невидимой (фото скрыли), событие игроку не придёт; клиент перечитывает список ([decisions.md](decisions.md), 2026-12-15).

## Копия базы

В выгрузке (`npm run backup`, [backup.md](backup.md)) лежат адреса и хэши паролей, поэтому она хранится вне репозитория. При восстановлении в новый проект права гостей по умолчанию снимает начало `schema.sql`: без него Supabase выдал бы `anon` все права на таблицы и функции.

## Проверка на живом проекте

Запускать в SQL Editor тестового проекта, затем рабочего. Ничего не меняют.

```sql
-- RLS on every public table: expect true everywhere
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname;

-- Table grants of anon and authenticated: compare with the table above
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type)
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by grantee, table_name order by table_name, grantee;

-- MAINTAIN is missing from role_table_grants: expect no rows
select relname, r.rolname from pg_class c cross join pg_roles r
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  and r.rolname in ('anon', 'authenticated') and has_table_privilege(r.oid, c.oid, 'MAINTAIN')
order by relname, r.rolname;

-- Policies
select tablename, policyname, permissive, roles, cmd from pg_policies
where schemaname in ('public', 'storage', 'realtime') order by tablename, cmd;

-- Realtime publication
select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename;

-- Buckets: expect public = false
select id, public, file_size_limit, allowed_mime_types from storage.buckets;
```
