# Questroom Table

Общий онлайн-стол для настольных ролевых игр, первая из них — Questroom: мастер и игроки заходят под своими профилями и видят одно состояние стола. Подробно — в [спецификации](docs/spec.md).

## Как пользоваться сайтом

- [Инструкция для мастера](docs/guide-master.md): подготовка игры и ведение за столом.
- [Инструкция для игроков](docs/guide-player.md): вход, стол, телефон персонажа, находки.

## Для разработки и установки

Стек: Vite + Svelte 5 + TypeScript на фронте, Supabase (Auth, база, Realtime) на бэке, хостинг — GitHub Pages.

**Хочешь такой сайт для своей игры?** Пошаговая инструкция для тех, кто никогда этого не делал, — в разделе [«Новый проект для другой игры»](#новый-проект-для-другой-игры).

## Supabase

Владелец: [tachisis](https://github.com/tachisis). Доступ к проектам, ключи и пароли выдаёт владелец.

Два готовых проекта, оба уже настроены: таблица `profiles` и пользователи Auth, по одному на профиль.

| Проект | Для чего | Ключи в файле |
| --- | --- | --- |
| `questroom-prod` | только рабочий сайт, локально не подключается | нет, в переменных репозитория |
| `questroom-test` | `npm run dev` и `npm test` | `.env.test.local` |

Ключи и пароли в репозитории не хранятся. URL и publishable key лежат в панели Supabase: кнопка Connect или Project Settings → API Keys. Пароль мастера меняется там же, в Authentication → Users. Игроков, их имена, иконки, порядок и пароли ведёт мастер на сайте, в разделе «Игроки» ([docs/players.md](docs/players.md)). Схема базы — SQL-миграции в [supabase/migrations/](supabase/migrations/): первая, `20261223000800_initial_schema.sql`, создаёт всё целиком, без людей и персонажей. Другую игру ставят по разделу «Новый проект для другой игры».

### Миграции

Миграции применяет Supabase CLI (стоит в `devDependencies`). Сначала на `questroom-test`, проверить, потом на `questroom-prod`.

```sh
npx supabase login                         # один раз на компьютер
npx supabase link --project-ref <ref>      # выбрать проект; спросит пароль базы
npx supabase db push --remote --dry-run    # показать, какие миграции не применены
npx supabase db push --remote              # применить их по порядку
```

`<ref>` — Project Settings → General → Project ID. `db push` смотрит в таблицу `supabase_migrations.schema_migrations`, что уже применено. SQL, запущенный руками в SQL Editor, туда не записывается: такую миграцию нужно отметить `npx supabase migration repair --remote --status applied <версия>`, иначе `db push` запустит её снова.

Права проверяют SQL-файлы из [supabase/tests/](supabase/tests/): каждый запускают в SQL Editor тестового проекта целиком, его записи откатываются транзакцией.

В описании PR пиши, когда применять миграцию: до деплоя (прежняя версия сайта должна с ней работать) или после. Таблицу убирают из публикации Realtime только **после** деплоя сайта, который на неё не подписан: иначе Realtime отклонит весь канал. Если часть миграций идёт после деплоя, `db push` не подходит: он применит все сразу. Выполни нужный файл целиком в SQL Editor, отметь его через `migration repair`, а `db push` запусти уже после деплоя.

Перед миграцией рабочей базы сделай копию: `npm run backup` ([docs/backup.md](docs/backup.md)).

Новая миграция: `npx supabase migration new <имя>` создаст пустой файл с текущим временем в имени.

### Базы, созданные прежними миграциями

23 декабря 2026 одна миграция `20261223000800_initial_schema.sql` заменила 34 прежние. В базе, которая через них прошла, один раз меняют список применённых миграций. Таблицы и данные при этом не меняются, а до этого `db push` отказывается работать.

**Сначала в базе должны быть все прежние миграции**, иначе `db push` будет отвечать «всё применено» на неполной базе. Последний коммит с ними — `cb8e71a`:

```sh
npm run backup                                  # рабочая база: сначала копия
git switch --detach cb8e71a
npx supabase db push --remote --dry-run         # должно быть «up to date»; если нет — db push --remote
git switch -
```

Потом обе команды подряд и проверка:

```sh
git ls-tree --name-only cb8e71a supabase/migrations/ | grep -oE '[0-9]{14}' |
  xargs npx supabase migration repair --remote --status reverted
npx supabase migration repair --remote --status applied 20261223000800
npx supabase db push --remote --dry-run         # «up to date»
```

Если остановиться после первой, `db push` попробует создать таблицы заново, получит ошибку и ничего не изменит: выполни вторую.

### Edge Function

Игроков создаёт и блокирует функция [supabase/functions/manage-players](supabase/functions/manage-players/index.ts): для этого нужен секретный ключ, которому в браузере не место. Ключи она получает от Supabase сама, задавать их не нужно.

```sh
npx supabase functions deploy manage-players --project-ref <ref>
```

Порядок: миграция, функция, деплой сайта. `npm run test:local` запускает функцию вместе с локальной базой.

## Новый проект для другой игры

Инструкция с нуля: от регистрации до сайта, на который заходят игроки. Программировать не нужно, понадобится компьютер и примерно час. Один сайт обслуживает одну игру ([docs/spec.md](docs/spec.md), раздел 5).

Сайт состоит из двух частей, обе бесплатны для небольшой игры:

- **GitHub** хранит файлы сайта и показывает его в интернете;
- **Supabase** хранит игроков, пароли, персонажей, карты и переписку.

Названия кнопок даны по-английски, как в самих сервисах. Они иногда меняются: если кнопки нет на месте, ищи похожую рядом.

### Шаг 1. Зарегистрируйся

1. **GitHub.** Открой [github.com/signup](https://github.com/signup), укажи почту, пароль и имя пользователя и подтверди почту. Имя пользователя будет видно в адресе сайта: `https://<имя>.github.io/…`.
2. **Supabase.** Открой [supabase.com/dashboard](https://supabase.com/dashboard) и войди кнопкой **Continue with GitHub**: отдельный пароль не нужен.
3. **Node.js.** Скачай с [nodejs.org](https://nodejs.org/) версию 22 или новее (LTS) и установи, как обычную программу. Она нужна один раз, чтобы создать базу.

### Шаг 2. Скопируй сайт к себе

1. На GitHub нажми **+** справа вверху → **Import repository**.
2. В адрес исходного репозитория вставь `https://github.com/tachisis/questroom-table`. Логин и пароль не нужны.
3. Придумай имя своей копии латиницей, без пробелов, например `my-game`. Оно тоже войдёт в адрес сайта.
4. Выбери **Public**: на бесплатном тарифе GitHub публикует сайты только из открытых репозиториев. Файлы сайта увидит любой, но паролей и данных игры в них нет.
5. Нажми **Begin import** и дождись конца. Откроется твой репозиторий, то есть папка с файлами сайта.

Если на вкладке **Actions** появится красный крестик, это нормально: сайт ещё не настроен.

### Шаг 3. Впиши свою игру

1. В своём репозитории открой файл `src/game/game.ts` и нажми карандаш (**Edit this file**).
2. В самом низу, в `SITE_PATH`, впиши имя своего репозитория между косыми чертами: `'/my-game/'`. Без этого откроется пустая страница.
3. Строкой выше, в `SOURCE_URL`, впиши адрес своего репозитория: `'https://github.com/<имя>/my-game'`. На него ведут ссылки на странице «О проекте»: [лицензия](#лицензия) требует показывать игрокам код именно твоей версии.
4. Поменяй название игры (`name`), новости бегущей строки (`news`), названия показателей и подписи к броскам. Меняй только текст внутри кавычек `'…'`, а кавычки, запятые и скобки оставляй. Внутри текста вместо `'` пиши `’`. Английские слова `sleep`, `hunger`, `physical`, `mental` не трогай.
5. Нажми **Commit changes** → **Commit directly to the main branch** → **Commit changes**. Так сохраняются изменения на GitHub.

Фон и иконку вкладки можно заменить сразу или потом: открой папку `src/game/`, нажми **Add file → Upload files** и загрузи свои файлы с теми же именами, `background.webp` и `favicon.svg`. Цвета лежат в `src/app.css`.

### Шаг 4. Создай проект Supabase

1. В [панели Supabase](https://supabase.com/dashboard) нажми **New project**.
2. Придумай название, нажми **Generate a password** и сохрани пароль базы: он понадобится в шаге 5. Регион выбери поближе к игрокам. Остальное не меняй.
3. Через пару минут проект будет готов. Открой **Authentication → Sign In / Providers**, выключи **Allow new users to sign up** и сохрани. Иначе в базе сможет зарегистрироваться посторонний.
4. Скопируй в заметку три значения:

| Что | Где взять | Как выглядит |
| --- | --- | --- |
| Project ID | **Project Settings → General** | 20 латинских букв |
| адрес проекта | кнопка **Connect** вверху страницы | `https://<Project ID>.supabase.co` |
| publishable key | **Project Settings → API Keys** | начинается с `sb_publishable_` |

5. В своём репозитории снова открой `src/game/game.ts` и впиши адрес проекта в `PRODUCTION_SUPABASE_URL`, между кавычками. С ним сайт не запустится на компьютере, только в интернете: так никто случайно не испортит настоящую игру. Строкой ниже, в `BACKUP_FOLDER`, впиши папку на своём компьютере для копий базы, например `'~/Backups/my-game'`.

**Ключ `sb_secret_…` или `service_role` никуда не копируй и никому не показывай:** он открывает всю базу в обход паролей.

### Шаг 5. Создай базу

1. В своём репозитории на GitHub нажми **Code → Download ZIP** и распакуй архив.
2. Открой терминал: на Mac это программа «Терминал», на Windows — «Командная строка».
3. Напиши `cd`, пробел, перетащи в окно распакованную папку (в ней лежит файл `README.md`) и нажми Enter.
4. Выполни команды по одной, вместо `<Project ID>` подставь своё значение:

```sh
npx supabase@3.7.0 login
npx supabase@3.7.0 link --project-ref <Project ID>
npx supabase@3.7.0 db push --remote
npx supabase@3.7.0 functions deploy manage-players --use-api --project-ref <Project ID>
```

- На вопрос `Ok to proceed?` ответь `y`.
- Первая команда откроет браузер, чтобы войти в Supabase.
- Если команда спросит пароль базы, вставь его из шага 4. Буквы при вводе не видны, так и должно быть.
- Третья создаёт таблицы: согласись, когда она спросит подтверждение. Четвёртая ставит функцию, которая добавляет игроков.

### Шаг 6. Заведи мастера

1. В Supabase открой **Authentication → Users → Add user → Create new user**.
2. Впиши любой выдуманный адрес, например `master@my-game.local`, и длинный пароль, отметь **Auto Confirm User** и создай пользователя. Писем на этот адрес не будет, запоминать его не нужно. Только не бери личную почту: логины видны всем, кто открыл сайт. Пароль сохрани, с ним ты будешь входить на сайт. Других пользователей здесь не добавляй: игроков ты добавишь на самом сайте.
3. Открой **SQL Editor**, вставь целиком содержимое файла [supabase/create-master.sql](supabase/create-master.sql) и нажми **Run**. Должно появиться `Success`.

### Шаг 7. Опубликуй сайт на GitHub

1. В своём репозитории открой **Settings → Pages** и в поле **Source** выбери **GitHub Actions**. Предложенные шаблоны не нужны.
2. Открой **Settings → Secrets and variables → Actions**, вкладку **Variables** (не Secrets). Кнопкой **New repository variable** добавь две переменные:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | адрес проекта из шага 4 |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | publishable key из шага 4 |

3. Открой **Actions → Deploy → Run workflow** и ещё раз **Run workflow**. Если GitHub просит сначала включить workflows, согласись.
4. Через несколько минут рядом с запуском появится зелёная галочка. Сайт открывается по адресу `https://<имя пользователя>.github.io/<имя репозитория>/`, он же написан в **Settings → Pages**. Первый раз это может занять до 10 минут.

### Шаг 8. Позови игроков

1. Открой сайт на компьютере и войди мастером с паролем из шага 6.
2. В разделе «Игроки» добавь игроков. Пароль каждого показывается один раз: сразу перешли его игроку.
3. Отправь игрокам адрес сайта. Готово.

### Что дальше

- **Получать новые функции:** [«Обновления копии»](#обновления-копии).
- **Поменять тексты или фон:** правь файлы на GitHub, как в шаге 3. После каждого сохранения сайт обновляется сам за несколько минут.
- **Supabase засыпает.** На бесплатном тарифе проект, которым не пользуются около недели, ставится на паузу. Supabase предупредит письмом. Перед игрой зайди в панель и, если нужно, запусти проект снова.
- **Копии.** Автоматических копий на бесплатном тарифе нет. Как делать свои — в [docs/backup.md](docs/backup.md), для этого нужна установка из раздела «Запуск локально».
- **Тесты для разработчиков.** Workflow **E2E** проверяет каждый PR с кодом на временной базе, настраивать для этого ничего не нужно («Тесты на PR»). Если тесты не нужны: **Actions → E2E → Disable workflow**.

### Если что-то не получилось

| Что видно | Что сделать |
| --- | --- |
| Адрес сайта показывает 404 | подожди 10 минут; проверь зелёную галочку в **Actions** и **Source: GitHub Actions** из шага 7 |
| Пустая страница | `SITE_PATH` не совпадает с именем репозитория (шаг 3) |
| «Нет связи с сервером» | проверь адрес и ключ в переменных из шага 7 и не стоит ли проект Supabase на паузе; после правки переменных снова запусти **Deploy** |
| На экране входа нет мастера | не выполнен `create-master.sql` из шага 6 |
| `… must hold exactly one user …` в SQL Editor | в **Authentication → Users** должен быть ровно один пользователь, мастер: создай его (шаг 6, пункт 2) или удали лишних |
| Красный крестик в **Actions** | открой запуск и посмотри, какой шаг красный. `format:check` или `check` — в `game.ts` пропала кавычка, запятая или скобка: сравни со [старым файлом](https://github.com/tachisis/questroom-table/blob/main/src/game/game.ts). `npm run build` — не заданы переменные из шага 7: добавь их и снова запусти **Deploy**. Шаг публикации — не включён GitHub Pages |
| Игрок не добавляется | не поставлена функция: последняя команда шага 5 |
| `npx` не найден | установи Node.js и открой терминал заново |

## Обновления копии

Сайт дорабатывают, и новое выходит [релизами](https://github.com/tachisis/questroom-table/releases). Сама копия не обновляется: ты забираешь релиз, когда удобно, лучше не перед самой игрой. Игроки, карты и переписка остаются на месте.

Чтобы обновления вливались без конфликтов, меняй в копии только папку `src/game/` и цвета в `src/app.css`, а миграции не трогай.

### Один раз: приготовить компьютер

1. Установи [Git](https://git-scm.com/downloads) и [GitHub Desktop](https://desktop.github.com/). Node.js у тебя уже стоит с шага 1. Ещё нужен [Docker Desktop](https://www.docker.com/products/docker-desktop/): с ним ты проверяешь новую версию и делаешь копию базы.
2. В GitHub Desktop войди в свой GitHub и выбери **File → Clone repository** → твоя копия. Это папка репозитория на компьютере, которая, в отличие от ZIP, умеет обновляться.
3. Открой терминал в этой папке (`cd` и перетащить папку, как в шаге 5).
4. Только для копий, сделанных до релиза 1.2.0 (в папке `scripts` нет файла `update.ts`): забери этот релиз командами ниже, а дальше действуй с пункта 2 следующего раздела.

```sh
git switch -c update-v1.2.0
git pull --no-rebase --no-edit https://github.com/tachisis/questroom-table v1.2.0
```

Если команда напишет `CONFLICT`, открой названные файлы и найди строки `<<<<<<<`, `=======` и `>>>>>>>`: выше `=======` твой вариант, ниже новый. Оставь свои тексты, добавь новое и сотри эти три строки. Потом `git add <файл>` и `git commit --no-edit`. Передумал — `git merge --abort`, `git switch main`, `git branch -d update-v1.2.0`.

### Каждый раз

1. **Забери релиз:** открой терминал в папке копии (ветка `main`) и выполни `npm run update`. Команда вливает новый релиз в отдельную ветку, например `update-v1.2.0`, и пишет, какие в нём новые миграции, менялась ли функция и что сказано в [docs/updates.md](docs/updates.md). Ветку `main`, GitHub и базу она не трогает. Нужен конкретный релиз — `npm run update -- v1.2.0`.
2. **Проверь новую версию:** запусти Docker Desktop, потом `npm ci` и `npm run dev:local`. Откроется твой сайт из новой ветки на временной пустой базе: мастер и четыре игрока, пароль у всех `local-test-password` ([«Сайт на временной базе»](#сайт-на-временной-базе)). Первый запуск идёт несколько минут. Проверь, что сайт открывается, название и фон на месте, сцена запускается и кубик бросается. Настоящих игроков и карт там нет, рабочая игра не меняется. Остановить — Ctrl+C.

   Что-то не так — не продолжай: `git switch main`, и всё останется как было.
3. **Сделай копию базы:** `npm run backup` ([docs/backup.md](docs/backup.md)). Нужен вход `npx supabase@3.7.0 login`.
4. **Перенеси обновление в `main`** (пока только на компьютере):

   ```sh
   git switch main
   git merge --no-edit update-v1.2.0
   ```

5. **Обнови базу.** Если в описании релиза не сказано иначе:

   ```sh
   npx supabase@3.7.0 link --project-ref <Project ID>
   npx supabase@3.7.0 db push --remote --dry-run     # какие миграции ещё не применены
   npx supabase@3.7.0 db push --remote
   npx supabase@3.7.0 functions deploy manage-players --use-api --project-ref <Project ID>
   ```

   Последняя команда нужна, только если менялась функция. Если какую-то миграцию нужно применить после публикации, `db push` не подходит: он применит все сразу. Тогда действуй, как описано в разделе [«Миграции»](#миграции).
6. **Опубликуй:** в GitHub Desktop нажми **Push origin**. Через несколько минут сайт обновится сам; проверь зелёную галочку в **Actions** и попроси игроков перезагрузить страницу. Ветку обновления можно удалить: `git branch -d update-v1.2.0`.

Если команда сообщила о пересекающихся правках, чаще всего это `src/game/game.ts`: оставь свои тексты и добавь новые строки из обновления. Сначала закончи конфликт, потом проверяй.

## Запуск локально

Нужен Node.js 22 (как в CI).

На Windows `npm run dev:local`, `npm run test:local` и `npm run backup` ещё никто не проходил целиком: там проверено только, что они запускаются и доходят до Docker.

1. Установить зависимости. Заодно включится pre-commit-хук: Prettier форматирует файлы в коммите, Stylelint проверяет CSS.

   ```sh
   npm install
   ```

2. Создать в корне файл `.env.test.local` с ключами `questroom-test`. Файл в `.gitignore`, в репозиторий не попадает. Все переменные с описанием — в [.env.example](.env.example). Если остались прежний `.env` с ключами `questroom-prod` и папка `dist/`, удали их.

   ```sh
   VITE_SUPABASE_URL=https://<project>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
   ```

3. Запустить:

   ```sh
   npm run dev
   ```

   С адресом рабочей базы сайт локально не запускается и не собирается: его останавливает `vite.config.ts`. Нет ключей `questroom-test` — подойдёт `npm run dev:local`, ему нужен только Docker.

   Сайт откроется на http://localhost:5173/questroom-table/. На окне меньше 1280 × 720 откроется вид для смартфона, у мастера свой.

## Команды

| Команда | Что делает |
| --- | --- |
| `npm run dev` | дев-сервер с тестовым Supabase из `.env.test.local` |
| `npm run dev:test` | то же самое, прежнее имя команды |
| `npm run dev:local` | дев-сервер с пустой временной базой в Docker: посмотреть ветку с новой миграцией, см. ниже |
| `npm run test:local` | Playwright-тесты на временной локальной базе в Docker, см. «Тесты» |
| `npm test` | Playwright-тесты на `questroom-test` (сами поднимают `dev:test` на порту 5174) |
| `npm run build` | сборка в `dist/` для деплоя, её запускает GitHub; локально — `npm run build -- --mode test` |
| `npm run preview` | собрать сайт с тестовой базой и посмотреть сборку |
| `npm run storybook` | Storybook с общими компонентами на http://localhost:6006 |
| `npm run build-storybook` | собрать Storybook в `storybook-static/` |
| `npx storybook tools docs list` | компоненты с описаниями для агентов; `docs show --id <id>` — пропсы и примеры одного |
| `npm run format` / `format:check` | отформатировать / проверить Prettier |
| `npm run lint:css` / `lint:css:fix` | проверить / исправить CSS в `.css` и `.svelte` (Stylelint, правила проекта — в `stylelint/`) |
| `npm run check` | проверить типы TypeScript в `.ts` и `.svelte` (`svelte-check`) |
| `npm run check:secrets` | после сборки проверить, что в `dist/` нет секретных ключей и тестовых паролей |
| `npm run backup` | копия рабочей базы и файлов в папку `BACKUP_FOLDER` из `src/game/game.ts`, нужны Docker и `npx supabase login` ([docs/backup.md](docs/backup.md)) |
| `npm run update` | забрать новый релиз Questroom Table в отдельную ветку копии сайта ([«Обновления копии»](#обновления-копии)) |
| `npm run gen:types` | заново сгенерировать типы базы в `src/lib/supabase/database.types.ts` |

### Сайт на временной базе

`npm run dev:local` запускает сайт на пустой базе из миграций текущей ветки. Так смотрят ветку, миграции которой ещё нет в общих проектах: ни рабочая база, ни `questroom-test` не меняются. Нужен запущенный Docker (на Mac — Docker Desktop).

В базе мастер и четыре игрока, пароль у всех `local-test-password`. Адрес сайта печатает сама команда. Ctrl+C останавливает сайт и удаляет базу вместе со всем, что в ней создано. Открытые `npm run dev` и `dev:test` не мешают: сайт займёт следующий свободный порт. Одновременно с `test:local` команда не работает: база у них одна.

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

Команда запускает в Docker пустой Supabase, применяет все миграции из текущей ветки, заводит мастера и четырёх игроков и запускает тесты, а после них удаляет базу. Ctrl+C тоже удаляет её. Первый запуск дольше: скачиваются образы Supabase. На `questroom-test` и на прод она не ходит, даже если их адреса заданы в `.env.test.local` или в переменных окружения.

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
    game.ts              название, новости бегущей строки, названия показателей, подписи к броскам, адрес сайта и его кода
    background.webp      фон сцены
    favicon.svg          иконка вкладки
  lib/
    stores/
      auth.svelte.ts     сессия, вход, выход и фоновая проверка профиля
      profiles.svelte.ts список участников: имена, иконки и порядок для всех экранов
      presence.svelte.ts участники в сети через Presence
      phone.svelte.ts    телефон персонажа: непрочитанные, переписка, отправка
      handouts.svelte.ts находки: список, новые для игрока, просмотр поверх раздела
      roll-outbox.svelte.ts свои броски, которые ещё не дошли до сервера
      reloader.ts        перечитка по сигналу без устаревших ответов
      table-state.svelte.ts состояние сцены и строка стола через Realtime
      table-map.svelte.ts   фишки на карте и указатель «смотрите сюда»
      game-table.svelte.ts  данные стола: сцена, карты, фото, NPC, персонажи, заметки, броски
    router/
      router.svelte.ts   адрес раздела после #
    supabase/
      client.ts          клиент Supabase (таймаут запросов 10 с → «нет связи»)
      connection.ts      сигнал «возможно, связь пропала» от запросов и каналов
      realtime.ts        openChannel: канал Realtime, который открывается с токеном и заново после закрытия
      errors.ts          AppError и toAppError: ошибки Supabase → понятный экрану kind
      database.types.ts  типы базы, генерирует `npm run gen:types`, руками не правим
    repositories/
      profiles.ts        чтение списка участников из таблицы profiles
      table-state.ts     чтение единственной строки table_state
      characters.ts      досье, доступ к тайнам и обновления каталога
      scene-editor.ts    данные и операции редактора сцен и NPC
      locations.ts       локации, их карты и доступ игроков
      location-photos.ts фото локаций и перенос фото из сцены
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
        history-entries.ts        записи в истории браузера: «Назад» закрывает переписку или находку, а не сайт
        CompactPlayerScreen.svelte вид игрока для смартфона: переписка, показатели, находки, бросок
        CompactBar.svelte, CompactRequest.svelte  нижняя панель и запрос броска, общие с разделами
        compact-nav.svelte.ts     выбранная вкладка и «Назад» смартфона
        CompactHandouts.svelte    вкладка «Находки» и открытая находка
      login/
        LoginScreen.svelte экран входа: выбор профиля и пароль
      table/
        TableScreen.svelte        игровой стол: три колонки, карта или фото, бросок
        TableCharacterPane.svelte карточка персонажа, показатели и заметки
        TableWaitingView.svelte   экран ожидания и запуск сцены
        TablePhotoStrip.svelte    лента фото сцены и её локации
        TablePhotoTarget.svelte   вопрос, куда добавить фото: в сцену или в локацию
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
        dice.ts                   выбор значения d20, отметки 1 и 20
        note-draft.svelte.ts      автосохранение текстовых полей
        table-assets.svelte.ts    картинки из приватного Storage
        table.css                 общие стили стола
      characters/
        CharactersScreen.svelte каталог, поиск, досье и формы мастера
      materials/
        MaterialsScreen.svelte    вкладки «Локации», «Находки», «Мир» и «Правила»
        MaterialsLocations.svelte, MaterialsHandouts.svelte, MaterialsArticles.svelte, MaterialsRules.svelte  вкладки: список, просмотр, формы
        RulesText.svelte          правила с оглавлением
        RulesDialog.svelte        они же поверх стола, кнопка «?»
        leave-guard.svelte.ts     вопрос о несохранённых правках
      handouts/
        HandoutNotification.svelte уведомление о новой находке
        HandoutDialog.svelte      находка или список новых поверх раздела
        HandoutOwnerActions.svelte «Показать», «Передать» и «Забрать» у вещи персонажа
        HandoutContent.svelte     текст или картинка находки, общие с «Материалами»
      players/
        PlayersScreen.svelte      раздел «Игроки»: карточки, убранные из игры
        PlayersCard.svelte        карточка игрока
        PlayersForm.svelte        новый игрок и правка профиля
        PlayersCreated.svelte, PlayersRemoved.svelte  панели после добавления и убранного игрока
        player-form.ts            проверка имени, пароль, чтение SVG и тексты ошибок
      map-editor/
        MapEditor.svelte          редактор карт: окно поверх «Материалов»
        MapElementPanel.svelte    свойства выбранного элемента
        MapDrawing.svelte         рисунок карты в SVG, общий для редактора и картинки
        drawing.ts                элементы карты и их геометрия
        drawing-image.ts          картинка карты из рисунка
        editor-state.svelte.ts    элементы, выбор и отмена
        tools.ts                  кнопки элементов
      scene-editor/
        SceneEditorScreen.svelte экран редактора сцен
        SceneEditorNavigator.svelte вкладки, поиск, фильтр и список записей
        SceneEditorSceneForm.svelte  сцена: карта, NPC, фото, строка сцены, заметки
        SceneEditorNpcForm.svelte    настройки NPC: показатели, заметки, ссылка на досье
        SceneEditorHistoryView.svelte завершённая сцена в режиме чтения
        SceneEditorSummary.svelte    сводка, сохранение и действия
        SceneEditorTableBar.svelte   нижняя плашка: что сейчас на столе
        scene-photo-copy.svelte.ts   копирование фото в копию сцены по одному, с повтором
        editor-place.svelte.ts       что было открыто, пока мастер ушёл за локацией или в досье
        table-status.svelte.ts       состояние стола для шапки и нижней плашки
        format.ts                    склонения, даты и названия статусов
        types.ts                     общие типы раздела
        image-processing.ts          подготовка изображений под лимиты Storage
        validation.ts                проверка характеристик NPC
        scene-editor.css             общие стили раздела: панели, поля, блоки, плитки
.storybook/              настройки Storybook и обёртки историй с базовыми стилями (StoryFrame, широкая WideStoryFrame)
supabase/
  config.jsonc           настройки Supabase CLI
  migrations/            SQL-миграции по порядку, применяются `npx supabase db push --remote`; первая создаёт всю базу
  create-master.sql      профиль мастера в новом проекте, выполняется один раз
  functions/manage-players/  Edge Function: пользователи Auth и пароли игроков
  tests/                 SQL-проверки прав в откатываемых транзакциях
scripts/check-secrets.ts проверка собранного dist/ на секреты
scripts/backup.ts        копия рабочей базы и файлов вне репозитория
scripts/update.ts        новый релиз в копию сайта и список новых миграций
scripts/test-local.ts    тесты или сайт (`--site`) на временной локальной базе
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

**Тесты на PR.** [.github/workflows/e2e.yml](.github/workflows/e2e.yml) запускает `npm run test:local` на серверах GitHub для каждого PR, кроме тех, где меняются только документы. Вручную: Actions → E2E → Run workflow.

- Секреты репозитория и проект в Supabase не нужны: у каждого прогона своя временная база в Docker из миграций ветки. Поэтому проверяются и PR из форков, а прогоны не ждут друг друга.
- Отчёты и трассы Playwright не сохраняются: репозиторий публичный. Что упало, видно в логе запуска.
- Первый PR нового участника из форка GitHub может придержать, пока владелец репозитория не разрешит запуск на странице PR.

**Деплой.** Каждый пуш в `main` запускает [.github/workflows/deploy.yml](.github/workflows/deploy.yml): проверка Prettier → Stylelint → проверка типов → сборка → проверка `dist/` на секреты → GitHub Pages. Ключи `questroom-prod` для сборки лежат в переменных репозитория (Settings → Secrets and variables → Actions → Variables): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. Сайт собирается под путь `/questroom-table/` (`SITE_PATH` в [src/game/game.ts](src/game/game.ts)).

## Лицензия

Copyright (C) 2026 tachisis

Questroom Table — свободная программа под [GNU Affero General Public License](LICENSE) версии 3 или, по твоему выбору, любой более поздней (`AGPL-3.0-or-later`). Она распространяется без каких-либо гарантий, подробности — в тексте лицензии.

- Сайт можно использовать, менять и распространять, в том числе за деньги.
- Копии и изменённые версии остаются под той же лицензией, с указанием авторов.
- Если ты изменил код и открыл свой сайт другим, дай им исходный код своей версии. Для этого на сайте есть страница «О проекте» со ссылкой на код, адрес репозитория — `SOURCE_URL` в [src/game/game.ts](src/game/game.ts).
- Игроки, персонажи, карты и переписка лежат в базе, а не в репозитории: публиковать их не нужно.

Пять иконок профилей под эту лицензию не попадают: [THIRD-PARTY.md](THIRD-PARTY.md). Присылая изменения, ты соглашаешься распространять их по лицензии проекта.

## Документация

- [docs/guide-master.md](docs/guide-master.md) — как пользоваться сайтом мастеру
- [docs/guide-player.md](docs/guide-player.md) — как пользоваться сайтом игроку
- [docs/spec.md](docs/spec.md) — что строим, роли, этапы
- [docs/login.md](docs/login.md) — экран входа: состояния и ошибки
- [docs/layout.md](docs/layout.md) — общий лэйаут внутренних страниц: шапка с навигацией и нижняя плашка; страница «О проекте»
- [docs/game-table.md](docs/game-table.md) — игровой стол
- [docs/map.md](docs/map.md) — карта на столе: приближение, указатель, фишки, засада, данные и права
- [docs/map-editor.md](docs/map-editor.md) — редактор карт: элементы, управление, сохранение, данные и права
- [docs/rolls.md](docs/rolls.md) — броски: подписи, запрос от мастера, скрытый бросок, падение куба, данные и права
- [docs/phone.md](docs/phone.md) — телефон персонажа: переписка, телефонная книжка, уведомления, данные и права
- [docs/smartphone.md](docs/smartphone.md) — вид игрока для смартфона: переписка, показатели, бросок, «Персонажи» и «Материалы»
- [docs/players.md](docs/players.md) — раздел «Игроки»: как мастер добавляет и убирает игроков, данные и права
- [docs/view-as-player.md](docs/view-as-player.md) — просмотр «Глазами игрока»: что мастер видит, почему ничего не меняет, данные и права
- [docs/characters.md](docs/characters.md) — вкладка «Персонажи»: карточки, досье, формы, данные и права, план миграций
- [docs/materials.md](docs/materials.md) — вкладка «Материалы»: локации, доступ игроков, данные и права
- [docs/world-and-rules.md](docs/world-and-rules.md) — вкладки «Мир» и «Правила», правила поверх стола, данные и права
- [docs/finds.md](docs/finds.md) — находки и вещи персонажа: доступ, показ на столе, данные и права
- [docs/autosave.md](docs/autosave.md) — автосохранение форм: кнопка со статусом, когда и что сохраняется само
- [docs/design-system.md](docs/design-system.md) — дизайн-система
- [docs/architecture.md](docs/architecture.md) — слои фронтенда, репозитории, `AppError`
- [docs/security.md](docs/security.md) — RLS, гранты, Storage, Realtime, секреты: чек-лист по SQL
- [docs/updates.md](docs/updates.md) — что сделать с базой копии при переходе на новый релиз
- [docs/backup.md](docs/backup.md) — копия рабочей базы и файлов: как сделать, проверить и восстановить
- [docs/ideas.md](docs/ideas.md) — идеи на будущее: что одобрено, а что только предложено
- [docs/decisions.md](docs/decisions.md) — журнал решений
- [AGENTS.md](AGENTS.md) — правила для людей и ИИ-агентов: стиль кода, имена, форматирование
