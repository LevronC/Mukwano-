import type { CSSProperties } from 'react'
import { SUPPORT_EMAIL } from '@/lib/support-contact'

/**
 * Completes "please contact …" with "us at <email>" when a support email is
 * configured, or "the Mukwano team" when it is not, so no dead address renders.
 */
export function ContactUs({
  email = SUPPORT_EMAIL,
  className,
  style,
}: {
  email?: string | null
  className?: string
  style?: CSSProperties
}) {
  if (!email) return <>the Mukwano team</>
  return (
    <>
      us at{' '}
      <a href={`mailto:${email}`} className={className} style={style}>
        {email}
      </a>
    </>
  )
}
