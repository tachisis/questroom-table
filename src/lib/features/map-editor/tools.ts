import type { ElementType, MapElement } from './drawing.ts'

interface Tool {
  type: ElementType
  label: string
  hint: string
  // What the button shows, on a field of 160 × 110
  sample: MapElement[]
}

export const TOOLS: Tool[] = [
  {
    type: 'room',
    label: 'Помещение',
    hint: 'Протяни от угла до угла',
    sample: [{ id: 'room', type: 'room', x: 80, y: 55, width: 100, height: 64, floor: 'light' }],
  },
  {
    type: 'wall',
    label: 'Стена',
    hint: 'Протяни от начала до конца. Углы добавишь потом',
    sample: [
      {
        id: 'wall',
        type: 'wall',
        points: [
          { x: 25, y: 82 },
          { x: 25, y: 30 },
          { x: 90, y: 30 },
          { x: 90, y: 70 },
          { x: 135, y: 70 },
        ],
      },
    ],
  },
  {
    type: 'door',
    label: 'Дверь',
    hint: 'Нажми на стену или край помещения',
    sample: [
      {
        id: 'wall',
        type: 'wall',
        points: [
          { x: 10, y: 55 },
          { x: 150, y: 55 },
        ],
      },
      { id: 'door', type: 'door', x: 80, y: 55, angle: 0, open: false },
    ],
  },
  {
    type: 'road',
    label: 'Дорога',
    hint: 'Протяни от начала до конца. Изгибы добавишь потом',
    sample: [
      {
        id: 'road',
        type: 'road',
        points: [
          { x: -20, y: 85 },
          { x: 55, y: 75 },
          { x: 105, y: 35 },
          { x: 180, y: 25 },
        ],
        size: 'narrow',
      },
    ],
  },
  {
    type: 'area',
    label: 'Область',
    hint: 'Протяни от угла до угла: зелень, вода или покрытие',
    sample: [
      {
        id: 'area',
        type: 'area',
        points: [
          { x: 35, y: 28 },
          { x: 115, y: 20 },
          { x: 130, y: 75 },
          { x: 50, y: 88 },
        ],
        surface: 'water',
        smooth: true,
      },
    ],
  },
  {
    type: 'object',
    label: 'Предмет',
    hint: 'Протяни от угла до угла: ящик, круг, лестница или дерево',
    sample: [
      { id: 'box', type: 'object', shape: 'box', x: 45, y: 55, width: 46, height: 46, angle: 0 },
      { id: 'tree', type: 'object', shape: 'tree', x: 112, y: 55, width: 56, height: 56, angle: 0 },
    ],
  },
  {
    type: 'label',
    label: 'Подпись',
    hint: 'Нажми, где должна стоять подпись',
    sample: [{ id: 'label', type: 'label', x: 80, y: 55, text: 'Зал', size: 'large' }],
  },
]
