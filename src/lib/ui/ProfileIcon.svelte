<!--
@component
The icon of a participant in one color; the parent sets size and color. A missing or unknown key is shown as the fallback icon. `svg` is the own icon of a player and wins over the key.

**Use for:** showing whose profile it is.

**Not for:** interface icons (Icon).
-->

<script lang="ts">
  import Icon from './Icon.svelte'
  import { ownIconMask, PROFILE_ICONS } from './profile-icons.ts'

  // A missing or unknown key is shown as the fallback icon. svg is the player's own icon, it wins over the key.
  let { icon, svg = null }: { icon: string | null; svg?: string | null } = $props()
  const drawing = $derived(icon !== null && Object.hasOwn(PROFILE_ICONS, icon) ? PROFILE_ICONS[icon] : null)
</script>

{#if svg}
  <!-- The mask is on the inner element: a glow on the outer one would be cut by it -->
  <span class="profile-icon" data-icon="own" aria-hidden="true">
    <span class="profile-icon-own" style:mask-image={ownIconMask(svg)}></span>
  </span>
{:else if drawing}
  <svg
    class="profile-icon"
    class:is-line={drawing.isLine}
    viewBox={drawing.viewBox}
    fill-rule={drawing.fillRule}
    data-icon={icon}
    aria-hidden="true"
  >
    {#each drawing.paths as d (d)}<path {d}></path>{/each}
  </svg>
{:else}
  <Icon name="person" />
{/if}

<style>
  :where(.profile-icon) {
    flex: none;
    display: block;
    width: 34px;
    height: 34px;
    fill: currentColor;
  }

  .profile-icon.is-line {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .profile-icon-own {
    display: block;
    width: 100%;
    height: 100%;
    background: currentColor;
    mask-position: center;
    mask-repeat: no-repeat;
    mask-size: contain;
  }
</style>
