import type { ElementKind, MapElement, ObjectShape } from './drawing.ts'

export interface Tool {
  kind: ElementKind
  label: string
  hint: string
  // What the button shows, on a field of 160 × 110
  sample: MapElement[]
}

interface ToolGroup {
  id: string
  label: string
  tools: Tool[]
}

const HINT_AREA = 'Протяни от угла до угла или нажми, чтобы поставить в обычном размере'

function objectTool(shape: ObjectShape, label: string, width: number, height: number): Tool {
  return {
    kind: shape,
    label,
    hint: HINT_AREA,
    sample: [{ id: shape, type: 'object', shape, x: 80, y: 55, width, height, angle: 0, text: '' }],
  }
}

export const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'architecture',
    label: 'Архитектура',
    tools: [
      {
        kind: 'room',
        label: 'Помещение',
        hint: HINT_AREA,
        sample: [{ id: 'room', type: 'room', x: 80, y: 55, width: 100, height: 64, floor: 'light' }],
      },
      {
        kind: 'wall',
        label: 'Стена',
        hint: 'Протяни от начала до конца. Углы добавишь потом',
        sample: [
          {
            id: 'wall',
            type: 'wall',
            points: [
              { x: 20, y: 55 },
              { x: 140, y: 55 },
            ],
          },
        ],
      },
      {
        kind: 'door',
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
          { id: 'door', type: 'door', x: 80, y: 55, angle: 0, width: 70, open: false },
        ],
      },
      objectTool('stairs', 'Лестница', 80, 80),
    ],
  },
  {
    id: 'furniture',
    label: 'Мебель',
    tools: [
      objectTool('sofa', 'Диван', 130, 66),
      objectTool('bed', 'Кровать', 66, 98),
      objectTool('table', 'Стол', 110, 70),
      objectTool('armchair', 'Кресло', 72, 72),
    ],
  },
  {
    id: 'environment',
    label: 'Окружающая среда',
    tools: [
      objectTool('tree', 'Дерево', 104, 104),
      {
        kind: 'road',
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
        kind: 'area',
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
    ],
  },
  {
    id: 'figures',
    label: 'Фигуры',
    tools: [objectTool('round', 'Круг', 80, 80), objectTool('box', 'Прямоугольник', 110, 70)],
  },
]

// Goes with every group, so it stands on its own
export const LABEL_TOOL: Tool = {
  kind: 'label',
  label: 'Подпись',
  hint: 'Нажми, где должна стоять подпись',
  sample: [{ id: 'label', type: 'label', x: 80, y: 55, text: 'Зал', size: 'large' }],
}

const TOOLS = new Map([...TOOL_GROUPS.flatMap((group) => group.tools), LABEL_TOOL].map((tool) => [tool.kind, tool]))
export const toolOf = (kind: ElementKind) => TOOLS.get(kind)!

export function nameOf(element: MapElement): string {
  if (element.type === 'label') return `Подпись «${element.text}»`
  return toolOf(element.type === 'object' ? element.shape : element.type).label
}
