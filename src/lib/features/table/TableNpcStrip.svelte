<!--
@component
Portraits of the NPCs on the table. Until the master opens an NPC, players see «Неизвестный»; the master sees the name and opens or hides it with the eye.

**Use for:** the table only.

**Not for:** lists of characters elsewhere (CharacterCard, PillList).
-->

<script lang="ts">
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import HorizontalScroller from '../../ui/HorizontalScroller.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import Icon from '../../ui/Icon.svelte'
  import type { SceneNpc } from '../../repositories/game-table.ts'
  import type { TableAssetUrls } from './table-assets.svelte.ts'

  interface Props {
    npcs: SceneNpc[]
    isMaster: boolean
    offline?: boolean
    /** The scene is not for everyone, but the eye opens the NPC to everyone */
    isLimited?: boolean
    assets: Pick<TableAssetUrls, 'url'>
    onleaveambush: (npcId: string) => void
    onreveal: (npcId: string, revealed: boolean) => void
  }

  let { npcs, isMaster, offline = false, isLimited = false, assets, onleaveambush, onreveal }: Props = $props()
</script>

<div class="npc-strip" data-testid="npc-strip">
  <FieldLabel as="p"><span>NPC в сцене · <b>{npcs.length}</b></span></FieldLabel>
  <HorizontalScroller>
    <ul class="npc-strip-list">
      {#each npcs as npc (npc.id)}
        {@const url = assets.url('portraits', npc.portrait_path)}
        {@const name = npc.name || 'Неизвестный'}
        <li
          class="npc-strip-item"
          class:is-unknown={!npc.revealed}
          class:is-ambush={npc.ambush}
          title={npc.ambush ? `${name} · в засаде, игроки не видят` : name}
          data-testid="npc-strip-item"
          data-npc-id={npc.id}
          data-revealed={npc.revealed}
          data-ambush={npc.ambush ?? false}
        >
          {#if url}<img src={url} alt="" />{:else}<Icon name="person" />{/if}
          <span class="npc-strip-name" data-testid="npc-strip-name">{name}</span>
          {#if isMaster && npc.ambush}
            <span class="npc-strip-mask">
              <IconButton
                icon="mask"
                disabled={offline}
                label="Вывести из засады"
                tone="primary"
                data-testid="npc-strip-leave-ambush"
                onclick={() => onleaveambush(npc.id)}
              />
            </span>
          {/if}
          {#if isMaster}
            <button
              type="button"
              class="npc-strip-eye"
              disabled={offline}
              aria-pressed={npc.revealed}
              aria-label="Игроки знают: {name}"
              title={npc.revealed
                ? 'Игроки видят имя и досье. Скрыть'
                : `Этот NPC ещё не появлялся в игре, поэтому игроки видят «Неизвестный». Открыть имя и досье${isLimited ? ' всем игрокам, и тем, кто не играет в этой сцене' : ''}`}
              data-testid="npc-strip-reveal"
              onclick={() => onreveal(npc.id, !npc.revealed)}
            >
              <Icon name={npc.revealed ? 'eye' : 'eye-off'} />
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  </HorizontalScroller>
</div>

<style>
  .npc-strip {
    min-width: 0;
    max-width: 45%;
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .npc-strip-list {
    height: 106px;
    display: flex;
    gap: 8px;
    margin: 0;
    padding: 0 0 6px;
    list-style: none;
  }

  .npc-strip-item {
    position: relative;
    width: 84px;
    height: 100px;
    flex: none;
    display: grid;
    overflow: hidden;
    place-items: center;
    background: var(--surface-disabled);
    color: var(--text-muted);

    img {
      width: 100%;
      height: 100%;
      display: block;
      filter: saturate(0.8);
      object-fit: cover;
      object-position: 50% 15%;
    }

    > :global(.icon) {
      width: 32px;
      height: 32px;
      margin-bottom: 16px;
    }
  }

  /* Above the portrait, which would cover an outline */
  .npc-strip-item::after {
    position: absolute;
    inset: 0;
    border: 1px solid color-mix(in srgb, var(--cyan) 30%, transparent);
    content: '';
    pointer-events: none;
  }

  .npc-strip-item.is-unknown::after {
    border-color: var(--text-muted);
    border-style: dashed;
  }

  .npc-strip-item.is-unknown {
    .npc-strip-name {
      color: var(--text-2);
    }
  }

  .npc-strip-item.is-ambush {
    img,
    > :global(.icon) {
      opacity: 0.45;
    }
  }

  .npc-strip-mask {
    position: absolute;
    top: 0;
    left: 0;
  }

  .npc-strip-name {
    position: absolute;
    right: 0;
    bottom: 0;
    left: 0;
    display: -webkit-box;
    overflow: hidden;
    padding: 0 6px 6px;
    background: linear-gradient(transparent, var(--bg) 70%);
    box-decoration-break: clone;
    color: var(--text);
    font: 500 11px/1.2 var(--font-text);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow-wrap: anywhere;
    text-align: center;
  }

  .npc-strip-eye {
    position: absolute;
    top: 0;
    right: 0;
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    color: var(--cyan-text);
    cursor: pointer;
  }

  .npc-strip-eye::after {
    position: absolute;
    inset: 0 -6px -12px -12px;
    content: '';
  }

  .npc-strip-eye[aria-pressed='false'] {
    color: var(--text-muted);
  }

  .npc-strip-eye:focus-visible {
    outline: 2px solid var(--cyan);
    outline-offset: -2px;
  }

  @media (hover: hover) {
    .npc-strip-eye:hover {
      color: var(--text-strong);
    }
  }
</style>
