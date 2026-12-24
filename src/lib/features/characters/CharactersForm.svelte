<script lang="ts">
  // The dossier while the master edits it (docs/characters.md, docs/autosave.md)
  import { untrack } from 'svelte'
  import type { CharacterSecret, Dossier } from '../../repositories/characters.ts'
  import { profiles } from '../../stores/profiles.svelte.ts'
  import CheckboxField from '../../ui/CheckboxField.svelte'
  import ConfirmButton from '../../ui/ConfirmButton.svelte'
  import FieldLabel from '../../ui/FieldLabel.svelte'
  import ImageUpload from '../../ui/ImageUpload.svelte'
  import SecondaryButton from '../../ui/SecondaryButton.svelte'
  import SelectField from '../../ui/SelectField.svelte'
  import StatusMessage from '../../ui/StatusMessage.svelte'
  import TextArea from '../../ui/TextArea.svelte'
  import TextInput from '../../ui/TextInput.svelte'
  import type { LeaveGuard } from '../materials/leave-guard.svelte.ts'
  import MaterialsSaveActions from '../materials/MaterialsSaveActions.svelte'
  import { characterDisplayName } from './display-name.ts'
  import { DossierDraft } from './dossier-draft.svelte.ts'

  interface Props {
    // What the form starts with; undefined for a new NPC
    initial: Dossier | undefined
    initialSecrets: CharacterSecret[]
    // The dossier as the server has it now; undefined until the first save
    dossier: Dossier | undefined
    catalog: Dossier[]
    portraits: Record<string, string>
    statuses: Record<Dossier['status'], string>
    archivedReaders: (secret: CharacterSecret) => string
    guard: LeaveGuard
    oncreated: (id: string) => void
    onsaved: (hasLeftover: boolean) => Promise<void>
    // Resolves when it is deleted or refused
    ondelete: () => Promise<void>
    onclose: () => void
  }
  let {
    initial,
    initialSecrets,
    dossier,
    catalog,
    portraits,
    statuses,
    archivedReaders,
    guard,
    oncreated,
    onsaved,
    ondelete,
    onclose,
  }: Props = $props()

  const draft = untrack(
    () =>
      new DossierDraft(initial, initialSecrets, {
        // The phone book shows a name and an occupation also of an NPC that is not opened
        isSeenByPlayers: (field) => ['name', 'alias', 'occupation'].includes(field) || !!dossier?.revealed,
        oncreated: (id) => oncreated(id),
        onsaved: (hasLeftover) => onsaved(hasLeftover),
      }),
  )
  const { form } = draft
  const isPlayer = untrack(() => initial?.kind === 'player')
  let isDeleting = $state(false)
  let relationQuery = $state('')
  const candidates = $derived(
    catalog.filter(
      ({ id, name, alias }) =>
        id !== draft.id && `${name} ${alias}`.toLowerCase().includes(relationQuery.trim().toLowerCase()),
    ),
  )
  const without = (ids: string[], id: string) => ids.filter((other) => other !== id)

  $effect(() =>
    guard.watch({
      isBusy: () => form.saving || draft.isPreparingPhoto || isDeleting,
      isDirty: () => form.isDirty,
      errors: () => [form.error, draft.photoError],
      save: form.save,
      discard: draft.discard,
      canSaveOnLeave: () => form.canSaveOnLeave,
      hasRefusedTexts: () => !!form.error,
    }),
  )

  async function deleteCharacter() {
    if (isDeleting) return
    isDeleting = true
    await form.stop()
    await ondelete()
    isDeleting = false
    form.resume()
  }
</script>

