// Everything the site says about one particular game. For another game replace this file, the two images next to it
// and, if needed, the color tokens in src/app.css. Players, characters and places are data in the database.
// vite.config.ts reads this file too, so it imports only types.
import type { StatKey } from '../lib/repositories/game-table.ts'

interface Game {
  // The logo and the browser tab
  name: string
  // The running line at the bottom, in this order
  news: string[]
  // The columns of the database are the same for every game, only their names differ
  statLabels: Record<StatKey, string>
  // «На что бросаешь?», after the stats. Only words: the master decides the outcome. Up to 40 characters each;
  // the hint is shown in the list, but not in the roll log.
  rollLabels: { group: string; labels: (string | { text: string; hint: string })[] }[]
}

export const GAME: Game = {
  name: 'Квеструм',
  news: [
    'В лесополосе под Подольском найдено тело мужчины со следами насильственной смерти. Жители утверждают, что за неделю до этого на соснах появились камеры.',
    'В Химках пропал девятнадцатилетний студент. Последнее сообщение матери: «Мне пришло приглашение. Не жди». Заявление в полиции принять отказались.',
    'В Люберцах появилась новая банда под руководством некоего Скрэтча. В УВД существование банды отрицают.',
    'В подъезде на Юго-Западе нашли тело двадцатилетней девушки: передозировка дешёвой синтетикой. Это уже шестой случай в районе с начала осени.',
    'В Битцевском лесу обнаружены останки двух человек. К приезду следственной группы камеры с места происшествия уже были демонтированы.',
    'У стен «Золотого Ключика» накрыли подпольное живое казино. По словам свидетелей, проигравших уводили через служебный выход. Обратно никто не вернулся.',
    'Победитель прошлогоднего квеста так и не вышел на связь с родными. Организаторы заверяют: «Он счастлив».',
  ],
  statLabels: { sleep: 'Сон', hunger: 'Голод', physical: 'Физика', mental: 'Менталка' },
  rollLabels: [
    { group: 'Тело', labels: ['Сила', 'Ловкость', 'Скрытность', 'Погоня'] },
    { group: 'Внимание', labels: ['Заметить', 'Обыскать', 'Интуиция'] },
    { group: 'Общение', labels: ['Убедить', 'Соврать', 'Запугать'] },
    { group: 'Знания и руки', labels: ['Вспомнить', 'Починить', 'Взломать'] },
    { group: 'Опасность', labels: ['Атака', 'Защита', 'Сдержать страх'] },
    { group: 'Случай', labels: ['Удача'] },
    { group: 'Разное', labels: [{ text: 'Инициатива', hint: 'очерёдность ходов' }] },
  ],
}

// The repository with the code of this very site: AGPL-3.0 (LICENSE, section 13) requires to offer it to everyone who
// uses the site. For another game put the address of your own copy here.
export const SOURCE_URL = 'https://github.com/tachisis/questroom-table'

// Where the site lives on GitHub Pages: the name of the repository between slashes
export const SITE_PATH = '/questroom-table/'
