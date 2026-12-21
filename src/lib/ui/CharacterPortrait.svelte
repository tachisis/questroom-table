<script lang="ts">
  // Character photo 3:4; without a photo — a silhouette. Dead characters are grey with a red haze at the bottom.
  type Props = {
    url?: string | null
    alt?: string
    dead?: boolean
  }

  let { url, alt = '', dead = false }: Props = $props()
</script>

<div class="character-portrait" class:is-dead={dead}>
  {#if url}<img src={url} {alt} />
  {:else}<svg viewBox="0 0 120 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <circle cx="60" cy="42" r="24" /><path d="M10 120 Q12 74 60 74 Q108 74 110 120Z" />
    </svg>{/if}
</div>

<style>
  .character-portrait {
    position: relative;
    width: 100%;
    aspect-ratio: 3 / 4;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    overflow: hidden;
    border-radius: var(--radius-s);
    background: radial-gradient(ellipse at 50% 35%, var(--surface-tile), var(--bg));

    img,
    svg {
      width: 100%;
      height: 100%;
      min-height: 0;
      object-fit: cover;
      object-position: 50% 20%;
    }

    svg {
      fill: color-mix(in srgb, var(--text-faint) 70%, transparent);
      filter: drop-shadow(0 8px 12px var(--shadow-depth));
    }
  }

  .character-portrait.is-dead {
    img,
    svg {
      filter: grayscale(1) contrast(1.05) brightness(0.8);
    }

    &::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, transparent 55%, color-mix(in srgb, var(--red-deep) 45%, transparent));
      pointer-events: none;
    }
  }
</style>
