import { defineStore } from 'pinia'
import { getMission } from '@/data/missions'
import { missionOrder } from '@/data/campaigns/campaigns'
import { applyRepair, describeRepair } from '@/engine/core/repairs'
import { cloneData, createState, freshState, getNode, resetRuntime } from '@/engine/core/state'
import type { NetworkState, SimulationResult } from '@/engine/core/types'
import { ping } from '@/engine/simulation/ping'
import { formatPingOutput, runDiagnostic } from '@/engine/diagnostics/diagnostics'
import { evaluateWinConditions, type LeafResult, type WinEvaluation } from '@/engine/validation/winConditions'
import { buildFeedback } from '@/engine/scoring/feedback'
import { computeStars, computeXp, rankForXp, type Rank, type Stars } from '@/engine/scoring/scoring'
import { isHostNode, type Mission, type MissionLink, type MissionNode, type Repair } from '@/schemas/mission-types'
import {
  defaultSave,
  clearSave,
  loadSave,
  parseProgress,
  persistSave,
  serializeProgress,
  type SaveData,
  type Settings,
} from '@/services/persistence/storage'
import { setSoundEnabled, sfx } from '@/services/audio/sound'
import { setHapticsEnabled, vibrate } from '@/services/haptics/haptics'
import { applyTheme } from '@/services/theme/theme'
import { lessonForRepair } from '@/utils/lessons'

export type ViewName = 'home' | 'campaign' | 'game' | 'results'

export interface ConsoleEntry {
  id: string
  nodeId: string
  command: string
  text: string
}

export interface RepairRecord {
  repair: Repair
  description: string
  message: string
}

export interface HistoryEntry {
  id: string
  kind: 'diagnostic' | 'repair' | 'hint' | 'undo'
  label: string
}

export interface GameSession {
  missionId: string
  state: NetworkState
  selectedNodeId: string
  moves: number
  hintsUnlocked: number
  repairs: RepairRecord[]
  history: HistoryEntry[]
  consoleEntries: ConsoleEntry[]
  diagnosticsCount: number
  feedback: string | null
  feedbackKind: 'info' | 'warn'
  feedbackLesson: string | null
  lastPing: { target: string; result: SimulationResult } | null
  pingToken: number
  canUndo: boolean
  previousNodes: MissionNode[] | null
  previousLinks: MissionLink[] | null
  lastEvaluation: WinEvaluation | null
  startedAtMs: number
}

export interface ResultSummary {
  missionId: string
  title: string
  stars: Stars
  moves: number
  hintsUsed: number
  xpEarned: number
  xpTotal: number
  newBest: boolean
  leaves: LeafResult[]
  debrief: Mission['debrief']
  apuntesUrl: string
  repairs: RepairRecord[]
  elapsedSeconds: number
  nextMissionId: string | null
}

let historyCounter = 0

