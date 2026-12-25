<script lang="ts">
  // Settings of an NPC that only the master needs. The portrait, the name and the rest of the dossier are edited in
  // «Персонажи»; only a new NPC gets its name here, so that a scene in preparation does not wait for the dossier.
  import { GAME } from '../../../game/game.ts'
  import { STAT_KEYS, type StatKey } from '../../repositories/game-table.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import CharacterPortrait from '../../ui/CharacterPortrait.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import Icon from '../../ui/Icon.svelte'
  import StatDots from '../../ui/StatDots.svelte'
  import SavedMark from '../../ui/SavedMark.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import { characterDisplayName } from '../characters/display-name.ts'
  import type { SceneEditorNpc } from '../../repositories/scene-editor.ts'
  import type { NpcStats } from './types.ts'

  interface Props {
    // null until the first save
    npc: SceneEditorNpc | null
    portraitUrl: string | null
    // Of a new NPC
    title: string
    alias: string
    masterNotes: string
    notesSaved: boolean
    stats: NpcStats
    usageLine: string
    // The first save turns the name into a card: what is typed during it would be lost
    isCreating: boolean
    titleError: boolean
    onFieldInput: () => void
    onFieldBlur: (event: FocusEvent) => void
    onStatChange: () => void
    onOpenDossier: () => void
  }
  let {
    npc,
    portraitUrl,
    title = $bindable(''),
    alias = $bindable(''),
    masterNotes = $bindable(''),
    notesSaved,
    stats = $bindable<NpcStats>(),
    usageLine,
    isCreating,
    titleError,
    onFieldInput,
    onFieldBlur,
    onStatChange,
    onOpenDossier,
  }: Props = $props()

  function setStat(key: StatKey, value: number) {
    if (stats[key] === value) return
    stats = { ...stats, [key]: value }
    onStatChange()
  }
</script>

{#if npc}
  <div class="scene-editor-block scene-editor-npc-form-top" data-testid="scene-editor-npc-card" data-npc-id={npc.id}>
    <CharacterPortrait url={portraitUrl} />
    <div class="scene-editor-npc-form-about">
      <FieldLabel as="p" wrap><span>{usageLine}</span></FieldLabel>
      <h2 class="scene-editor-entity-name scene-editor-npc-form-name" data-testid="scene-editor-npc-name">
        {characterDisplayName(npc)}
      </h2>
      {#if npc.name && npc.alias}<p data-testid="scene-editor-npc-alias">{npc.alias}</p>{/if}
      {#if npc.occupation}<p data-testid="scene-editor-npc-occupation">{npc.occupation}</p>{/if}
      <SecondaryButton data-testid="scene-editor-open-dossier" data-no-blur-save="true" onclick={onOpenDossier}>
        <Icon name="person" />Открыть досье
      </SecondaryButton>
      <StatusMessage>Портрет, имя и занятие меняются в досье.</StatusMessage>
    </div>
  </div>
{:else}
  <div class="scene-editor-block scene-editor-npc-form-fields">
    <label class="scene-editor-field">
      <FieldLabel><span>ФИО</span><span>{usageLine}</span></FieldLabel>
      <TextInput
        variant="title"
        error={titleError}
        data-testid="scene-editor-title-input"
        bind:value={title}
        placeholder="ФИО NPC"
        readonly={isCreating}
        oninput={onFieldInput}
        onblur={onFieldBlur}
      />
    </label>
    <label class="scene-editor-field">
      <FieldLabel><span>Кличка</span><span>нужно ФИО или кличка</span></FieldLabel>
      <TextInput
        error={titleError}
        data-testid="scene-editor-alias-input"
        bind:value={alias}
        placeholder="Если ФИО неизвестно"
        readonly={isCreating}
        oninput={onFieldInput}
        onblur={onFieldBlur}
      />
    </label>
    <StatusMessage icon="info">Портрет, занятие и остальное добавишь в досье, когда сохранишь NPC.</StatusMessage>
  </div>
{/if}

<section class="scene-editor-block" aria-labelledby="scene-editor-npc-stats-title">
  <div class="scene-editor-block-heading">
    <BlockTitle as="h3" id="scene-editor-npc-stats-title">Начальные показатели</BlockTitle>
    <FieldLabel><span>1–10 · по умолчанию 10</span></FieldLabel>
  </div>
  <div class="scene-editor-npc-form-stats" role="list">
    {#each STAT_KEYS as stat (stat)}
      <div class="scene-editor-npc-form-stat" role="listitem">
        <span>{GAME.statLabels[stat]}</span>
        <StatDots
          value={stats[stat]}
          label={GAME.statLabels[stat]}
          data-testid="scene-editor-stat-{stat}"
          onselect={(dot) => setStat(stat, dot)}
        />
        <output>{stats[stat]}<i>&nbsp;/ 10</i></output>
      </div>
    {/each}
  </div>
</section>

<section class="scene-editor-block" aria-labelledby="scene-editor-npc-notes-title">
  <div class="scene-editor-block-heading">
    <BlockTitle as="h3" id="scene-editor-npc-notes-title">Заметки мастера</BlockTitle>
    <FieldLabel>
      <SavedMark visible={notesSaved} />
      <span class="scene-editor-private"><Icon name="lock" />видишь только ты</span>
    </FieldLabel>
  </div>
  <label class="scene-editor-visually-hidden" for="scene-editor-npc-notes">Заметки мастера об NPC</label>
  <TextArea
    size="tall"
    id="scene-editor-npc-notes"
    data-testid="scene-editor-notes-input"
    bind:value={masterNotes}
    rows={5}
    placeholder="Мотивы, что знает, когда появится"
    oninput={onFieldInput}
    onblur={onFieldBlur}
  />
</section>

<style>
  .scene-editor-npc-form-top {
    flex: none;
    display: grid;
    grid-template-columns: 148px minmax(0, 1fr);
    align-items: start;
    gap: 16px;
  }

  .scene-editor-npc-form-about {
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;

    /* Margins, not gap: the texts stuck together in the master's browser */
    > :global(:not(:first-child)) {
      margin-top: 10px;
    }

    p {
      margin: 0;
      color: var(--text-2);
      font: 400 13px/1.45 var(--font-text);
    }
  }

  .scene-editor-npc-form-name {
    overflow-wrap: anywhere;
  }

  .scene-editor-npc-form-fields {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .scene-editor-npc-form-stats {
    display: flex;
    flex-direction: column;
    border-top: 1px solid var(--line);
  }

  .scene-editor-npc-form-stat {
    min-height: 40px;
    display: grid;
    grid-template-columns: 96px minmax(0, 220px) 56px;
    align-items: center;
    gap: 16px;
    padding: 4px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent);

    > span {
      color: var(--text-2);
      font: 400 13px/1.2 var(--font-text);
    }

    output {
      justify-self: end;
      color: var(--text);
      font: 400 13px/1 var(--font-mono);

      i {
        color: var(--text-muted);
        font-style: normal;
      }
    }
  }
</style>
