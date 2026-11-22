export interface EscrowAdapter {
  mode: 'demo' | 'live'
  creditContribution(args: { circleId: string; contributionId: string; amount: string }): Promise<void>
  debitProjectFunding(args: { circleId: string; projectId: string; amount: string }): Promise<void>
}

export class DemoEscrowAdapter implements EscrowAdapter {
  mode: 'demo' = 'demo'

  async creditContribution(args: { circleId: string; contributionId: string; amount: string }) {
    // DEMO_MODE: no bank rails, only structured logging
    console.info('[DEMO_ESCROW] creditContribution', args)
  }

  async debitProjectFunding(args: { circleId: string; projectId: string; amount: string }) {
    // DEMO_MODE: no bank rails, only structured logging
    console.info('[DEMO_ESCROW] debitProjectFunding', args)
  }
}

export class LiveEscrowAdapter implements EscrowAdapter {
  mode: 'live' = 'live'

  async creditContribution(_args: { circleId: string; contributionId: string; amount: string }) {
    // Placeholder: integrate real rail provider in production rollout
  }

  async debitProjectFunding(_args: { circleId: string; projectId: string; amount: string }) {
    // Placeholder: integrate real rail provider in production rollout
  }
}
