import type { Repair } from '@/schemas/mission-types'

export interface VlanOption {
  id: number
  name: string
}

export interface RouteOption {
  label: string
  network: string
  prefix: number
  nextHop: string
}

/** Configuración de la hoja de reparación (selector táctil, sin teclado). */
export type SheetConfig =
  | {
      kind: 'ip'
      title: string
      subtitle?: string
      current: string
      candidates: string[]
      make: (value: string) => Repair
    }
  | {
      kind: 'prefix'
      title: string
      subtitle?: string
      current: number
      candidates: number[]
      make: (value: number) => Repair
    }
  | {
      kind: 'vlan'
      title: string
      subtitle?: string
      current: number | null
      candidates: VlanOption[]
      make: (value: number) => Repair
    }
  | {
      kind: 'allowed'
      title: string
      subtitle?: string
      current: number[]
      candidates: VlanOption[]
      make: (values: number[]) => Repair
    }
  | {
      kind: 'route'
      title: string
      subtitle?: string
      candidates: RouteOption[]
      make: (route: { network: string; prefix: number; nextHop: string }) => Repair
    }
  | {
      kind: 'wifi'
      title: string
      subtitle?: string
      current: string
      candidates: string[]
      make: (value: string) => Repair
    }
  | {
      kind: 'option'
      title: string
      subtitle?: string
      prompt?: string
      current: string
      candidates: { value: string; label: string }[]
      make: (value: string) => Repair
    }
  | {
      kind: 'confirm'
      title: string
      message: string
      danger?: boolean
      make: () => Repair
    }
