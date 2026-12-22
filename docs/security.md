# Безопасность данных

Dec 17, 2026 · статус сверен с SQL в [supabase/migrations/](../supabase/migrations/); все запросы из «Проверки на живом проекте» прогнаны на `questroom-test` Dec 17, 2026

Чек-лист того, что защищает данные стола. Источник правды — миграции в `supabase/migrations/`. Статус ниже сверен с SQL и подтверждён на `questroom-test` запросами из раздела «Проверка на живом проекте». На `questroom-prod` миграции ещё не применены, там есть только `profiles`: после применения прогнать там те же запросы.

Обозначения: ✅ — выполнено по SQL; ⚠️ — известный недочёт; — — нет политики, операция запрещена.

## Чек-лист

- ✅ RLS включён на всех таблицах.
- ✅ У каждой таблицы есть политика на каждую разрешённую операцию; где политики нет, RLS запрещает операцию.
- ⚠️ Гранты почти минимальные. Проверено на `questroom-test`: `select`, `insert`, `update`, `delete` есть только там, где их выдают миграции. У `anon` таких прав нет ни на одной таблице. На `profiles` обе роли читают только `id` и `email`: это колоночный грант, в `role_table_grants` его не видно. Но у `anon` и `authenticated` на всех 13 таблицах остались выданные Supabase по умолчанию `REFERENCES`, `TRIGGER`, `TRUNCATE` и `MAINTAIN`. Через API сайта ими не воспользоваться: PostgREST не выполняет `TRUNCATE`, `LOCK TABLE` и DDL. RLS при этом `TRUNCATE` не останавливает, а `MAINTAIN` разрешает `LOCK TABLE`. `MAINTAIN` (Postgres 17) в `role_table_grants` не видно, его показывает второй запрос на гранты ниже. Их отзывает миграция `20261217000100_revoke_default_grants.sql`, в том числе для будущих таблиц; после её применения на обоих проектах первый запрос на гранты ниже должен показать у `anon` пустой список, второй — ни одной строки, и пункт станет ✅.
- ✅ `scenes.status` и `table_state` клиент напрямую не меняет: `status` нет в колоночных грантах `insert`/`update` на `scenes`, на `table_state` у `authenticated` только `select`. Меняются они функциями `start_scene`, `complete_active_scene`, `restore_scene`, `delete_scene`.
- ✅ Функции `security definer` задают `search_path`. RPC `start_scene`, `complete_active_scene`, `restore_scene`, `delete_scene` отозваны у `anon`, выданы `authenticated` и сами проверяют `is_master()` (ошибка `42501`).
- ✅ Storage: три приватных бакета, закрыты политиками (см. ниже). Клиент читает файлы авторизованным запросом, без public URL и signed URL ([decisions.md](decisions.md), 2026-12-15).
- ✅ Realtime: приватные таблицы в публикации защищены RLS (см. ниже).
- ✅ Секреты не попадают в бандл: в браузер идут только `VITE_SUPABASE_URL` и publishable key. `npm run check:secrets` после сборки ищет в `dist/` `sb_secret_…`, JWT с ролью `service_role` и, если есть `.env.test.local`, тестовые пароли длиной от 8 символов (короткие случайно совпадают с кодом, скрипт о них предупреждает). CI запускает его после `npm run build`.
- ✅ Регистрации нет: пользователей Auth заводит владелец проекта, `profiles.id` ограничен check-ом известными ключами.

## Таблицы

Кто может выполнить операцию. «Мастер» — `is_master()`, «все» — любой вошедший (`authenticated`), «активная сцена» — сцена со `status = 'active'`.

| Таблица | select | insert | update | delete | Realtime |
| --- | --- | --- | --- | --- | --- |
| `profiles` | все и `anon`, только `id`, `email` | — | — | — | нет |
| `characters` | все | мастер | мастер | мастер | да |
| `character_notes` | владелец или мастер | владелец, не мастер | владелец, не мастер | владелец, не мастер | нет |
| `locations` | все | мастер | мастер | мастер | да |
| `scenes` | мастер; игрок — только активную | мастер, статус `ready`; без колонки `status` | мастер, сцена `ready`/`active`; без колонки `status` | мастер, кроме активной | да |
| `scene_master_notes` | мастер | мастер, сцена `ready`/`active` | мастер, сцена `ready`/`active` | мастер, сцена `ready`/`active` | да, приватная |
| `table_state` | все | — (RPC) | — (RPC) | — | да |
| `scene_history_snapshots` | мастер | — (RPC) | — | — | да, приватная |
| `location_maps` | мастер; игрок — выбранную карту активной сцены, только если мастер её не скрыл | мастер | мастер, если карта не в истории и локация не в активной сцене | мастер; карту активной сцены не даёт удалить триггер | да |
| `npcs` | мастер; игрок — NPC активной сцены | мастер | мастер, если NPC не в истории | мастер; NPC активной сцены — триггер | да |
| `npc_notes` | мастер | мастер | мастер | мастер | да, приватная |
| `scene_photos` | мастер; игрок — не скрытые фото активной сцены | мастер, сцена `ready`/`active` | мастер, сцена `ready`/`active`; колонки `storage_path`, `caption`, `hidden`, `sort_order` | мастер, сцена `ready`; фото активной сцены — триггер | да |
| `scene_npcs` | мастер; игрок — связи активной сцены | мастер, сцена `ready`/`active` | — (грант отозван) | мастер, сцена `ready`/`active` | да |
| `phone_messages` | мастер; игрок — только функциями | мастер, пока не применена `20261222000200`; затем — (RPC) | — (RPC) | — (RPC) | нет |
| `phone_contacts` | мастер; игрок — только функциями | — (RPC) | — (RPC) | — | нет |
| `phone_refresh` | своя строка | — (триггеры) | — (триггеры) | — | да |

