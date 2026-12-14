<script>
  // Main action, one per screen. The caller passes the label and icon.
  let { loading = false, ok = false, type = 'button', children, ...rest } = $props()
</script>

<button class="btn" class:is-load={loading} class:is-ok={ok} {type} {...rest}>
  <span class="irid red" aria-hidden="true"></span>
  {@render children?.()}
</button>

<style>
  .btn {
    position: relative;
    width: 100%;
    height: 52px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-m);
    background: var(--btn);
    color: var(--text-strong);
    cursor: pointer;
    font: 600 15px/1 var(--font-mono);
    letter-spacing: .24em;
    text-transform: uppercase;
    animation: btn 2.6s ease-in-out infinite;
    transition: transform .2s, background .2s;
  }

  .btn :global(svg) {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform .25s;
  }

  .btn:hover {
    transform: translateY(-1px);
    background: var(--btn-hover);
  }

  .btn:hover :global(svg) {
    transform: translateX(4px);
  }

  .btn:hover::after {
    content: '';
    position: absolute;
    inset: -6px;
    border-radius: 14px;
    border: 1px solid color-mix(in srgb, var(--red) 53%, transparent);
    animation: ring 1.2s ease-out infinite;
  }

  .btn:focus-visible {
    outline: 2px solid var(--text-strong);
    outline-offset: 3px;
  }

  @keyframes btn {
    0%,
    100% {
      box-shadow:
        0 0 14px color-mix(in srgb, var(--red-glow) 50%, transparent),
        0 0 34px color-mix(in srgb, var(--red-deep) 30%, transparent);
    }
    50% {
      box-shadow:
        0 0 22px color-mix(in srgb, var(--red-glow) 70%, transparent),
        0 0 52px color-mix(in srgb, var(--red-deep) 50%, transparent);
    }
  }

  @keyframes ring {
    from {
      opacity: 1;
      inset: -2px;
    }
    to {
      opacity: 0;
      inset: -14px;
    }
  }

  .btn:disabled {
    cursor: not-allowed;
    transform: none;
    background: var(--surface-disabled);
    color: var(--text-faint);
    box-shadow: inset 0 0 0 1px var(--line);
    animation: none;
  }

  .btn:disabled::after {
    display: none;
  }

  .btn:disabled .irid {
    display: none;
  }

  .btn:disabled :global(svg) {
    transform: none;
  }

  .btn.is-load,
  .btn.is-load:disabled {
    cursor: progress;
    background: var(--btn-loading);
    color: var(--btn-loading-text);
    box-shadow: inset 0 0 0 1px var(--red-deep);
  }

  .btn.is-ok,
  .btn.is-ok:disabled {
    background: var(--success);
    color: var(--text-strong);
    box-shadow: 0 0 22px color-mix(in srgb, var(--cyan) 60%, transparent);
    cursor: default;
  }
</style>
