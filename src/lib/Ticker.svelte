<script>
  const NEWS = [
    'В лесополосе под Подольском найдено тело мужчины со следами насильственной смерти. Жители утверждают, что за неделю до этого на соснах появились камеры.',
    'В Химках пропал девятнадцатилетний студент. Последнее сообщение матери: «Мне пришло приглашение. Не жди». Заявление в полиции принять отказались.',
    'В Люберцах появилась новая банда под руководством некоего Скрэтча. В УВД существование банды отрицают.',
    'В подъезде на Юго-Западе нашли тело двадцатилетней девушки: передозировка дешёвой синтетикой. Это уже шестой случай в районе с начала осени.',
    'В Битцевском лесу обнаружены останки двух человек. К приезду следственной группы камеры с места происшествия уже были демонтированы.',
    'У стен «Золотого Ключика» накрыли подпольное живое казино. По словам свидетелей, проигравших уводили через служебный выход. Обратно никто не вернулся.',
    'Победитель прошлогоднего квеста так и не вышел на связь с родными. Организаторы заверяют: «Он счастлив».',
  ]

  // Place from the device time zone, no geolocation prompt. Unknown zone → "GMT+1".
  const CITY = {
    'Europe/Rome': 'Рим', 'Europe/Moscow': 'Москва', 'Europe/Kaliningrad': 'Калининград', 'Europe/Samara': 'Самара',
    'Asia/Yekaterinburg': 'Екатеринбург', 'Asia/Novosibirsk': 'Новосибирск', 'Asia/Vladivostok': 'Владивосток',
    'Europe/Berlin': 'Берлин', 'Europe/Paris': 'Париж', 'Europe/London': 'Лондон', 'Europe/Madrid': 'Мадрид',
    'Europe/Kiev': 'Киев', 'Europe/Kyiv': 'Киев', 'Europe/Minsk': 'Минск', 'Asia/Tbilisi': 'Тбилиси',
    'Asia/Yerevan': 'Ереван', 'Asia/Almaty': 'Алматы', 'Europe/Istanbul': 'Стамбул', 'Asia/Dubai': 'Дубай',
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone

  function clock() {
    const now = new Date()
    const time = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    const place =
      CITY[tz] ??
      new Intl.DateTimeFormat('en-US', { timeZoneName: 'shortOffset' }).formatToParts(now).find((p) => p.type === 'timeZoneName')?.value ??
      ''
    return `${time} ${place}`.trim().toUpperCase()
  }

  let time = $state(clock())

  // Tick on each minute boundary
  $effect(() => {
    let t
    const next = () => (t = setTimeout(() => ((time = clock()), next()), 60000 - (Date.now() % 60000)))
    next()
    return () => clearTimeout(t)
  })
</script>

<div class="ticker" role="marquee" aria-label="Срочные новости">
  <div class="tk-label"><b></b>Срочные новости</div>
  <div class="tk-view">
    <!-- the list is doubled so the marquee loops seamlessly at -50% -->
    <div class="tk-track">
      {#each [...NEWS, ...NEWS] as text, i}
        <div class="tk-item" aria-hidden={i >= NEWS.length || undefined}><span>///</span>{text}</div>
      {/each}
    </div>
  </div>
  <div class="tk-clock">{time}</div>
</div>
