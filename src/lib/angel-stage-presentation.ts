/** The idle rack stays painted and animates the neutral orbit until the real
 * committed reveal has an acknowledged surface in the same account and campaign scope. */
export function stageHandoffPresentation(input:{full:boolean;committed:boolean;geometry:boolean;paintedScope:string|null;scope?:string}) {
  const fullVisible=input.full&&input.committed&&input.geometry&&Boolean(input.scope)&&input.paintedScope===input.scope
  return {fullVisible,idleVisible:!fullVisible,idlePaused:fullVisible}
}

export type StagePresentationSent = Readonly<{
  ready: number; content: string; controls: string; viewportRevision: string; revision: number; seq: number
}>
type StageCommand = { type: 'none' } | { type: 'full' | 'controls'; state: StagePresentationSent; ackViewport: boolean }

/** Decide once per render commit, never dispatch an old static payload for a control-only change. */
export function planStagePresentation(previous: StagePresentationSent | null, ready: number, content: string, controls: string, viewportRevision: string): StageCommand {
  if (!ready) return { type: 'none' }
  if (!previous || previous.ready !== ready || previous.content !== content || previous.viewportRevision !== viewportRevision) {
    return { type: 'full', ackViewport: !previous || previous.ready !== ready || previous.viewportRevision !== viewportRevision,
      state: { ready, content, controls, viewportRevision, revision: (previous?.revision ?? 0) + 1, seq: 0 } }
  }
  if (previous.controls === controls) return { type: 'none' }
  return { type: 'controls', ackViewport: false, state: { ...previous, controls, seq: previous.seq + 1 } }
}