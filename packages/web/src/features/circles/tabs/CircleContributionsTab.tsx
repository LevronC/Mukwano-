import { Link } from 'react-router-dom'
import type { CircleContributionRow, MutationHandle } from '../circleDetail.types'

type CircleContributionsTabProps = {
  id: string
  contributions: CircleContributionRow[] | undefined
  isAdmin: boolean
  verifyContribution: MutationHandle<string>
  rejectContribution: MutationHandle<string>
}

export function CircleContributionsTab({ id, contributions, isAdmin, verifyContribution, rejectContribution }: CircleContributionsTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold" style={{ color: 'var(--mk-white)' }}>Contributions</h2>
          <p className="mt-1 text-xs max-w-xl" style={{ color: 'var(--mk-muted)' }}>
            Verified amounts are written to an append-only ledger on the server. Reject keeps the row with status rejected — records are not deleted.
          </p>
        </div>
        <Link
          to={`/circles/${id}/contributions/new`}
          className="mukwano-btn mukwano-btn-primary flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>add</span>
          New
        </Link>
      </div>
      {(contributions ?? []).length === 0 ? (
        <div className="rounded-2xl p-10 text-center" style={{ background: 'var(--mk-navy2)' }}>
          <p className="font-medium" style={{ color: 'var(--mk-muted)' }}>No contributions yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {(contributions ?? []).map((c) => (
            <div key={c.id} className="mukwano-card p-5">
              <div className="flex items-center justify-between">
                <p className="font-semibold" style={{ color: 'var(--mk-white)' }}>
                  {c.amount} {c.currency ?? 'USD'}
                </p>
                <span
                  className="rounded-full px-3 py-1 text-[0.625rem] font-bold uppercase tracking-widest label-font"
                  style={
                    c.status === 'verified'
                      ? { background: '#c9eadb', color: '#2f4c42' }
                      : { background: '#ffdcbb', color: '#6b3f00' }
                  }
                >
                  {c.status}
                </span>
              </div>
              {isAdmin && c.status === 'pending' && (
                <div className="mt-3 flex gap-2">
                  <button
                    className="mukwano-btn mukwano-btn-primary rounded-xl px-4 py-2 text-xs"
                    onClick={() => verifyContribution.mutate(c.id)}
                    disabled={verifyContribution.isPending}
                  >
                    Verify
                  </button>
                  <button
                    className="mukwano-btn mukwano-btn-danger rounded-xl px-4 py-2 text-xs"
                    onClick={() => rejectContribution.mutate(c.id)}
                    disabled={rejectContribution.isPending}
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
