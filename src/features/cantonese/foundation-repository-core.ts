import { ChunkedLearningStore, type LearningKeyValueDriver } from './repository-core'
import { emptyFoundationProgress, parseFoundationProgress, type FoundationProgress } from './foundation'

export function createFoundationRepository(userId: string, driver: LearningKeyValueDriver) {
  const storage = new ChunkedLearningStore(driver, 'ecfc.learning.v1.' + encodeURIComponent(userId))
  return {
    async get(): Promise<FoundationProgress> {
      return parseFoundationProgress(await storage.read<unknown>('foundation', null))
    },
    save(progress: FoundationProgress): Promise<void> {
      return storage.write('foundation', progress)
    },
    async reset(): Promise<void> {
      await storage.write('foundation', emptyFoundationProgress())
    },
  }
}
