import { SvelteMap } from 'svelte/reactivity'

// Captions of maps and photos that are being typed or saved, by id. While the text is here, the field shows it
// and not the stored caption: a loaded thumbnail, a finished save or a reread of the lists must not wipe it.
export class CaptionDrafts {
  #texts = new SvelteMap<string, string>()

  read(id: string, storedCaption: string): string {
    return this.#texts.get(id) ?? storedCaption
  }

  edit(id: string, text: string) {
    this.#texts.set(id, text)
  }

  // After the save the field shows the stored caption, also when the text was trimmed or rejected
  async saveOnBlur(id: string, input: HTMLInputElement, save: (text: string) => Promise<void>) {
    const text = input.value
    await save(text)
    // The field is being edited again, or a newer text waits for its own save
    if (document.activeElement !== input && this.#texts.get(id) === text) this.#texts.delete(id)
  }
}