## Storage

| Бакет | Публичный | Лимит | Типы |
| --- | --- | --- | --- |
| `scene-photos` | нет | 50 КБ | JPEG, PNG, WebP |
| `location-maps` | нет | 70 КБ | JPEG, PNG, WebP |
| `portraits` | нет | 50 КБ | JPEG, PNG, WebP |

- Ограничивающие (`restrictive`) политики на `storage.objects` для `select`, `insert`, `delete` пускают к этим бакетам только `authenticated` и только если `can_read_questroom_asset`, `can_insert_questroom_asset`, `can_delete_questroom_asset` вернули `true`. Так широкая политика Storage, если она когда-то появится, бакеты не откроет.
- `update` на этих бакетах запрещён ограничивающей политикой: файлы не перезаписываются, новый файл грузится по новому пути ([decisions.md](decisions.md), 2026-12-15).
- Игрок не может скачать карту активной сцены, если у сцены `map_hidden = true`; проверка выполняется и в RLS `location_maps`, и в `can_read_questroom_asset`.
- Портрет NPC загружается по пути `npcs/{npc_id}-{upload_id}.{ext}`. Политика удаления распознаёт UUID в начале имени и не позволяет удалить текущий портрет NPC, участвующего в готовой или активной сцене, и любой портрет, на который ссылается снимок истории (`is_history_portrait`); мастер читает такие портреты, даже если NPC их уже сменил.
- Функции `can_*_questroom_asset` выданы и `anon`, но сразу возвращают `false`, если роль не `authenticated`.

## Каталог персонажей

После миграции `20261221000100` клиент пишет досье, связи, тайны и получателей только функциями мастера `save_character_dossier` и `save_scene_editor_npc`: прав на запись в эти таблицы у ролей нет. Общие поля досье (`character_dossiers`) читают все участники. Тайны читаются по тем же правилам и политикой RLS, и функцией `read_character_secrets`: мастер — всё, игрок — записи «все» и назначенные ему; колонка `position` не выдаётся. Список получателей (`character_secret_readers`) читает только мастер. Каталог читается через `list_character_dossiers` без игровых показателей и заметок. Профиль определяется по сессии. Удалить карточку игрока (`characters`) нельзя: политика удаления снята, право `delete` отозвано. Для портретов участников каталога разрешено чтение текущего пути вне зависимости от сцены. Доступ к строкам NPC остаётся прежним.

## Телефон

Игрок не читает `phone_messages` и `phone_contacts` напрямую: по `npc_id` каталог персонажей выдал бы неизвестного отправителя. Функции (`20261222000100_phone.sql`) отдают игроку только `phone_contacts.id` и четыре цифры номера, а имя и портрет — если NPC в его книжке. Имя, под которым игрок сам сохранил номер (`save_phone_contact`, `20261222000150_phone_saved_contacts.sql`), о настоящем NPC ничего не говорит; настоящее имя рядом с ним получает только мастер. Профиль определяется по сессии; чужой телефон, книжку и отправку от имени NPC или анонима функции разрешают только мастеру (`42501`). Удалить можно только сообщение анонима или NPC и только мастеру. В Realtime идёт `phone_refresh` без текста и ID сообщений. Всё это проверяет `supabase/tests/phone.sql`.

## Realtime

В публикации `supabase_realtime`: `character_refresh` и `phone_refresh` (только свой сигнал), `characters`, `locations`, `scenes`, `scene_master_notes`, `table_state`, `scene_history_snapshots`, `location_maps`, `npcs`, `npc_notes`, `scene_photos`, `scene_npcs`. Не в публикации: `profiles`, `character_notes`, `phone_messages`, `phone_contacts`.

- `postgres_changes` проверяет `select`-политику для каждого подписчика: игрок не получит изменения `scene_master_notes`, `npc_notes`, `scene_history_snapshots` и строк, которые ему не видны.
- ⚠️ События `DELETE` Realtime по RLS не фильтрует и шлёт всем подписчикам таблицы, но только первичный ключ строки. Для приватных таблиц это `scene_id` или `npc_id` без содержимого. Утечки текста нет; если это станет важно — убрать приватные таблицы из публикации и уведомлять мастера иначе.
- Если строка после изменения стала невидимой (фото скрыли), событие игроку не придёт; клиент перечитывает список ([decisions.md](decisions.md), 2026-12-15).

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
where schemaname in ('public', 'storage') order by tablename, cmd;

-- Realtime publication
select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename;

-- Buckets: expect public = false
select id, public, file_size_limit, allowed_mime_types from storage.buckets;
```
