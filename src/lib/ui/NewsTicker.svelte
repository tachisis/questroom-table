<script lang="ts">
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
  const CITY_BY_TIME_ZONE: Record<string, string> = {
    'Europe/Rome': 'Рим',
    'Europe/Moscow': 'Москва',
    'Europe/Kaliningrad': 'Калининград',
    'Europe/Samara': 'Самара',
    'Asia/Yekaterinburg': 'Екатеринбург',
    'Asia/Novosibirsk': 'Новосибирск',
    'Asia/Vladivostok': 'Владивосток',
    'Europe/Berlin': 'Берлин',
    'Europe/Paris': 'Париж',
    'Europe/London': 'Лондон',
    'Europe/Madrid': 'Мадрид',
    'Europe/Kiev': 'Киев',
    'Europe/Kyiv': 'Киев',
    'Europe/Minsk': 'Минск',
    'Asia/Tbilisi': 'Тбилиси',
    'Asia/Yerevan': 'Ереван',
    'Asia/Almaty': 'Алматы',
    'Europe/Istanbul': 'Стамбул',
    'Asia/Dubai': 'Дубай',
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone

  function formatClock() {
    const now = new Date()
    const time = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    const place =
      CITY_BY_TIME_ZONE[tz] ??
      new Intl.DateTimeFormat('en-US', { timeZoneName: 'shortOffset' })
        .formatToParts(now)
        .find((p) => p.type === 'timeZoneName')?.value ??
      ''
    return `${time} ${place}`.trim().toUpperCase()
  }

  let time = $state(formatClock())

  // Tick on each minute boundary
  $effect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const scheduleNextTick = () =>
      (t = setTimeout(() => ((time = formatClock()), scheduleNextTick()), 60000 - (Date.now() % 60000)))
    scheduleNextTick()
    return () => {
      if (t !== undefined) clearTimeout(t)
    }
  })
</script>

<div class="news-ticker" role="marquee" aria-label="Срочные новости">
  <div class="ticker-label"><b></b>Срочные новости</div>
  <div class="ticker-viewport">
    <!-- the list is doubled so the marquee loops seamlessly at -50% -->
    <div class="ticker-track">
      {#each [...NEWS, ...NEWS] as text, i}
        <div class="ticker-item" aria-hidden={i >= NEWS.length || undefined}><span>///</span>{text}</div>
      {/each}
    </div>
  </div>
  <div class="ticker-clock">{time}</div>
</div>

<style>
  .news-ticker {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 4;
    display: flex;
    align-items: stretch;
    height: 52px;
    background: color-mix(in srgb, var(--bg) 90%, transparent);
    border-top: 1px solid var(--red-deep);
  }

  .ticker-label {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 18px;
    background: var(--red-deep);
    color: var(--text-strong);
    font: 600 13px/1 var(--font-mono);
    letter-spacing: 0.16em;
    text-transform: uppercase;

    b {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--text-strong);
      animation: blink 1s steps(1) infinite;
    }
  }

  @keyframes blink {
    50% {
      opacity: 0;
    }
  }

  .ticker-viewport {
    flex: 1;
    overflow: hidden;
    display: flex;
    align-items: center;
  }

  .ticker-track {
    display: flex;
    width: max-content;
    animation: marquee 90s linear infinite;
  }

  @keyframes marquee {
    to {
      transform: translateX(-50%);
    }
  }

  .ticker-item {
    display: flex;
    align-items: center;
    gap: 28px;
    padding: 0 28px;
    white-space: nowrap;
    font: 400 15px/1 var(--font-mono);
    color: var(--text);

    span {
      color: var(--red-mid);
      font-weight: 500;
    }
  }

  .ticker-clock {
    flex: none;
    display: flex;
    align-items: center;
    padding: 0 18px;
    border-left: 1px solid var(--line);
    font: 500 13px/1 var(--font-mono);
    letter-spacing: 0.1em;
    color: var(--text-2);
  }

  @media (width <= 560px) {
    :global(.app.is-window-too-small) {
      .ticker-clock {
        display: none;
      }

      .ticker-label {
        padding: 0 12px;
        font-size: 11px;
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ticker-track {
      animation: none !important;
    }
  }

  @media (hover: hover) {
    .news-ticker:hover {
      .ticker-track {
        animation-play-state: paused;
      }
    }
  }
</style>
