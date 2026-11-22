export type CircleOverview = {
  name?: string
  status?: string
  description?: string
  country?: string | null
  sector?: string | null
  membershipRole?: string | null
  coverImageUrl?: string | null
  isPublic?: boolean
  inviteCode?: string | null
} & Record<string, unknown>

export type CircleMember = {
  userId: string
  role: string
  user?: {
    displayName?: string
    email?: string
  }
}

export type CircleContributionRow = { id: string; amount: string; currency?: string; status: string }

export type CircleListItem = { id: string; title: string; status: string }

export type CircleJoinRequest = { userId: string; role: string; user?: { displayName?: string; email?: string } }

/** The slice of a react-query mutation the tabs use. */
export type MutationHandle<TVariables> = { mutate: (variables: TVariables) => void; isPending: boolean }