<div class="character-form" data-testid="character-form" data-character-id={draft.id} {@attach form.attach}>
  <div class="character-scroll">
    <form onsubmit={(event) => event.preventDefault()}>
      <fieldset disabled={isDeleting}>
        <div class="character-form-intro">
          <div class="character-form-column">
            <label class="character-field" data-field="name alias">
              <FieldLabel>ФИО</FieldLabel>
              <TextInput variant="title" data-testid="character-name" bind:value={form.draft.name} />
            </label>
            <label class="character-field" data-field="name alias">
              <FieldLabel>Кличка</FieldLabel>
              <TextInput data-testid="character-alias" bind:value={form.draft.alias} />
            </label>
            <label class="character-field" data-field="role_description">
              <FieldLabel>Описание роли в игре</FieldLabel>
              <TextInput placeholder="Например, сосед главного героя" bind:value={form.draft.role_description} />
            </label>
          </div>
          <ImageUpload
            label="Фото"
            testId="character-portrait-upload"
            aspectRatio="3 / 4"
            width="140px"
            errorMessage={draft.photoError}
            bind:file={draft.photo}
            imageSrc={typeof form.draft.portrait === 'string' ? portraits[form.draft.portrait] : null}
            hasImage={!!form.draft.portrait || !!draft.photo}
            onFileSelect={(file) => void draft.choosePhoto(file)}
            onRemove={draft.removePhoto}
          />
        </div>
        <div class="character-form-pair">
          <label class="character-field" data-field="age">
            <FieldLabel>Возраст</FieldLabel>
            <TextInput placeholder="Число или «неизвестен»" data-testid="character-age" bind:value={form.draft.age} />
          </label>
          <label class="character-field" data-field="occupation">
            <FieldLabel>Занятие</FieldLabel>
            <TextInput bind:value={form.draft.occupation} />
          </label>
          <div class="character-field">
            <FieldLabel>Тип</FieldLabel>
            <span class="character-static">{isPlayer ? 'Игрок' : 'NPC'}</span>
          </div>
          <label class="character-field">
            <FieldLabel>Статус</FieldLabel>
            <SelectField data-testid="character-status" bind:value={form.draft.status}>
              {#each Object.entries(statuses) as [key, value] (key)}<option value={key}>{value}</option>{/each}
            </SelectField>
          </label>
        </div>
        <details class="character-relations-editor">
          <summary data-testid="character-relations">
            <FieldLabel>Связи</FieldLabel>
            <span class="character-count">{form.draft.relations.length}</span>
          </summary>
          <TextInput placeholder="Найти персонажа" aria-label="Поиск связи" bind:value={relationQuery} />
          <div class="character-check-list">
            {#each candidates as candidate (candidate.id)}
              <CheckboxField
                data-relation-id={candidate.id}
                checked={form.draft.relations.includes(candidate.id)}
                onchange={(on) => {
                  const others = without(form.draft.relations, candidate.id)
                  form.draft.relations = on ? [...others, candidate.id] : others
                }}
              >
                {characterDisplayName(candidate)}
              </CheckboxField>
            {/each}
          </div>
        </details>
        <label class="character-field" data-field="biography">
          <FieldLabel>Биография</FieldLabel>
          <TextArea rows={5} data-testid="character-biography" bind:value={form.draft.biography} />
        </label>
        <div class="character-field" data-field="secrets">
          <FieldLabel>Тайна</FieldLabel>
          {#each form.draft.secrets as entry, index (entry.key)}
            {@const removeSecret = () => form.draft.secrets.splice(index, 1)}
            <div class="character-secret is-editing">
              <TextArea rows={3} aria-label="Тайна" data-testid="character-secret-body" bind:value={entry.body} />
              <div class="character-secret-access">
                <SelectField aria-label="Кто видит" data-testid="character-visibility" bind:value={entry.visibility}>
                  <option value="master">Только мастер</option>
                  <option value="selected">Выбранные игроки</option>
                  <option value="all">Все</option>
                </SelectField>
                {#if entry.body.trim()}
                  <ConfirmButton label="Удалить" data-testid="character-secret-delete" onconfirm={removeSecret} />
                {:else}
                  <SecondaryButton tone="danger" data-testid="character-secret-delete" onclick={removeSecret}>
                    Удалить
                  </SecondaryButton>
                {/if}
              </div>
              {#if entry.visibility === 'selected'}
                <div class="character-readers">
                  {#each profiles.players as player (player.id)}
                    <CheckboxField
                      data-profile-id={player.id}
                      checked={entry.readers.includes(player.id)}
                      onchange={(on) => {
                        const others = without(entry.readers, player.id)
                        entry.readers = on ? [...others, player.id] : others
                      }}
                    >
                      {player.name}
                    </CheckboxField>
                  {/each}
                </div>
                {#if archivedReaders(entry)}
                  <StatusMessage data-testid="character-archived-readers">{archivedReaders(entry)}</StatusMessage>
                {/if}
              {/if}
            </div>
          {/each}
          <SecondaryButton
            data-testid="character-add-secret"
            onclick={() =>
              form.draft.secrets.push({ key: crypto.randomUUID(), body: '', visibility: 'master', readers: [] })}
          >
            + Добавить тайну
          </SecondaryButton>
        </div>
        {#if form.isNew}
          <StatusMessage>Новый NPC скрыт от игроков. Открыть его можно в досье или на столе.</StatusMessage>
        {:else if !isPlayer}
          <div class="character-danger">
            <ConfirmButton
              label="Удалить персонажа"
              data-testid="character-delete"
              disabled={dossier?.in_scene || !dossier}
              onconfirm={() => void deleteCharacter()}
            />
            {#if dossier?.in_scene}
              <StatusMessage>NPC стоит в готовой или активной сцене. Сначала убери его оттуда.</StatusMessage>
            {/if}
          </div>
        {/if}
      </fieldset>
    </form>
  </div>
  <footer class="character-form-foot">
    <MaterialsSaveActions {form} name="character" {onclose} />
  </footer>
</div>
