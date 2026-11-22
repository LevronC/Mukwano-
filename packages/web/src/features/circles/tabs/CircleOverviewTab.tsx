import type { CircleJoinRequest, CircleMember, CircleOverview, MutationHandle } from '../circleDetail.types'

type CircleOverviewTabProps = {
  circle: CircleOverview | undefined
  members: CircleMember[] | undefined
  joinRequests: CircleJoinRequest[] | undefined
  isAdmin: boolean
  canPromoteToAdmin: boolean
  copied: boolean
  copyInviteLink: () => void
  approveJoinRequest: MutationHandle<string>
  rejectJoinRequest: MutationHandle<string>
  promoteToAdmin: MutationHandle<string>
  regenerateCode: MutationHandle<void>
  updatePrivacy: MutationHandle<boolean>
}

export function CircleOverviewTab({ circle, members, joinRequests, isAdmin, canPromoteToAdmin, copied, copyInviteLink, approveJoinRequest, rejectJoinRequest, promoteToAdmin, regenerateCode, updatePrivacy }: CircleOverviewTabProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="mukwano-card p-6">
        <p className="text-[0.6875rem] font-bold uppercase tracking-widest label-font mb-2" style={{ color: 'var(--mk-muted)' }}>Status</p>
        <p className="text-xl font-semibold capitalize" style={{ color: 'var(--mk-white)' }}>{circle?.status ?? '–'}</p>
      </div>
      <div className="mukwano-card p-6">
        <p className="text-[0.6875rem] font-bold uppercase tracking-widest label-font mb-2" style={{ color: 'var(--mk-muted)' }}>Members</p>
        <p className="text-xl font-semibold" style={{ color: 'var(--mk-white)' }}>{members?.length ?? 0}</p>
      </div>
      <div className="mukwano-card p-6 sm:col-span-2">
        <p className="text-[0.6875rem] font-bold uppercase tracking-widest label-font mb-2" style={{ color: 'var(--mk-muted)' }}>Governance</p>
        <p className="text-sm" style={{ color: 'var(--mk-muted)' }}>All balance mutations, vote counts, and permission checks are enforced server-side. No single member can override governance in the UI.</p>
      </div>
      {isAdmin && (
        <div className="mukwano-card p-6 sm:col-span-2">
          <p className="text-[0.6875rem] font-bold uppercase tracking-widest label-font mb-3" style={{ color: 'var(--mk-muted)' }}>
            Pending Join Requests ({joinRequests?.length ?? 0})
          </p>
          {(joinRequests ?? []).length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--mk-muted)' }}>No pending requests.</p>
          ) : (
            <div className="space-y-2">
              {(joinRequests ?? []).map((request) => (
                <div key={request.userId} className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: 'var(--mk-navy2)' }}>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--mk-white)' }}>{request.user?.displayName ?? 'User'}</p>
                    <p className="text-xs" style={{ color: 'var(--mk-muted)' }}>{request.user?.email}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="mukwano-btn mukwano-btn-primary rounded-xl px-3 py-1.5 text-xs"
                      onClick={() => approveJoinRequest.mutate(request.userId)}
                      disabled={approveJoinRequest.isPending}
                    >
                      Approve
                    </button>
                    <button
                      className="mukwano-btn mukwano-btn-danger rounded-xl px-3 py-1.5 text-xs"
                      onClick={() => rejectJoinRequest.mutate(request.userId)}
                      disabled={rejectJoinRequest.isPending}
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {canPromoteToAdmin && (
        <div className="mukwano-card p-6 sm:col-span-2">
          <p className="text-[0.6875rem] font-bold uppercase tracking-widest label-font mb-3" style={{ color: 'var(--mk-muted)' }}>
            Promote to Admin
          </p>
          <div className="space-y-2">
            {(members ?? [])
              .filter((member) => member.role !== 'creator' && member.role !== 'admin')
              .map((member) => (
                <div key={member.userId} className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: 'var(--mk-navy2)' }}>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--mk-white)' }}>{member.user?.displayName ?? 'Member'}</p>
                    <p className="text-xs capitalize" style={{ color: 'var(--mk-muted)' }}>{member.role}</p>
                  </div>
                  <button
                    className="mukwano-btn mukwano-btn-primary rounded-xl px-3 py-1.5 text-xs"
                    onClick={() => promoteToAdmin.mutate(member.userId)}
                    disabled={promoteToAdmin.isPending}
                  >
                    Promote
                  </button>
                </div>
              ))}
            {(members ?? []).filter((member) => member.role !== 'creator' && member.role !== 'admin').length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--mk-muted)' }}>No eligible members to promote.</p>
            ) : null}
          </div>
        </div>
      )}
      {isAdmin && (
        <div className="mukwano-card p-6 sm:col-span-2">
          <p className="text-[0.6875rem] font-bold uppercase tracking-widest label-font mb-3" style={{ color: 'var(--mk-muted)' }}>
            Invite Members
          </p>
          {circle?.inviteCode ? (
            <>
              <div className="flex items-center gap-3 flex-wrap">
                <code
                  className="flex-1 rounded-xl px-4 py-2.5 text-sm font-mono truncate"
                  style={{ background: 'var(--mk-navy2)', color: 'var(--mk-gold)' }}
                >
                  {window.location.origin}/join/{circle.inviteCode}
                </code>
                <button
                  className="mukwano-btn mukwano-btn-primary rounded-xl px-4 py-2 text-xs font-semibold shrink-0"
                  onClick={copyInviteLink}
                >
                  {copied ? 'Copied!' : 'Copy link'}
                </button>
                <button
                  className="mukwano-btn rounded-xl px-4 py-2 text-xs font-semibold shrink-0"
                  style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--mk-muted)' }}
                  onClick={() => regenerateCode.mutate()}
                  disabled={regenerateCode.isPending}
                  title="Generate a new link — old link stops working"
                >
                  Regenerate
                </button>
              </div>
              <p className="mt-2 text-xs" style={{ color: 'var(--mk-muted)' }}>
                Share this link with anyone you want to invite. Regenerating immediately invalidates the old link.
              </p>
            </>
          ) : (
            <>
              <p className="text-sm mb-4" style={{ color: 'var(--mk-muted)' }}>
                Generate a shareable invite link so others can join this circle directly.
              </p>
              <button
                className="mukwano-btn mukwano-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center gap-2"
                onClick={() => regenerateCode.mutate()}
                disabled={regenerateCode.isPending}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>link</span>
                {regenerateCode.isPending ? 'Generating…' : 'Generate invite link'}
              </button>
            </>
          )}
        </div>
      )}
      {isAdmin && (
        <div className="mukwano-card p-6 sm:col-span-2">
          <p className="text-[0.6875rem] font-bold uppercase tracking-widest label-font mb-3" style={{ color: 'var(--mk-muted)' }}>
            Circle Visibility
          </p>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold" style={{ color: 'var(--mk-white)' }}>
                {circle?.isPublic ? 'Public — visible in Explore' : 'Private — invite only'}
              </p>
              <p className="mt-1 text-xs max-w-sm" style={{ color: 'var(--mk-muted)' }}>
                {circle?.isPublic
                  ? 'Anyone can discover and request to join this circle.'
                  : 'Only members with a direct link can see this circle.'}
              </p>
            </div>
            <button
              className="mukwano-btn rounded-xl px-4 py-2 text-xs font-semibold transition-colors"
              style={
                circle?.isPublic
                  ? { background: 'rgba(248,113,113,0.12)', color: '#f87171', border: '1px solid rgba(248,113,113,0.3)' }
                  : { background: 'rgba(74,222,128,0.12)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.3)' }
              }
              onClick={() => updatePrivacy.mutate(!circle?.isPublic)}
              disabled={updatePrivacy.isPending}
            >
              {circle?.isPublic ? 'Make Private' : 'Make Public'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
