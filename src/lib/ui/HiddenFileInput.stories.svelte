<script module lang="ts">
  import { defineMeta } from '@storybook/svelte'
  import StoryFrame from '../../../.storybook/StoryFrame.svelte'
  import HiddenFileInput from './HiddenFileInput.svelte'

  const { Story } = defineMeta({
    title: 'Компоненты/HiddenFileInput',
    id: 'components-hiddenfileinput',
    component: HiddenFileInput,
    decorators: [() => ({ Component: StoryFrame })],
    args: { label: 'Заменить картинку', onfiles: () => {} },
  })
</script>

<!-- The input is not seen: a button of the parent opens it -->
<Story name="Скрытое поле" />
