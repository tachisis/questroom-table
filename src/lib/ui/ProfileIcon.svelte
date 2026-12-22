<script lang="ts">
  // The icon of a participant, in one color. The parent sets the size and the color.
  import Icon from './Icon.svelte'
  import { PROFILE_ICONS } from './profile-icons.ts'

  // A missing or unknown key is shown as the fallback icon
  let { icon }: { icon: string | null } = $props()
  const drawing = $derived(icon !== null && Object.hasOwn(PROFILE_ICONS, icon) ? PROFILE_ICONS[icon] : null)
</script>

{#if drawing}
  <svg class="profile-icon" viewBox={drawing.viewBox} fill-rule={drawing.fillRule} data-icon={icon} aria-hidden="true">
    {#each drawing.paths as d (d)}<path {d}></path>{/each}
  </svg>
{:else}
  <Icon name="person" />
{/if}

<style>
  :where(.profile-icon) {
    flex: none;
    width: 34px;
    height: 34px;
    fill: currentColor;
  }
</style>
