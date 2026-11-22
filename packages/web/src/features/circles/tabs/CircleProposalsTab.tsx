import { Link } from 'react-router-dom'
import type { CircleListItem } from '../circleDetail.types'

type CircleProposalsTabProps = {
  id: string
  proposals: CircleListItem[] | undefined
}

export function CircleProposalsTab({ id, proposals }: CircleProposalsTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold" style={{ color: 'var(--mk-white)' }}>Proposals</h2>
        <Link
          to={`/circles/${id}/proposals/new`}
          className="mukwano-btn mukwano-btn-primary flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold"
        >
          <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>add</span>
          New
        </Link>
      </div>
      {(proposals ?? []).length === 0 ? (
        <div className="rounded-2xl p-10 text-center" style={{ background: 'var(--mk-navy2)' }}>
          <p className="font-medium" style={{ color: 'var(--mk-muted)' }}>No proposals yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {(proposals ?? []).map((p) => (
            <Link
              key={p.id}
              to={`/circles/${id}/proposals/${p.id}`}
              className="mukwano-card group flex items-center justify-between p-5 transition-all hover:-translate-y-0.5 hover:shadow-ambient"
            >
              <div>
                <p className="font-semibold group-hover:text-[var(--mk-gold)] transition-colors" style={{ color: 'var(--mk-white)' }}>{p.title}</p>
                <p className="text-xs mt-0.5 label-font capitalize" style={{ color: 'var(--mk-muted)' }}>{p.status}</p>
              </div>
              <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--mk-muted)' }}>chevron_right</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
