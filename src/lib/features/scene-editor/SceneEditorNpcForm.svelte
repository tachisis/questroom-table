<script lang="ts">
  import { GAME } from '../../../game/game.ts'
  import { STAT_KEYS, type StatKey } from '../../repositories/game-table.ts'
  import BlockTitle from '../../ui/BlockTitle.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import ImageUpload from '../../ui/ImageUpload.svelte'
  import Icon from '../../ui/Icon.svelte'
  import StatDots from '../../ui/StatDots.svelte'
  import SavedMark from '../../ui/SavedMark.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import type { NpcStats } from './types.ts'

  interface Props {
    title: string
    alias: string
    occupation: string
    masterNotes: string
    notesSaved: boolean
    stats: NpcStats
    isPersisted: boolean
    usageLine: string
    titleError: boolean
    portraitPreviewUrl: string | null
    portraitExists: boolean
    imageFile: File | null
    imageBusy: boolean
    imageError: string
    onFieldInput: () => void
    onFieldBlur: (event: FocusEvent) => void
    onStatChange: () => void
    onPortraitSelect: (file: File) => void
    onRemovePortrait: () => void
  }
  let {
    title = $bindable(''),
    alias = $bindable(''),
    occupation = $bindable(''),
    masterNotes = $bindable(''),
    notesSaved,
    stats = $bindable<NpcStats>(),
    isPersisted,
    usageLine,
    titleError,
    portraitPreviewUrl,
    portraitExists,
    imageFile = $bindable<File | null>(null),
    imageBusy,
    imageError,
    onFieldInput,
    onFieldBlur,
    onStatChange,
    onPortraitSelect,
    onRemovePortrait,
  }: Props = $props()

  function setStat(key: StatKey, value: number) {
    if (stats[key] === value) return
    stats = { ...stats, [key]: value }
    onStatChange()
  }
</script>

<div class="scene-editor-block scene-editor-npc-form-top">
  <div class="scene-editor-npc-form-portrait">
    <ImageUpload
      label="Портрет NPC"
      helperText={isPersisted ? 'до 50 КБ · 64 × 84' : 'после сохранения NPC'}
      testId="scene-editor-npc-portrait-upload"
      imageSrc={portraitPreviewUrl}
      hasImage={portraitExists}
      imageAlt={title || alias ? `Портрет: ${title.trim() || alias.trim()}` : 'Портрет NPC'}
      aspectRatio="64 / 84"
      width="148px"
      bind:file={imageFile}
      disabled={!isPersisted || imageBusy}
      isLoading={imageBusy}
      errorMessage={imageError}
      onFileSelect={onPortraitSelect}
      onRemove={onRemovePortrait}
    />
  </div>
  <div class="scene-editor-npc-form-fields">
    <label class="scene-editor-field">
      <FieldLabel><span>ФИО</span><span>{usageLine}</span></FieldLabel>
      <TextInput
        variant="title"
        error={titleError}
        data-testid="scene-editor-title-input"
        bind:value={title}
        placeholder="ФИО NPC"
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
        oninput={onFieldInput}
        onblur={onFieldBlur}
      />
    </label>
    <label class="scene-editor-field">
      <FieldLabel><span>Род занятий</span></FieldLabel>
      <TextInput
        data-testid="scene-editor-occupation-input"
        bind:value={occupation}
        placeholder="Например, смотритель"
        oninput={onFieldInput}
        onblur={onFieldBlur}
      />
    </label>
    <div class="scene-editor-field">
      <FieldLabel as="p"><span>Начальные показатели</span><span>1–10 · по умолчанию 10</span></FieldLabel>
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
    </div>
  </div>
</div>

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

  .scene-editor-npc-form-fields {
    min-width: 0;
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
