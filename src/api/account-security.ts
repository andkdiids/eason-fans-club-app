import { apiClient, type ApiClient } from '@/src/api/client'

export type AccountSecurityStatus = {
  securityQuestionsSet: boolean
  securityQuestion: string | null
  securityQuestionRecoveryEnabled: boolean
  securityQuestionRecoveryAvailable: boolean
  securityQuestionRecoveryReason: 'AVAILABLE' | 'GLOBAL_DISABLED' | 'USER_DISABLED' | 'QUESTIONS_INCOMPLETE'
  emailBound: boolean
  emailVerified: boolean
  emailPasswordResetEnabled: boolean
  phoneBound: boolean
  phoneVerified: boolean
}

export type SecurityQuestionChallenge = {
  message: string
  challenge: string
  maskedQuestion?: string
  questions: { question: string; sortOrder: number }[]
}

export type SecurityQuestionVerification = {
  message: string
  resetToken: string
}

export type AccountSecurityMessage = { message: string }

export class AccountSecurityApi {
  constructor(private readonly client: ApiClient = apiClient) {}

  startPasswordRecovery(identifier: string) {
    return this.client.post<SecurityQuestionChallenge>(
      '/api/auth/forgot-password/security/questions',
      { identifier },
      { accessToken: null, skipRefresh: true },
    )
  }

  verifyRecoveryAnswer(challenge: string, answer: string) {
    return this.client.post<SecurityQuestionVerification>(
      '/api/auth/forgot-password/security/verify',
      { challenge, answers: [{ answer }] },
      { accessToken: null, skipRefresh: true },
    )
  }

  resetPassword(resetToken: string, password: string, confirmPassword: string) {
    return this.client.post<AccountSecurityMessage>(
      '/api/auth/forgot-password/reset',
      { resetToken, password, confirmPassword },
      { accessToken: null, skipRefresh: true },
    )
  }

  getStatus() {
    return this.client.get<AccountSecurityStatus>('/api/account/security', { authenticated: true })
  }

  changePassword(currentPassword: string, password: string, confirmPassword: string) {
    return this.client.post<AccountSecurityMessage>(
      '/api/account/security/password/change',
      { currentPassword, password, confirmPassword },
      { authenticated: true },
    )
  }

  setSecurityQuestion(question: string, answer: string) {
    return this.client.post<AccountSecurityMessage>(
      '/api/account/security/questions',
      { securityQuestions: [{ question, answer }] },
      { authenticated: true },
    )
  }

  updateSecurityQuestion(currentPassword: string, question: string, answer: string) {
    return this.client.put<AccountSecurityMessage>(
      '/api/account/security/questions',
      { currentPassword, securityQuestions: [{ question, answer }] },
      { authenticated: true },
    )
  }
}

export const accountSecurityApi = new AccountSecurityApi()
