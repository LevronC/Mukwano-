import { Link } from 'react-router-dom'
import type { CircleListItem } from '../circleDetail.types'

type CircleProjectsTabProps = {
  id: string
  projects: CircleListItem[] | undefined
}

export function CircleProjectsTab({ id, projects }: CircleProjectsTabProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold" style={{ color: 'var(--mk-white)' }}>Projects</h2>
      {(projects ?? []).length === 0 ? (
        <div className="rounded-2xl p-10 text-center" style={{ background: 'var(--mk-navy2)' }}>
          <p className="font-medium" style={{ color: 'var(--mk-muted)' }}>No projects yet. Projects are created from approved proposals.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {(projects ?? []).map((p) => (
            <Link
              key={p.id}
              to={`/circles/${id}/projects/${p.id}`}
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