export const useGameStore = defineStore('game', {
  state: () => ({
    view: 'home' as ViewName,
    save: defaultSave() as SaveData,
    session: null as GameSession | null,
    result: null as ResultSummary | null,
    offline: false,
    initialized: false,
  }),

  getters: {
    currentMission(state): Mission | null {
      return state.session ? (getMission(state.session.missionId) ?? null) : null
    },
    selectedNode(state): MissionNode | null {
      if (!state.session) return null
      return getNode(state.session.state, state.session.selectedNodeId) ?? null
    },
    completedCount(state): number {
      return Object.keys(state.save.progress.completed).length
    },
    totalStars(state): number {
      return Object.values(state.save.progress.completed).reduce((acc, p) => acc + p.stars, 0)
    },
    maxStars(): number {
      return missionOrder.length * 3
    },
    rank(state): { current: Rank; next: Rank | null } {
      return rankForXp(state.save.progress.xp)
    },
    nextIncompleteMissionId(state): string | null {
      return missionOrder.find((id) => !state.save.progress.completed[id]) ?? null
    },
  },

  actions: {
    init(): void {
      if (this.initialized) return
      this.save = loadSave()
      this.applySettings()
      this.offline = typeof navigator !== 'undefined' ? !navigator.onLine : false
      if (typeof window !== 'undefined') {
        window.addEventListener('online', () => {
          this.offline = false
        })
        window.addEventListener('offline', () => {
          this.offline = true
        })
      }
      this.initialized = true
    },

    applySettings(): void {
      setSoundEnabled(this.save.settings.sound)
      setHapticsEnabled(this.save.settings.haptics)
      applyTheme(this.save.settings.theme)
    },

    persist(): void {
      persistSave(this.save)
    },

    updateSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
      this.save.settings[key] = value
      this.applySettings()
      this.persist()
    },

    isUnlocked(missionId: string): boolean {
      const idx = missionOrder.indexOf(missionId)
      if (idx < 0) return false
      // La primera siempre está disponible; una misión completada se puede repetir;
      // las demás se desbloquean al completar la inmediatamente anterior.
      if (idx === 0) return true
      if (this.save.progress.completed[missionId]) return true
      return !!this.save.progress.completed[missionOrder[idx - 1]]
    },

    goHome(): void {
      this.view = 'home'
      this.session = null
      this.result = null
      sfx.select()
    },

    goCampaign(): void {
      this.view = 'campaign'
      sfx.select()
    },

    continueCampaign(): void {
      const nextId = missionOrder.find((id) => !this.save.progress.completed[id])
      if (nextId) {
        // Si ya está en curso la última misión jugada y sin completar, se retoma
        this.startMission(nextId)
      } else {
        this.view = 'campaign'
      }
    },

    startMission(missionId: string): boolean {
      const mission = getMission(missionId)
      if (!mission) return false
      if (!this.isUnlocked(missionId)) return false
      const state = createState(mission)
      const firstHost = mission.nodes.find((n) => isHostNode(n)) ?? mission.nodes[0]
      this.session = {
        missionId,
        state,
        selectedNodeId: firstHost.id,
        moves: 0,
        hintsUnlocked: 0,
        repairs: [],
        history: [],
        consoleEntries: [],
        diagnosticsCount: 0,
        feedback: null,
        feedbackKind: 'info',
        feedbackLesson: null,
        lastPing: null,
        pingToken: 0,
        canUndo: false,
        previousNodes: null,
        previousLinks: null,
        lastEvaluation: null,
        startedAtMs: Date.now(),
      }
      this.result = null
      this.view = 'game'
      this.save.progress.lastMissionId = missionId
      this.persist()
      sfx.select()
      return true
    },

    retryMission(): void {
      if (!this.session) return
      this.startMission(this.session.missionId)
    },

    nextMission(): void {
      if (!this.result) return
      if (this.result.nextMissionId && this.isUnlocked(this.result.nextMissionId)) {
        this.startMission(this.result.nextMissionId)
      } else {
        this.view = 'campaign'
        this.session = null
        this.result = null
      }
    },

    selectNode(nodeId: string): void {
      if (!this.session) return
      if (this.session.selectedNodeId === nodeId) return
      this.session.selectedNodeId = nodeId
      sfx.select()
      vibrate(8)
    },

    pushConsole(nodeId: string, command: string, text: string): void {
      if (!this.session) return
      historyCounter += 1
      this.session.consoleEntries.push({ id: `c${historyCounter}`, nodeId, command, text })
    },

    pushHistory(kind: HistoryEntry['kind'], label: string): void {
      if (!this.session) return
      historyCounter += 1
      this.session.history.push({ id: `h${historyCounter}`, kind, label })
    },

    runDiagnosticAction(diagnosticId: string): void {
      if (!this.session) return
      const node = this.selectedNode
      if (!node) return
      const output = runDiagnostic(this.session.state, node.id, diagnosticId)
      this.pushConsole(node.id, output.command, output.text)
      this.session.diagnosticsCount += 1
      this.pushHistory('diagnostic', `${node.name}: ${output.command}`)
      sfx.select()
      vibrate(8)
    },

    runPingAction(target: string): SimulationResult | null {
      if (!this.session) return null
      const node = this.selectedNode
      if (!node || !isHostNode(node)) return null
      const result = ping(this.session.state, node.id, target)
      const output = formatPingOutput(target, result)
      this.pushConsole(node.id, output.command, output.text)
      this.session.diagnosticsCount += 1
      this.pushHistory('diagnostic', `${node.name}: ${output.command}`)
      this.session.lastPing = { target, result }
      this.session.pingToken += 1
      this.session.lastEvaluation = null
      sfx.send()
      if (result.success) {
        sfx.receive()
        vibrate([10, 30, 10])
      } else {
        sfx.error()
        vibrate([20, 40, 20])
      }
      return result
    },

    applyRepairAction(repair: Repair): { ok: boolean; message: string } {
      if (!this.session) return { ok: false, message: 'No hay misión en curso.' }
      const mission = this.currentMission
      if (!mission) return { ok: false, message: 'Misión no encontrada.' }
      const beforeLeaves = evaluateWinConditions(freshState(this.session.state), mission.winConditions).leaves
      const previousNodes = cloneData(this.session.state.nodes)
      const previousLinks = cloneData(this.session.state.links)
      const outcome = applyRepair(this.session.state, repair)
      if (!outcome.ok) {
        return outcome
      }
      this.session.moves += 1
      const record: RepairRecord = {
        repair,
        description: describeRepair({ nodes: previousNodes, links: previousLinks, runtime: { arp: {}, macTables: {} } }, repair),
        message: outcome.message,
      }
      this.session.repairs.push(record)
      this.pushHistory('repair', record.description)
      this.session.previousNodes = previousNodes
      this.session.previousLinks = previousLinks
      this.session.canUndo = true
      this.session.lastPing = null
      this.session.lastEvaluation = null
      const afterLeaves = evaluateWinConditions(freshState(this.session.state), mission.winConditions).leaves
      const broken: string[] = []
      beforeLeaves.forEach((leaf, index) => {
        const after = afterLeaves[index]
        if (leaf.satisfied && after && !after.satisfied) broken.push(leaf.label)
      })
      const feedback = buildFeedback({
        repairs: this.session.repairs.map((r) => r.repair),
        diagnosticsRun: this.session.diagnosticsCount,
        brokenObjectives: broken,
      })
      // Siempre se muestra el cambio realizado; si hay una regla de feedback, se muestra esa
      this.session.feedback = feedback ?? outcome.message
      this.session.feedbackKind = broken.length > 0 ? 'warn' : 'info'
      this.session.feedbackLesson = lessonForRepair(repair)
      sfx.apply()
      vibrate(15)
      return outcome
    },

    undoRepair(): void {
      if (!this.session || !this.session.canUndo || !this.session.previousNodes || !this.session.previousLinks) return
      this.session.state.nodes = cloneData(this.session.previousNodes)
      this.session.state.links = cloneData(this.session.previousLinks)
      resetRuntime(this.session.state)
      this.session.previousNodes = null
      this.session.previousLinks = null
      this.session.canUndo = false
      this.session.lastPing = null
      this.session.lastEvaluation = null
      this.pushHistory('undo', 'Última intervención deshecha')
      this.session.feedback = 'Se ha restaurado la configuración anterior.'
      this.session.feedbackKind = 'info'
      this.session.feedbackLesson = null
      sfx.select()
    },

    unlockHint(): void {
      if (!this.session) return
      if (this.session.hintsUnlocked >= 3) return
      this.session.hintsUnlocked += 1
      this.pushHistory('hint', `Pista ${this.session.hintsUnlocked} consultada`)
      sfx.hint()
    },

    verifyAndClose(): WinEvaluation | null {
      if (!this.session) return null
      const mission = this.currentMission
      if (!mission) return null
      const evaluation = evaluateWinConditions(freshState(this.session.state), mission.winConditions)
      this.session.lastEvaluation = evaluation
      if (!evaluation.satisfied) {
        const pending = evaluation.leaves.filter((l) => !l.satisfied)
        this.session.feedback = pending.length
          ? `Todavía no se cumplen todos los objetivos: ${pending[0].label.toLowerCase()}.`
          : 'Todavía no se cumplen todos los objetivos.'
        this.session.feedbackKind = 'warn'
        this.session.feedbackLesson = null
        sfx.error()
        vibrate([20, 40, 20])
        return evaluation
      }

      const missionId = mission.id
      const stars = computeStars(mission.scoring, {
        moves: this.session.moves,
        hintsUsed: this.session.hintsUnlocked,
      })
      const xp = computeXp(mission.scoring, stars)
      const previous = this.save.progress.completed[missionId]
      const xpEarned = Math.max(0, xp - (previous?.bestXp ?? 0))
      const newBest = !previous || stars > previous.stars || (stars === previous.stars && this.session.moves < previous.bestMoves)
      this.save.progress.completed[missionId] = {
        stars: previous ? (Math.max(previous.stars, stars) as Stars) : stars,
        bestMoves: previous ? Math.min(previous.bestMoves, this.session.moves) : this.session.moves,
        bestXp: previous ? Math.max(previous.bestXp, xp) : xp,
        attempts: (previous?.attempts ?? 0) + 1,
        completedAt: new Date().toISOString(),
      }
      this.save.progress.xp += xpEarned
      this.save.progress.streak += 1
      this.save.progress.bestStreak = Math.max(this.save.progress.bestStreak, this.save.progress.streak)
      const idx = missionOrder.indexOf(missionId)
      const nextMissionId = idx >= 0 && idx + 1 < missionOrder.length ? missionOrder[idx + 1] : null
      this.result = {
        missionId,
        title: mission.title,
        stars,
        moves: this.session.moves,
        hintsUsed: this.session.hintsUnlocked,
        xpEarned,
        xpTotal: this.save.progress.xp,
        newBest,
        leaves: evaluation.leaves,
        debrief: mission.debrief,
        apuntesUrl: mission.resources.apuntesUrl,
        repairs: [...this.session.repairs],
        elapsedSeconds: Math.max(0, Math.round((Date.now() - this.session.startedAtMs) / 1000)),
        nextMissionId,
      }
      this.persist()
      this.view = 'results'
      sfx.success()
      vibrate([25, 40, 25])
      return evaluation
    },

    resetProgress(): void {
      clearSave()
      this.save = defaultSave()
      this.applySettings()
      this.session = null
      this.result = null
      this.view = 'home'
    },

    exportProgress(): string {
      return serializeProgress(this.save)
    },

    importProgress(text: string): boolean {
      const parsed = parseProgress(text)
      if (!parsed) return false
      this.save = parsed
      this.applySettings()
      this.persist()
      return true
    },

    dismissFeedback(): void {
      if (!this.session) return
      this.session.feedback = null
      this.session.feedbackLesson = null
    },
  },
})

export type GameStore = ReturnType<typeof useGameStore>
