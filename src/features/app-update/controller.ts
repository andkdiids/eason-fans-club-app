import { compareUpdate, type InstalledVersion, type UpdateManifest } from './model'

export type UpdatePhase = 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'permission' | 'installing' | 'ready' | 'error'
export type UpdateState = {
  phase: UpdatePhase
  visible: boolean
  installed: InstalledVersion | null
  update: UpdateManifest | null
  mandatory: boolean
  progress: number | null
  message: string | null
}

export type UpdateDependencies = {
  getInstalledVersion: () => Promise<InstalledVersion>
  getManifest: () => Promise<UpdateManifest>
  prepareApk: (update: UpdateManifest, onProgress: (percent: number | null) => void) => Promise<string>
  canRequestInstall: () => Promise<boolean>
  openInstallSettings: () => Promise<void>
  openInstaller: (uri: string, expectedVersionCode: number, expectedSha256: string) => Promise<void>
}

function messageForUpdateFailure(error: unknown) {
  const detail = error && typeof error === 'object' && 'message' in error ? String(error.message) : ''
  if (detail.includes('APK_SHA256_MISMATCH')) return '更新文件校验失败，请重新下载。'
  if (detail.includes('INSUFFICIENT_STORAGE_SPACE')) return '存储空间不足，请清理空间后重试。'
  return '下载或验证更新失败，请检查网络后重试。'
}

export class UpdateController {
  private state: UpdateState = { phase: 'idle', visible: false, installed: null, update: null, mandatory: false, progress: null, message: null }
  private listeners = new Set<(state: UpdateState) => void>()
  private checkTask: Promise<void> | null = null
  private manualRequested = false
  private busy = false
  private downloadedUri: string | null = null

  constructor(private readonly deps: UpdateDependencies) {}

  getState = () => this.state
  subscribe = (listener: (state: UpdateState) => void) => {
    this.listeners.add(listener)
    listener(this.state)
    return () => { this.listeners.delete(listener) }
  }
  private set(patch: Partial<UpdateState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((listener) => listener(this.state))
  }

  check(mode: 'auto' | 'manual'): Promise<void> {
    if (this.checkTask) {
      if (mode === 'manual') {
        this.manualRequested = true
        this.set({ visible: true, phase: 'checking', message: null })
      }
      return this.checkTask
    }
    if (this.busy || (this.state.visible && this.state.mandatory)) return Promise.resolve()
    this.manualRequested = mode === 'manual'
    this.set({ phase: 'checking', visible: mode === 'manual', message: null })
    this.checkTask = (async () => {
      try {
        const installed = await this.deps.getInstalledVersion()
        this.set({ installed })
        const update = await this.deps.getManifest()
        const comparison = compareUpdate(installed, update)
        if (comparison.available) {
          this.downloadedUri = null
          this.set({ phase: 'available', visible: true, update, mandatory: comparison.mandatory, progress: null, message: null })
        } else {
          this.set({ phase: this.manualRequested ? 'up-to-date' : 'idle', visible: this.manualRequested, update: null, mandatory: false, progress: null, message: null })
        }
      } catch {
        this.set({ phase: this.manualRequested ? 'error' : 'idle', visible: this.manualRequested, update: null, mandatory: false, progress: null,
          message: this.manualRequested ? '暂时无法获取版本信息，请稍后重试。' : null })
      } finally {
        this.checkTask = null
      }
    })()
    return this.checkTask
  }

  dismiss() {
    if (this.state.mandatory || this.busy || this.state.phase === 'checking') return
    this.set({ phase: 'idle', visible: false, message: null })
  }

  async downloadAndInstall() {
    const update = this.state.update
    if (!update || this.busy) return
    this.busy = true
    this.set({ phase: 'downloading', progress: null, message: null })
    try {
      this.downloadedUri = await this.deps.prepareApk(update, (progress) => this.set({ progress }))
    } catch (error) {
      this.set({ phase: 'error', message: messageForUpdateFailure(error), progress: null })
      this.busy = false
      return
    }
    this.busy = false
    await this.continueInstall()
  }

  async continueInstall() {
    const update = this.state.update
    const uri = this.downloadedUri
    if (!update || !uri || this.busy) return
    this.busy = true
    try {
      if (!await this.deps.canRequestInstall()) {
        this.set({ phase: 'permission', message: null })
        return
      }
      this.set({ phase: 'installing', message: null })
      await this.deps.openInstaller(uri, update.versionCode, update.apkSha256)
      this.set({ phase: 'ready', message: '请在系统安装界面确认更新。' })
    } catch (error) {
      try {
        if (!await this.deps.canRequestInstall()) {
          this.set({ phase: 'permission', message: null })
          return
        }
      } catch { /* Show a retryable error if the native permission check is unavailable. */ }
      this.downloadedUri = null
      this.set({ phase: 'error', message: error && typeof error === 'object' && 'message' in error && String(error.message).includes('APK_SHA256_MISMATCH')
        ? '更新文件校验失败，请重新下载。'
        : '无法打开安装程序，请稍后重试。' })
    } finally {
      this.busy = false
    }
  }

  async openSettings() {
    if (this.state.phase !== 'permission') return
    try { await this.deps.openInstallSettings() } catch { this.set({ message: '无法打开系统设置，请在系统设置中允许私家E院安装未知应用。' }) }
  }

  async refreshPermission() {
    if (this.state.phase !== 'permission' || !this.downloadedUri) return
    try {
      if (await this.deps.canRequestInstall()) this.set({ phase: 'ready', message: '安装权限已开启，可继续安装。' })
    } catch { /* The downloaded APK remains available for a manual retry. */ }
  }
}
