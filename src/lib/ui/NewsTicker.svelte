<!--
@component
Running «urgent news» of the game world, with the clock and a link to «О проекте».

**Use for:** the bottom bar, placed by the layouts.

**Not for:** real messages to the user (CornerNotification, NoticeBox).
-->

<script lang="ts">
  import { GAME } from '../../game/game.ts'
  import Icon from './Icon.svelte'

  // The page «О проекте» has no link to itself
  let { aboutLink = true }: { aboutLink?: boolean } = $props()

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
      {#each [...GAME.news, ...GAME.news] as text, i}
        <div class="ticker-item" aria-hidden={i >= GAME.news.length || undefined}><span>///</span>{text}</div>
      {/each}
    </div>
  </div>
  {#if aboutLink}
    <a class="ticker-about" href="#/about" target="_blank" aria-label="О проекте" data-testid="ticker-about">
      <Icon name="info" /><span>О проекте</span>
    </a>
  {/if}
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

  .ticker-about {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 44px;
    padding: 0 18px;
    border-left: 1px solid var(--line);
    color: var(--text-muted);
    font: 500 11px/1 var(--font-mono);
    letter-spacing: 0.1em;
    text-decoration: none;
    text-transform: uppercase;

    &:focus-visible {
      outline: 2px solid var(--cyan);
      outline-offset: -4px;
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

      .ticker-about {
        padding: 0;

        span {
          display: none;
        }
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
    .ticker-about:hover {
      color: var(--text-strong);
    }

    .news-ticker:hover {
      .ticker-track {
        animation-play-state: paused;
      }
    }
  }
</style>
