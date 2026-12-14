<script>
  // Dialog panel over the scene. `as` picks the element: form on the login screen, section elsewhere.
  // Inside it, .title and .sub are the panel heading and description.
  let { as = 'section', err = false, class: cls = '', children, ...rest } = $props()
</script>

<svelte:element this={as} class="panel {cls}" class:is-err={err} {...rest}>
  <span class="irid" class:red={err} aria-hidden="true"></span>
  {@render children?.()}
</svelte:element>

<style>
  .panel {
    position: relative;
    width: 468px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 18px;
    margin: 0;
    padding: 26px 28px 24px;
    border: 0;
    border-radius: var(--radius-l);
    background: var(--surface-panel);
    -webkit-backdrop-filter: blur(6px) saturate(1.1);
    backdrop-filter: blur(6px) saturate(1.1);
    animation: breath 4s ease-in-out infinite;
  }

  .panel > .irid {
    animation: none;
  }

  @keyframes breath {
    0%,
    100% {
      box-shadow: 0 0 22px color-mix(in srgb, var(--cyan) 18%, transparent), 0 30px 80px #000000b3;
    }
    50% {
      box-shadow: 0 0 36px color-mix(in srgb, var(--cyan) 35%, transparent), 0 30px 80px #000000b3;
    }
  }

  .panel.is-err {
    animation: breathR 4s ease-in-out infinite;
  }

  @keyframes breathR {
    0%,
    100% {
      box-shadow: 0 0 22px color-mix(in srgb, var(--red) 18%, transparent), 0 30px 80px #000000b3;
    }
    50% {
      box-shadow: 0 0 36px color-mix(in srgb, var(--red) 35%, transparent), 0 30px 80px #000000b3;
    }
  }

  .panel :global(.title) {
    margin: 0;
    font: 500 22px/1.2 var(--font-display);
    letter-spacing: .14em;
    text-transform: uppercase;
    color: var(--text-title);
    text-align: center;
  }

  .panel :global(.title.alert) {
    color: var(--cyan-text);
  }

  .panel :global(.sub) {
    margin: 0;
    max-width: 380px;
    font: 400 14px/1.45 var(--font-text);
    color: var(--text-2);
  }
</style>
