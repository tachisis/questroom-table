<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import NoticeBox from './NoticeBox.svelte'
  import SecondaryButton from './SecondaryButton.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/NoticeBox',
    id: 'components-noticebox',
    component: NoticeBox,
    decorators: [() => ({ Component: StoryFrame })],
    argTypes: { tone: { control: 'inline-radio', options: ['error', 'info'] } },
  })
</script>

<Story name="Ошибка с действием">
  {#snippet template()}
    <div style="width: 520px">
      <NoticeBox>
        Не удалось загрузить персонажей.
        {#snippet actions()}<SecondaryButton>Обновить</SecondaryButton>{/snippet}
      </NoticeBox>
    </div>
  {/snippet}
</Story>
<Story name="Информация">
  {#snippet template()}
    <div style="width: 520px">
      <NoticeBox tone="info" icon="sync">
        Сцена идёт на столе. Карта, фото, NPC, строка сцены и заметки сразу меняются у всех.
      </NoticeBox>
    </div>
  {/snippet}
</Story>
<Story name="Закрыто">
  {#snippet template()}
    <div style="width: 520px">
      <NoticeBox icon="lock">Локация в активной сцене «Локация 1». Подписи и порядок карт закрыты.</NoticeBox>
    </div>
  {/snippet}
</Story>
